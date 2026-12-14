#!/usr/bin/env python3
"""WBArts public voice metadata, not media. Python 3.9+, standard library only."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import sys
import time
from urllib.parse import urljoin, urlsplit

from urllib.error import HTTPError, URLError
from urllib.request import Request, HTTPRedirectHandler, build_opener

try:
    import requests
except ImportError:
    requests = None

ROOT = "https://sva.hypd.asia/"
CORE = "data/cards_core.json"
LINK = re.compile(r"^play_(pair|cross|token)_")
REDIRECTS = {301, 302, 303, 307, 308}


def put(path, value, pretty=False):
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2 if pretty else None,
                               separators=None if pretty else (",", ":")) + "\n", encoding="utf-8")
    temp.replace(path)


def load(p):
    return json.loads(p.read_text(encoding="utf-8"))


def metadata_url(url):
    parsed = urlsplit(url)
    return (parsed.scheme == "https" and parsed.netloc == "sva.hypd.asia"
            and not parsed.query and not parsed.fragment and
            bool(re.fullmatch(r"/(?:data/(?:cards_core\.json|details(?:_official)?/[0-9]+\.json)"
                              r"|catalog/objects/[a-f0-9]{2}/[a-f0-9]{64}\.json)", parsed.path)))


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Reader:
    def __init__(self, interval):
        self.interval, self.last = interval, 0
        self.opener = build_opener(NoRedirect())
        self.session = requests.Session() if requests else None

    def get(self, rel, not_found=False):
        url = urljoin(ROOT, rel)
        for _ in range(4):
            if not metadata_url(url):
                raise ValueError(f"非允许的公开 JSON 地址：{url}")
            time.sleep(max(0, self.interval - (time.monotonic() - self.last)))
            self.last = time.monotonic()
            if self.session is not None:
                try:
                    with self.session.get(url, allow_redirects=False, stream=True, timeout=(15, 25),
                                          headers={"Accept": "application/json",
                                                   "User-Agent": "WBArts-public-voice-metadata/1.0"}) as response:
                        status = response.status_code
                        if status in REDIRECTS:
                            url = urljoin(url, response.headers["Location"])
                            continue
                        if status == 404 and not_found and url == urljoin(ROOT, rel):
                            return {"status": 404, "source": urljoin(ROOT, rel), "resolved": url}
                        if status in {401, 403, 429, 503}:
                            raise RuntimeError(f"站点返回 HTTP {status}；停止，不重试。"
                                               f" Retry-After={response.headers.get('Retry-After')!r}")
                        response.raise_for_status()
                        if "json" not in response.headers.get("Content-Type", "").lower():
                            raise ValueError(f"预期 JSON：{url}")
                        body = bytearray()
                        for part in response.iter_content(65536):
                            body.extend(part)
                            if len(body) > 8_000_000:
                                raise ValueError(f"JSON 超出容量上限：{url}")
                        return {"status": status, "source": urljoin(ROOT, rel), "resolved": url,
                                "sha256": hashlib.sha256(body).hexdigest(), "data": json.loads(body)}
                except requests.RequestException as exc:
                    raise RuntimeError(f"公开元数据请求失败：{exc}") from exc
            request = Request(url, headers={"Accept": "application/json",
                                            "User-Agent": "WBArts-public-voice-metadata/1.0"})
            try:
                response = self.opener.open(request, timeout=25)
            except HTTPError as err:
                with err:
                    if err.code in REDIRECTS:
                        url = urljoin(url, err.headers["Location"])
                        continue
                    if err.code == 404 and not_found and url == urljoin(ROOT, rel):
                        return {"status": 404, "source": urljoin(ROOT, rel), "resolved": url}
                    if err.code in {401, 403, 429, 503}:
                        raise RuntimeError(f"站点返回 HTTP {err.code}；停止，不重试。"
                                           f" Retry-After={err.headers.get('Retry-After')!r}") from err
                    raise
            with response:
                if "json" not in response.headers.get("Content-Type", "").lower():
                    raise ValueError(f"预期 JSON，实际为 {response.headers.get('Content-Type')!r}：{url}")
                body = response.read(8_000_001)
                if len(body) > 8_000_000:
                    raise ValueError(f"JSON 超出容量上限：{url}")
                return {"status": response.status, "source": urljoin(ROOT, rel), "resolved": url,
                        "sha256": hashlib.sha256(body).hexdigest(), "data": json.loads(body)}
        raise ValueError(f"重定向过多：{rel}")


def detail_path(card):
    status = str(card.get("data_status", "")).lower()
    directory = "details_official" if status in ("official_preview", "official_released") else "details"
    return f"data/{directory}/{card['card_id']}.json"


def voice_fields(obj):
    # Keep raw data for all voice/date-independent voice actor keys, without flavor prose.
    result = {k: v for k, v in obj.items()
              if k.startswith(("voice", "audio", "cv")) and k not in ("cv_eng",)}
    if isinstance(result.get("voice_variants"), dict):
        result["voice_variants"] = {
            variant: {"jpn": langs["jpn"]} for variant, langs in result["voice_variants"].items()
            if isinstance(langs, dict) and "jpn" in langs
        }
    return result


def grab(cache, output, reader, limit, offline):
    cache.mkdir(parents=True, exist_ok=True)
    catalog_file = cache / "catalog.json"
    if not catalog_file.exists():
        if offline:
            raise RuntimeError("缺少目录快照")
        put(catalog_file, reader.get(CORE))
    catalog = load(catalog_file)
    cards = catalog["data"]
    if not isinstance(cards, list) or not cards:
        raise ValueError("目录不是非空卡牌数组")
    raw, normalized = {}, {}
    by_lang, by_slots, special_types, missing, no_voice = Counter(), Counter(), Counter(), [], []
    seen_urls, special_urls, trigger_slots, unresolved = set(), set(), 0, set()
    fetched = 0
    for card in cards:
        key = str(card["card_id"])
        if not re.fullmatch(r"[0-9]{8,12}", key) or key in raw:
            raise ValueError(f"异常或重复的卡牌 ID：{key}")
        path = detail_path(card)
        saved = cache / (key + ".json")
        if saved.exists():
            result = load(saved)
            if result["source"] != urljoin(ROOT, path):
                raise ValueError(f"缓存路径与当前目录不一致：{key}")
        elif offline or (limit is not None and fetched >= limit):
            result = {"status": None, "source": urljoin(ROOT, path)}
        else:
            result = reader.get(path, not_found=True)
            if result["status"] == 200 and not isinstance(result["data"], dict):
                raise ValueError(f"详情不是 JSON 对象：{key}")
            put(saved, result)
            fetched += 1
            if fetched % 25 == 0:
                print(f"新读取 {fetched} 张", flush=True)
        detail = result.get("data", {})
        raw[key] = {**{k: v for k, v in result.items() if k != "data"},
                    "catalog_voice_fields": voice_fields(card), "detail_voice_fields": voice_fields(detail)}
        variants, triggers, groups = (detail.get("voice_variants") or card.get("voice_variants") or {},
                                      detail.get("voice_triggers") or {}, detail.get("voice_groups") or {})
        item = {"base_card_id": card.get("base_card_id"), "status": result["status"], "variants": {},
                "voice_triggers": triggers, "voice_groups": groups}
        trigger_slots += len(triggers)
        if result["status"] != 200:
            missing.append(key)
        plays = 0
        for variant, languages in variants.items():
            if "jpn" not in languages:
                continue
            out_variant = item["variants"].setdefault(variant, {})
            for language, slots in languages.items():
                if language != "jpn":
                    continue
                out_lang = out_variant.setdefault(language, {})
                for slot, meta in slots.items():
                    match = LINK.match(slot)
                    category = match[1] if match else ("other_trigger" if slot in triggers else None)
                    raw_path = meta.get("path") if isinstance(meta, dict) else None
                    url = urljoin(ROOT, raw_path) if isinstance(raw_path, str) and raw_path else None
                    if url and urlsplit(url).scheme not in {"http", "https"}:
                        raise ValueError(f"异常媒体协议：{key}/{slot}")
                    group_keys = [gid for gid, group in groups.items() if slot in (group.get("slots") or [])]
                    out_lang[slot] = {"url": url, "kind": category or "base", "source_fields": meta,
                                     "trigger": triggers.get(slot), "group_keys": group_keys}
                    if match and slot not in triggers:
                        unresolved.add((key, slot))
                    if url:
                        plays += 1
                        seen_urls.add(url)
                        by_lang[language] += 1
                        by_slots[slot] += 1
                        if category:
                            special_types[category] += 1
                            special_urls.add(url)
        if result["status"] == 200 and not plays:
            no_voice.append(key)
        normalized[key] = item

    stats = {"catalog_cards": len(cards), "success_details": len(cards) - len(missing),
             "missing_details": missing, "not_requested": sum(a["status"] is None for a in raw.values()),
             "not_found": sum(a["status"] == 404 for a in raw.values()), "without_audio": no_voice,
             "cards_with_audio": sum(any(slot["url"] for languages in x["variants"].values() for slots in languages.values() for slot in slots.values()) for x in normalized.values()), "audio_slots": sum(by_lang.values()),
             "unique_audio_urls": len(seen_urls), "languages": dict(by_lang), "slots": dict(by_slots),
             "special_audio_slots": dict(special_types), "special_unique_urls": len(special_urls),
             "trigger_records": trigger_slots, "link_slot_pairs_without_trigger_record": sorted(unresolved)}
    output.mkdir(parents=True, exist_ok=True)
    meta = {"schema": 1, "audio_language": "jpn", "state": "partial" if missing else "complete_for_catalog",
            "catalog": {k: v for k, v in catalog.items() if k != "data"}, "stats": stats}
    put(output / "voices.raw.json", {**meta, "cards": raw})
    put(output / "voices.json", {**meta, "cards": normalized})
    print(json.dumps({k: v for k, v in stats.items() if not isinstance(v, (list, dict))},
                     ensure_ascii=False), flush=True)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--cache", type=Path, default=Path(".wbarts-metadata"))
    p.add_argument("--output", type=Path, default=Path("."))
    p.add_argument("--interval", type=float, default=2.0, help="最小请求间隔（包括重定向），不小于 2 秒")
    p.add_argument("--limit", type=int, help="本轮最多新抓多少个卡牌详情；默认不限制")
    p.add_argument("--offline", action="store_true", help="只解析现有快照，不发网络请求")
    args = p.parse_args()
    if not 2 <= args.interval <= 3600 or (args.limit is not None and args.limit < 0):
        p.error("interval 必须在 2–3600 秒之间，limit 必须非负")
    try:
        grab(args.cache, args.output, None if args.offline else Reader(args.interval),
             args.limit, args.offline)
    except (URLError, OSError, ValueError, KeyError, TypeError, RuntimeError) as exc:
        print(f"停止：{exc}。已写入的快照保留，不自动重试。", file=sys.stderr, flush=True)
        raise SystemExit(1)


if __name__ == "__main__":
    main()

