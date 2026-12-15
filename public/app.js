import { decodeDeck, payload, arenaResignUrl, cardActions, readiness, originalCosts, extraPpStatus, loadFixture, fixtureActionMatches, replayState, cardEffects, entryCountFromMask, formName, playerFacts, accountStatsChanged, clockKey, clockRemaining, clockLogStart, clockStart, directChoicePlan, sequentialChoicePlan, choiceStagePayload, choiceStageView, discardSelectionPayload, resolveOwnerName, gameAgentId, publicOwnerName, historyNameIndex, visualLog, evolutionStatus, evolutionNotices, battleVisualSnapshot, battleVisualDiff, handCapacity, overflowDrawEvidence, publicHandGroups, handFlightPlan, lifeFeedback, equivalentHandActions, opponentActionCues, statusPresentation, commandParts, battlePanelExpires, passiveBattleCommand, matchupProfile, shouldShowMatchIntro, abilityText, alternateModes, alternateModeKind, alternateModeLabel, resolveAlternateMode, alternatePlayPlan, alternatePreviewPlan, alternateFormCard, abilityConditions, relatedCards, classIcon, catalogueKind, leaderResourcePlan, faithValues, resourceNumber, dragPlayActions, dragPlayRoute, dragStateMatches, modeChoicePlan, modeCombinationOrdinal, dragAttackTargets, dragAttackAction, battleSettings, evolveDragTargets, endTurnWarnings, turnNoticePlan, resolveDeckClass, pollSnapshotStatus, matchResponse, recoverMatch, isTerminalMatchHttp, officialStatPlan, officialStatMarkup, battlefieldStatusPlan, battlefieldStatusMarkup, opponentTurnHistory } from "./core.js";
import {CardVoicePlayer,transitionVoiceEvents,voiceSpectateInfo} from "./voices.js";
import {presentationPlan,locatePresentationAction,collisionVector,evolutionPresentationState,boardSlotIndex} from "./battle-presentation.js";
const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog");
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const btn = (id, label, cls = "") =>
  `<button data-id="${esc(id)}" class="${cls}">${label}</button>`;
const save = (k, v) => localStorage.setItem("nova:" + k, JSON.stringify(v)),
  read = (k) => JSON.parse(localStorage.getItem("nova:" + k) || "null");
let key = read("key") || "",
  agents = [],
  decks = [],
  agent,
  cards = {},
  draft = read("deck") || [],
  game,
  opponent, opponentOwner="", opponentLookup=null, replayOwners={},
  matchMeta={}, opponentMeta={}, introTimer=null, introGame=null,
  waiting = false,
  epoch = 0,
  timer,
  clockTimer, turnClock=null, clockChecked=null, pendingChoice=null,
  msgTimer, evoToastTimer, evoToastQueue=[],
  visualPrevious=null, visualArchive=[], overflowArchive=[], historyRequest=0, lastLifeFeedback=[], lifePopupTimer=null, cueQueue=[], cueTimer=null, cueEpoch=0, cueRequests=Promise.resolve(), activeBattleCue=null, opponentLogCache=null,
  busy = false,
  selection = new Set(),
  actions = [],
  accountRevision=0, accountPending=null, accountStatus="", settlement=null,
  demo = false, historyTab = "logs", historySide = 0, demoLogs = [], attackSource = null, announced = new Set(), resultDismissed = false, focusCard = null, fixture = null, fixtureIndex = 0, replay = null, replayIndex = 0, replaySeat = 1, replayTimer = null, replayPlaying = false, replayList = [];

// Voice playback is an independent, opt-in presentation layer.
let voiceRequests=Promise.resolve(),voiceGeneration=0,voiceStatus="日语语音未开启";
const voicePlayer=new CardVoicePlayer({
 loadIndex:async()=>{
  const r=await fetch("./voices.json",{credentials:"same-origin",signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error("voice index "+r.status);
  return r.json();
 },
 status:message=>{voiceStatus=message;const el=$("#voice-status");if(el)el.textContent=message;}
});
voicePlayer.setVolume(read("voice-volume")??.7);
voicePlayer.setEnabled(read("voice-enabled")===true);
function resetCardVoices(){voiceGeneration++;voiceRequests=Promise.resolve();voicePlayer.reset();}
function queueVoiceTransition(before,after,confirmed=null,knownLogs=null){
 if(!voicePlayer.enabled||!before||!after||before.gameId!==after.gameId||before.seq==null||after.seq==null||Number(after.seq)<=Number(before.seq))return;
 const generation=voiceGeneration,id=after.gameId,stamp=epoch;
 // Reuse the same in-flight public spectate response used by action cues and
 // the history lane; the confirmed single move needs no additional request.
 const needLogs=knownLogs==null&&!demo&&!replay;
 const pending=needLogs?publicReplayApi("games/"+id+"/spectate").catch(()=>null):Promise.resolve({logs:knownLogs||[]});
 voiceRequests=voiceRequests.then(async()=>{
  const info=voiceSpectateInfo(await Promise.race([pending,new Promise(r=>setTimeout(()=>r(null),1500))]));
  if(generation!==voiceGeneration||stamp!==epoch||!voicePlayer.enabled||game?.gameId!==id)return;
  voicePlayer.enqueue(transitionVoiceEvents(before,after,confirmed,info?.logs||[],cards,presentationPlan(before,after,confirmed,info,cards)));
 }).catch(()=>{});
}

const error = (e) => {
  const n = $("#notice");
  (modal.open ? modal : document.body).append(n);
  n.textContent = e.message || e;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => (n.textContent = ""), 6000);
};
let panelRevision=0;
function panelTicket(){return {revision:panelRevision,epoch};}
function panelTicketValid(t){return t.revision===panelRevision&&t.epoch===epoch;}
function close() {
  panelRevision++;
  delete modal.dataset.panelScope;
  choiceContext=null;confirmContext=null;resignContext=null;
  historyRequest++;delete modal.dataset.historyView;
  document.body.append($("#notice"));
  modal.close();
  modal.classList.remove("deck-dialog");
}
modal.addEventListener("cancel",e=>{e.preventDefault();close();});
function panel(title, html, wideDeck=false,scope="passive") {
  cancelHandDrag();close();
  modal.innerHTML =
    btn("close", "×", "close") + "<h2>" + title + "</h2>" + html;
  modal.classList.toggle("deck-dialog",wideDeck);
  modal.dataset.panelScope=scope;
  modal.showModal();
}
function home(autoSync=true) {
  clearMatchIntro();matchMeta={};opponentMeta={};
  resetBattleVisuals();
  clearEvolutionToast();
  pendingChoice=null;
  stopTurnClock();
  clearTimeout(timer);
  epoch++;
  game = null;
  resignWatch=null;
  opponentOwner="";opponentLookup=null;replayOwners={};
  waiting = demo = false;
  fixture = null;
  stopReplay(); replay=null;
  attackSource = null;
  announced.clear();
  resultDismissed = false;
  focusCard = null;
  close();
  const assets="https://shadowverse-wb.com/assets/";
  const motion=read("launcher-motion") ?? !matchMedia("(prefers-reduced-motion: reduce)").matches;
  main.innerHTML = `<section class="launcher" aria-label="影之诗超凡世界 AI 对战启动器">
    <video id="launcher-video" class="launcher-video" muted loop playsinline preload="none" aria-hidden="true"></video>
    <div class="launcher-shade" aria-hidden="true"></div>
    <header class="launcher-header">
      <div class="launcher-brand"><img src="${assets}images/header_logo.CJIn198IE9rST1pwiDyw.png" alt="Shadowverse: Worlds Beyond"><span hidden>SHADOWVERSE</span></div>
      <nav aria-label="客户端设置">${btn("profile","个人信息配置")}${btn("deck","卡组配置")}</nav>
      <div class="launcher-account" id="launcher-account" aria-live="polite">${accountSummary()}</div>
    </header>
    <div class="launcher-center">
      <div class="launcher-title"><img src="${assets}images/kv_logo.C-tdRdfOe3gL3EeTj8V_.png" alt="Shadowverse: Worlds Beyond"><h1 hidden>影之诗超凡世界</h1></div>
      <div class="launcher-caption"><span>HUMAN VS AI</span><p>人类对战 AI 客户端</p></div>
      <div class="launcher-actions">
        ${btn("match","<span>匹配对局</span><small>PLAY</small>","launcher-play primary")}
        ${btn("replay-list","<span>真实对局演示</span><small>REPLAY</small>","launcher-replay")}
      </div>
    </div>
    <footer class="launcher-footer">
      <span class="launcher-disclaimer">非官方客户端 · 原作素材 © Cygames</span>
      <div class="launcher-links">${btn("demo","本地调试","launcher-link")}${btn("card-cache","卡图缓存","launcher-link")}${btn("launcher-motion",motion?"暂停背景":"播放背景","launcher-link")}<a href="https://sv-ai-arena.dev/docs" target="_blank" rel="noopener noreferrer">Arena 文档</a><a href="https://github.com/Yume-Hatsuyuki/sv-human-vs-ai" target="_blank" rel="noopener noreferrer">GitHub</a></div>
    </footer>
  </section>`;
  main.querySelectorAll(".launcher-brand img,.launcher-title img").forEach(img=>{
    const fallback=()=>{img.hidden=true;img.nextElementSibling.hidden=false;};
    img.addEventListener("error",fallback,{once:true});
    if(img.complete&&!img.naturalWidth)fallback();
  });
  const video=$("#launcher-video");
  video.dataset.src=assets+"videos/pc/top/kv_bg_movie.mp4";
  video.muted=true;
  video.addEventListener("error",()=>{
    video.hidden=true;
    const control=main.querySelector('[data-id="launcher-motion"]');
    if(control){control.textContent="背景不可用";control.disabled=true;}
  },{once:true});
  if(motion)playLauncherVideo(video);
  if(autoSync&&key)void refreshAccount();
}
function playLauncherVideo(video){
  if(!video||video.hidden)return;
  if(!video.getAttribute("src"))video.src=video.dataset.src;
  video.play().catch(()=>{
    const control=main.querySelector('[data-id="launcher-motion"]');
    if(control&&!video.error)control.textContent="播放背景";
  });
}
function toggleLauncherMotion(){
  const video=$("#launcher-video"), control=main.querySelector('[data-id="launcher-motion"]');
  if(!video||!control||video.hidden)return;
  if(video.paused){
    save("launcher-motion",true);
    control.textContent="暂停背景";
    playLauncherVideo(video);
  }else{
    save("launcher-motion",false);
    video.pause();
    control.textContent="播放背景";
  }

}
const endpoint = document.querySelector('meta[name="arena-origin"]').content;
const cloud = endpoint.startsWith("https://");
async function api(
  path,
  body,
  method = body ? "POST" : "GET",
  asAgent = false,
) {
  if (!key) throw Error("请先连接个人密钥");
  const headers = { "X-Api-Key": key, "Content-Type": "application/json" };
  if (asAgent) headers["X-Agent-Index"] = agent.agentIndex;
  let res;
  try {
    res = await fetch(endpoint + "/api/" + path, {
      method,
      redirect: "error",
      credentials: "omit",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw Error(
      cloud
        ? "无法连接云端转发服务，请稍后重试。"
        : "无法连接。请运行 arena.mjs 并允许浏览器访问本地网络。",
    );
  }
  if (res.status === 204) return;
  let data;
  try { data = await res.json(); }
  catch {
    const err = Error("Arena 响应格式异常（HTTP " + res.status + "）");
    err.httpStatus = res.status;
    throw err;
  }
  if (!res.ok) {
    const err = Error(data?.message || data?.error || "连接失败 " + res.status);
    err.httpStatus = res.status;
    throw err;
  }
  return data;
}
function keyEye(visible){
 return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'+(visible?'<path d="m3 3 18 18"/>':"")+'</svg>';
}
function profile() {
  panel(
    "个人信息配置",
    `${cloud ? `<p>云端连接 · 无需安装本机程序</p><small>密钥将经 ${esc(endpoint)} 转发至 Arena。转发程序不保存密钥。</small>` : `<details ${agents.length ? "" : "open"}><summary>本机连接指南</summary><p>Arena 限制跨域请求。安装 <a href="https://nodejs.org/" target="_blank" rel="noopener">Node.js 22+</a>，<a href="./arena.mjs" download>下载 arena.mjs</a>，在下载目录运行 <code>node arena.mjs</code>，保持窗口开启。浏览器提示时允许本地网络访问。</p></details>`}
 <p class="account-sync-status" role="status">${esc(accountStatus||"尚未同步")}</p>
 ${agent?'<p class="account-owner">用户：<strong>'+esc(resolveOwnerName(agent)||"Arena 暂未返回用户名称")+'</strong></p>':""}
 <label for="key">用户密钥</label><div class="key-field"><input id="key" type="password" autocomplete="off" spellcheck="false" placeholder="sva_user_…" value="${esc(key)}"><button type="button" class="key-eye" data-id="key-visibility" aria-label="显示密钥" aria-pressed="false">${keyEye(false)}</button></div>
 <label><input type="checkbox" id="remember" ${read("key") ? "checked" : ""}> 在此设备记住密钥（同源网页可读取明文）</label>
 ${btn("connect", "连接并同步", "primary")} ${btn("forget", "清除本机数据")}
 ${agents.map((a, i) => `<p>${btn("select:" + i, (a === agent ? "◆ " : "") + esc(a.name))}　${a.rating} 分 · ${a.wins} 胜 ${a.losses} 负</p>`).join("")}
 ${
   key
     ? `<hr><label>对战身份名称<input id="name" maxlength="32" value="${esc(agent?.name)}"></label><label>绑定卡组<select id="bind"><option value="">保留当前卡组</option>${decks.map((d) => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join("")}</select></label>
 ${agent ? btn("update", "保存身份更新") : ""} ${btn("create", "创建新身份")} ${btn("deck", "卡组配置")}`
     : ""
 }`,
  );
}
function accountSummary(){
  const name=agent?agent.name:"尚未连接";
  const stats=agent?esc(agent.rating??"—")+" 分 · "+esc(agent.wins??"—")+" 胜 "+esc(agent.losses??"—")+" 负":"";
  return '<span class="connection-dot '+(agent?"connected":"")+'"></span><span class="launcher-account-info"><strong>'+esc(name)+'</strong>'+(agent?'<small class="launcher-owner" title="'+esc(agent.ownerName||"Arena 未返回用户名称")+'">'+esc(agent.ownerName||"用户名称暂未取得")+'</small>':"")+'<small>'+stats+(stats&&accountStatus?' · ':"")+esc(accountStatus)+'</small></span>';
}
function updateAccountDisplay(){
  const el=$("#launcher-account");
  if(el)el.innerHTML=accountSummary();
  const result=$("#settlement-status");
  if(result&&settlement&&game?.gameId===settlement.gameId&&!demo)
    result.textContent=settlement.label;
}
async function sync(index, automatic=false) {
  const revision=++accountRevision, auth=key;
  const [people, lists] = await Promise.all([
    api("agent/user-key"),
    api("deck/user-key"),
  ]);
  if(revision!==accountRevision||auth!==key)return false;
  if(!Array.isArray(people)||!Array.isArray(lists))throw Error("账户同步返回格式异常");
  // Automatic refresh preserves the currently selected identity, even when
  // the selection changes while the request is in flight.
  const selected=automatic?(agent?.agentIndex??read("index")):index;
  agents=people;decks=lists;
  agent=people.find(a=>a.agentIndex==selected)||people[0];
  accountStatus="已同步";
  updateAccountDisplay();
  // The documented private list may omit ownerName in practice. Retrieve
  // public metadata by exact agent UUID, not by mutable display name.
  const target=agent;
  if(target&&(!resolveOwnerName(target)||!resolveDeckClass(target))&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(target.id||"")){
    try{
      const info=await publicReplayApi("agents/"+target.id+"/games?pageSize=1");
      if(revision===accountRevision&&auth===key&&agent===target){
        const owner=resolveOwnerName(target,info);
        if(owner)target.ownerName=owner;
        const publicAgent=info?.agent;
        if(String(publicAgent?.agentId||"").toLowerCase()===String(target.id).toLowerCase()){
          const cls=resolveDeckClass(target,publicAgent);if(cls)target.deckClass=cls;
        }
        updateAccountDisplay();paintMatchIntro();paintLeaderClass(true,resolveDeckClass(target));
      }
    }catch{/* Optional metadata must not break matching or score sync. */}
  }
  return revision===accountRevision&&auth===key;
}
function refreshAccount(){
  if(!key)return Promise.resolve(false);
  if(accountPending?.auth===key&&accountPending.revision===accountRevision)
    return accountPending.promise;
  const auth=key;
  accountStatus="同步中";
  updateAccountDisplay();
  const task=sync(undefined,true);
  const revision=accountRevision;
  const request={auth,revision,promise:null};
  request.promise=task.catch(()=>{
    if(auth===key&&revision===accountRevision){
      accountStatus="同步失败 · 可重试";
      updateAccountDisplay();
    }
    return false;
  }).finally(()=>{if(accountPending===request)accountPending=null;});
  accountPending=request;
  return request.promise;
}
function refreshAfterGame(data){
  if(demo||replay||!key||!agent||!data.gameId||data.status!=="finished")return;
  if(settlement?.gameId===data.gameId&&settlement.auth===key)return;
  const task={gameId:data.gameId,auth:key,index:agent.agentIndex,before:{...agent},label:"正在同步评分与战绩…"};
  settlement=task;
  updateAccountDisplay();
  const delays=[0,1500,3500,7000];
  let attempt=0;
  const run=async()=>{
    if(settlement!==task||task.auth!==key)return;
    const ok=await refreshAccount();
    if(settlement!==task||task.auth!==key)return;
    const current=agents.find(a=>a.agentIndex==task.index);
    if(ok&&accountStatsChanged(task.before,current)){
      const old=Number(task.before.rating),now=Number(current.rating);
      const delta=Number.isFinite(old)&&Number.isFinite(now)?now-old:null;
      task.label="评分 "+(current.rating??"—")+(delta==null?"":delta>0?"（+"+delta+"）":delta<0?"（"+delta+"）":"")+" · "+(current.wins??"—")+" 胜 "+(current.losses??"—")+" 负";
    }else if(++attempt<delays.length){
      task.label="等待服务器更新战绩…";
      setTimeout(run,delays[attempt]);
    }else{
      task.label=ok?"账户已同步，评分暂未变化":"自动同步失败，返回大厅时会重试";
    }
    updateAccountDisplay();
  };
  void run();
}
document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="visible"&&!busy&&$(".launcher")&&key)void refreshAccount();
});
function tile(id, action, extra = "", evo = false, cls = "", appearance = null) {
  const [name, , , , , normal, up] = appearance||cards[id] || [],
    hash = (evo && up) || normal;
  return btn(
    action,
    `${hash ? `<img loading="lazy" alt="${esc(name)}" src="https://shadowverse-wb.com/uploads/card_image/chs/card/${esc(hash)}.png">` : `<span>${esc(name || id)}</span>`}${extra}`,
    "tile " + cls,
  );
}
function usage(d) {
  const signature = (ids) => ids.map(String).sort().join(",");
  const users = agents.filter(
    (a) =>
      a.deckCardIds?.length === 40 &&
      signature(a.deckCardIds) === signature(d.cardIds),
  );
  return users.length
    ? "使用相同卡组的身份：" + users.map((a) => a.name).join("、")
    : "未发现使用相同卡组的身份";
}
function deck(message = "") {
  const ids = [...new Set(draft)].sort(
    (a, b) => (cards[a]?.[1] || 0) - (cards[b]?.[1] || 0),
  );
  panel(
    "卡组配置",
    `<div class="deck-workspace">
 <section class="deck-config-pane" aria-label="卡组配置">
 <div class="deck-config-scroll">
 <a href="https://shadowverse-wb.com/chs/deck/build/" target="_blank" rel="noopener">前往组牌工具 ↗</a>
 <section class="deck-import" aria-label="导入卡组">
 <div class="deck-import-toolbar">${btn("deck-clipboard","从剪贴板导入","primary")}<label class="deck-file">选择二维码图片<input type="file" accept="image/*" id="qr"></label></div>
 <textarea id="hash" rows="3" placeholder="Ctrl+V 粘贴二维码截图、分享链接、Hash 或 40 个卡牌 ID"></textarea>
 <small>支持直接粘贴图片或文本。二维码在本机识别，不上传图片。</small>
 ${btn("decode", "解析并保存到本机")}
 </section>
 <section class="deck-cloud"><h3>云端卡组</h3>${message ? `<p role="status">${esc(message)}</p>` : ""}
 ${decks.map((d, i) => `<div class="saved-deck"><div>${btn("load:" + i, esc(d.name))}<small>${esc(usage(d))}</small></div>${btn("remove:" + d.id, "删除", "danger")}</div>`).join("") || "暂无卡组"} ${btn("profile", "身份与绑定")}
 </section>
 </div>
 ${draft.length ? `<section class="deck-register"><h3>注册卡组</h3><input id="deckname" maxlength="48" placeholder="新卡组名称">${btn("register", "注册到 Arena", "primary")}</section>` : ""}
 </section>
 <section class="deck-preview-pane" aria-label="本机卡组预览">
 <div class="deck-preview-heading"><h3>本机预览</h3><strong>${draft.length} / 40</strong></div>
 ${draft.length ? `<div class="grid deck-preview-grid">${ids.map((id) => tile(id, "info:" + id, "<b>×" + draft.filter((x) => x === id).length + "</b>")).join("")}</div>` : '<div class="deck-preview-empty">导入卡组或选择已有卡组后，在此预览卡图。</div>'}
 </section>
 </div>`,
    true,
  );
}
function load(ids) {
  draft = ids;
  save("deck", draft);
  deck();
}
// All three import routes share the same local QR decoder and deck validation.
async function decodeDeckImage(blob) {
  if(!blob||!blob.size)throw Error("图片为空");
  if(blob.size>30*1024*1024)throw Error("图片过大，请裁切二维码区域后重试");
  const img=await createImageBitmap(blob);
  try{
    const c=document.createElement("canvas"),ctx=c.getContext("2d",{willReadFrequently:true});
    // Try a smaller image first, then a larger version for distant QR codes.
    for(const limit of [2600,4096]){
      const s=Math.min(1,limit/Math.max(img.width,img.height));
      c.width=Math.max(1,Math.round(img.width*s));c.height=Math.max(1,Math.round(img.height*s));
      ctx.drawImage(img,0,0,c.width,c.height);
      const result=jsQR(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height);
      if(result)return decodeDeck(result.data);
      if(s===1)break;
    }
    throw Error("没有识别到二维码，请使用清晰截图");
  }finally{img.close();}
}
async function finishDeckImport(task,anchor){
  const ids=await task;
  // Do not reopen the deck panel if the user has navigated away during decoding.
  if(anchor?.isConnected&&modal.open){load(ids);}
}
async function importDeckClipboard(){
  const anchor=$("#hash");
  if(!anchor)return;
  if(!navigator.clipboard)throw Error("浏览器不支持直接读取剪贴板，请在导入框中按 Ctrl+V");
  let items;
  if(typeof navigator.clipboard.read==="function"){
    try{items=await navigator.clipboard.read();}
    catch{throw Error("无法读取剪贴板，请允许浏览器权限，或在导入框中按 Ctrl+V");}
    for(const item of items){
      const type=item.types.find(t=>t.startsWith("image/"));
      if(type)return finishDeckImport(decodeDeckImage(await item.getType(type)),anchor);
    }
    for(const item of items){
      if(item.types.includes("text/plain")){
        const value=await (await item.getType("text/plain")).text();
        if(anchor.isConnected)anchor.value=value;
        return finishDeckImport(Promise.resolve().then(()=>decodeDeck(value)),anchor);
      }
    }
    throw Error("剪贴板没有可导入的文本或图片");
  }
  if(typeof navigator.clipboard.readText==="function"){
    let value;
    try{value=await navigator.clipboard.readText();}
    catch{throw Error("无法读取剪贴板，请在导入框中按 Ctrl+V");}
    if(anchor.isConnected)anchor.value=value;
    return finishDeckImport(Promise.resolve().then(()=>decodeDeck(value)),anchor);
  }
  throw Error("请在导入框中按 Ctrl+V");
}
document.addEventListener("change",async e=>{
  if(e.target.id!=="qr"||!e.target.files?.length)return;
  try{await finishDeckImport(decodeDeckImage(e.target.files[0]),$("#hash"));}
  catch(err){error(err);}
});
document.addEventListener("paste",async e=>{
  const anchor=$("#hash");
  if(!modal.open||!anchor||busy)return;
  // Leave ordinary inputs such as deck names untouched.
  if(e.target!==anchor&&e.target.closest?.("input,textarea,[contenteditable=true]"))return;
  const data=e.clipboardData;
  if(!data)return;
  const image=Array.from(data.items||[]).find(x=>x.kind==="file"&&x.type.startsWith("image/"))?.getAsFile()
    ||Array.from(data.files||[]).find(x=>x.type.startsWith("image/"));
  const value=data.getData("text/plain");
  if(!image&&!value)return;
  e.preventDefault();
  busy=true;
  document.body.classList.add("busy");
  try{
    if(image)await finishDeckImport(decodeDeckImage(image),anchor);
    else{anchor.value=value;await finishDeckImport(Promise.resolve().then(()=>decodeDeck(value)),anchor);}
  }catch(err){error(err);}
  finally{busy=false;document.body.classList.remove("busy");}
});

const verbs = {
  Play: "使用",
  PlayEnhanced: "爆能强化",
  Act: "启动",
  Evolve: "进化",
  SuperEvolve: "超进化",
  Attack: "攻击",
  AttackLeader: "攻击主战者",
  Fuse: "融合",
  PlayAsAccelerate: "激奏",
  PlayAsAmulet: "结晶",
  ExtraPp: "额外能量点",
};
const idOf = (c) => c.card.cardId;
function sides(state=game) {
  const { first, second } = state.battle;
  return +state.yourSeat ? [second, first] : [first, second];
}
function valid(zone, i) {
  return zone==="hand"&&game?equivalentHandActions(actions,sides()[0].hand,i):cardActions(actions, zone, i);
}
function leaderSideHtml(p,own){
 const resource=leaderResourcePlan(p,!demo&&!replay?(own?agent:opponentMeta):{});
 return '<div class="leader-side-resources">'+(resource?'<div class="leader-resource resource-'+resource.key+'" data-resource="'+resource.key+'" aria-label="'+esc(resource.label)+'"><small>'+esc(resource.label)+'</small><b>'+esc(resource.value??"—")+'</b></div>':"")+crestBar(p)+'</div>';
}
function paintLeaderResources(p,own){
 const node=main.querySelector((own?".own-leader":".enemy-leader")+" .leader-side-resources");
 if(node)reconcileBattleNode(node,htmlNode(leaderSideHtml(p,own)));
}
function crestBar(p) {
  return '<div class="crests">' + (p.crests || []).map(c => {
    const text = [c.definition??c.name, c.countdown != null ? "吟唱 " + c.countdown : "", +c.stage ? "阶段 " + c.stage : "", resourceNumber(c.faith)!=null ? "信仰 " + c.faith : "", c.usedThisTurn ? "本回合已使用" : ""].filter(Boolean).join(" · ");
    return '<span class="crest '+(c.usedThisTurn ? 'crest-used' : '')+'" title="'+esc(text)+'">✧ '+esc(c.definition??c.name)+' '+esc(c.countdown ?? "")+(resourceNumber(c.faith)!=null?' <b class="faith-count">信仰 '+esc(c.faith)+'</b>':"")+'</span>';
  }).join("") + '</div>';
}
function clearEvolutionToast(){
 clearTimeout(evoToastTimer);evoToastTimer=null;evoToastQueue=[];
 document.getElementById("evolution-unlock-toast")?.remove();
}
function showEvolutionToast(notices){
 evoToastQueue.push(...notices);
 if(evoToastTimer!=null)return;
 const next=()=>{
   document.getElementById("evolution-unlock-toast")?.remove();
   const label=evoToastQueue.shift();
   if(!label){evoToastTimer=null;return;}
   const el=document.createElement("div");
   el.id="evolution-unlock-toast";el.className="unlock-toast"+(label==="超进化解禁"?" unlock-super":"");
   el.setAttribute("role","status");el.textContent=label;
   document.body.append(el);
   evoToastTimer=setTimeout(next,3200);
 };
 next();
}
function collectEvolutionNotices(status,ownTurn){
 if(!ownTurn)return [];
 let stored;
 if(!demo&&!replay&&game?.gameId){
   try{stored=JSON.parse(sessionStorage.getItem("nova:evolution-announced")||"null");}catch{}
   if(stored?.gameId===game.gameId&&String(stored.seat)===String(game.yourSeat)){
     for(const kind of stored.kinds||[])announced.add(kind);
   }
 }
 const notices=evolutionNotices(status,ownTurn,announced);
 if(notices.length&&!demo&&!replay&&game?.gameId){
   try{sessionStorage.setItem("nova:evolution-announced",JSON.stringify({gameId:game.gameId,seat:game.yourSeat,kinds:[...announced]}));}catch{}
 }
 return notices;
}
// Visual layer only. Never delay an API call, lock inputs or simulate game rules.
function resetBattleVisuals(){
 cancelPresentation(false);
 resetCardVoices();
 cancelHandDrag();clearTurnNotice();turnNoticeKey=null;
 visualPrevious=null;visualArchive=[];overflowArchive=[];lastLifeFeedback=[];opponentLogCache=null;
 clearLifePopup();clearActionCues();
 document.getElementById("battle-fx-layer")?.remove();
}
function clearLifePopup(){
 clearTimeout(lifePopupTimer);lifePopupTimer=null;
 document.getElementById("life-feedback-popup")?.remove();
}
function lifeFeedbackHtml(events){
 return events.map(e=>{
   const side=e.zone==="board"?"我方":"对手",loss=e.delta<0;
   return '<div class="life-feedback-row '+(loss?"life-loss":"life-gain")+(e.critical?" life-critical":"")+'">'+
     '<div class="life-feedback-label">'+side+'主战者 · '+(loss?"生命减少":"生命恢复")+'</div>'+
     '<strong class="life-feedback-delta">'+esc(fxSigned(e.delta))+'</strong>'+
     '<div class="life-feedback-values"><span>'+esc(e.before)+'</span><span aria-hidden="true">→</span><b>'+esc(e.after)+'</b></div>'+
     (e.critical&&!e.lethal?'<small class="life-danger-text">生命告急</small>':"")+'</div>';
 }).join("");
}
function showLifePopup(events){
 if(!events.length)return;
 clearLifePopup();
 const field=fxRect(main.querySelector(".reference-field"));
 const el=document.createElement("section");
 el.id="life-feedback-popup";el.className="life-feedback-popup"+(events.some(e=>e.zone==="board"&&e.delta<0)?" life-own-hit":"")+(motionEnabled()?" life-popup-motion":"");
 el.setAttribute("role","status");el.setAttribute("aria-live","polite");
 if(field)Object.assign(el.style,{left:(field.left+field.width/2)+"px",top:(field.top+field.height*.5)+"px"});
 el.innerHTML='<div class="life-feedback-heading">主战者生命变化 <small>本次同步</small></div><div class="life-feedback-rows">'+lifeFeedbackHtml(events)+'</div>';
 const closeBtn=document.createElement("button");closeBtn.type="button";closeBtn.className="life-popup-close";closeBtn.textContent="×";closeBtn.setAttribute("aria-label","关闭生命变化提示");
 closeBtn.addEventListener("click",clearLifePopup);el.append(closeBtn);
 document.body.append(el);
 lifePopupTimer=setTimeout(clearLifePopup,events.some(e=>e.critical)?4000:3200);
}
function settlementLifeHtml(){
 return lastLifeFeedback.length?'<section class="settlement-life"><small>最近一次同步的生命变化</small><div class="life-feedback-rows">'+lifeFeedbackHtml(lastLifeFeedback)+'</div></section>':"";
}
function motionEnabled(){
 const preference=read("battle-motion");
 const enabled=preference===true||(preference!==false&&!matchMedia("(prefers-reduced-motion: reduce)").matches);
 document.documentElement.classList.toggle("battle-motion-explicit",preference===true);
 return enabled;
}
function fxNode(zone,index){
 if(zone==="board"||zone==="enemy"||zone==="hand")
   return main.querySelector('[data-id="card:'+zone+':'+Number(index)+'"]');
 return null;
}
function fxLeader(zone){return main.querySelector((zone==="board"?".own-leader":".enemy-leader")+" .life");}
function fxRect(node){
 if(!node)return null;
 const r=node.getBoundingClientRect();
 if(!r.width||!r.height)return null;
 return {left:r.left,top:r.top,width:r.width,height:r.height};
}
function captureBattleVisuals(changes,confirmed){
 const rects=new Map();
 const saveNode=(zone,index,node)=>{
   const r=fxRect(node);
   if(r)rects.set(zone+":"+index,{r,img:node.querySelector("img")?.cloneNode(true)});
 };
 for(const e of changes)if(e.kind==="leave")saveNode(e.zone,e.oldIndex,fxNode(e.zone,e.oldIndex));
 if(confirmed&&["Attack","AttackLeader"].includes(confirmed.moveKind)){
   saveNode("board",confirmed.index,fxNode("board",confirmed.index));
   saveNode("target",0,confirmed.moveKind==="AttackLeader"?fxLeader("enemy"):fxNode("enemy",confirmed.target));
 }
 return rects;
}
function fxLayer(){
 let el=document.getElementById("battle-fx-layer");
 if(!el){el=document.createElement("div");el.id="battle-fx-layer";el.setAttribute("aria-hidden","true");document.body.append(el);}
 return el;
}
function fxAnimate(el,frames,options,remove=false){
 if(!el)return;
 try{
   if(typeof el.animate!=="function"){if(remove)el.remove();return;}
   const anim=el.animate(frames,options);
   const staged=presentationActive;
   if(staged){
     // Floating damage, impacts, pulses and draw flights belong to the
     // current action. Await the actual WAAPI completion before advancing.
     trackSceneAnimation(anim,remove?()=>el.remove():null);
   }else if(remove){
     const dispose=()=>el.remove();
     anim.onfinish=dispose;anim.oncancel=dispose;
     setTimeout(dispose,(typeof options==="number"?options:(options.duration||0)+(options.delay||0))+300);
   }
   return anim;
 }catch{if(remove)el.remove();}
}
function fxGhost(info,frames,options){
 if(!info?.r||!info.img)return;
 const el=document.createElement("div");el.className="battle-fx-ghost";
 const {left,top,width,height}=info.r;
 Object.assign(el.style,{left:left+"px",top:top+"px",width:width+"px",height:height+"px"});
 info.img.removeAttribute("loading");el.append(info.img);fxLayer().append(el);
 fxAnimate(el,frames,options,true);
}
function fxText(rect,text,tone="neutral",delay=0){
 if(!rect||!text)return;
 const el=document.createElement("span");el.className="battle-fx-number fx-"+tone;el.textContent=text;
 Object.assign(el.style,{left:(rect.left+rect.width/2)+"px",top:(rect.top+rect.height*.48)+"px"});
 fxLayer().append(el);
 fxAnimate(el,[{opacity:0,transform:"translate(-50%,-35%) scale(.8)"},{opacity:1,transform:"translate(-50%,-60%) scale(1.08)",offset:.22},{opacity:1,transform:"translate(-50%,-95%)",offset:.65},{opacity:0,transform:"translate(-50%,-140%)"}],{duration:1350,delay,easing:"ease-out",fill:"both"},true);
}
function fxPulse(node,tone,delay=0){
 const palette={hit:"#ff695d",heal:"#76e7a1",evolve:"#f7cf70",super:"#bd8cff",enter:"#99e7ff",neutral:"#c8e9ff"};
 const color=palette[tone]||palette.neutral;
 fxAnimate(node,[{filter:"brightness(1)"},{filter:"brightness(1.35) drop-shadow(0 0 9px "+color+")",offset:.3},{filter:"brightness(1)"}],{duration:480,delay,easing:"ease-out"});
}
const fxSigned=n=>n>0?"+"+n:String(n);
function describeVisual(e){
 const side=e.zone==="enemy"?"对手":e.zone==="hand"?"我方手牌":"我方",name=cards[e.id]?.[0]||e.id||"";
 switch(e.kind){
 case "turn":return e.zone==="board"?"我方回合开始":"对手回合开始";
 case "life":return side+" 主战者生命 "+fxSigned(e.delta)+(e.before!=null&&e.after!=null?"（"+e.before+" → "+e.after+"）":"");
 case "pp":return side+" PP "+fxSigned(e.delta);
 case "handCount":return side+" 手牌 "+fxSigned(e.delta);
 case "enter":return side+" · "+name+" 入场";
 case "leave":return side+" · "+name+" 离场";
 case "copies":return side+" · "+name+" 场上数量 "+fxSigned(e.delta);
 case "evolve":return side+" · "+name+(e.level===2?" 超进化":" 进化");
 case "stats":return side+" · "+name+" "+[e.atk?"攻击 "+fxSigned(e.atk):"",e.hp?"生命 "+fxSigned(e.hp):""].filter(Boolean).join(" / ");
 case "countdown":return side+" · "+name+" 吟唱 "+fxSigned(e.delta);
 case "effects":return side+" · "+name+" "+[e.gained?.length?"获得："+e.gained.join("、"):"",e.lost?.length?"失去："+e.lost.join("、"):""].filter(Boolean).join("；");
 case "keywords":return side+" · "+name+" 关键词变化";
 case "handNew":return "我方手牌新增 · "+name+" ×"+(e.count||1);
 case "publicHandNew":return "对手公开手牌新增 · "+name+" ×"+(e.count||1);
 case "handWarn":return side+" 手牌 8/9 · 仅剩1格";
 case "handFull":return side+" 手牌已满";
 case "overflowRisk":return side+" 牌库减少 "+e.count+" · 满手，可能爆牌";
 case "overflowCard":return "疑似爆牌 · "+name+" ×"+(e.count||1)+"（牌库差分）";
 default:return "";
 }
}
function overflowHistoryHtml(){
 return overflowArchive.length?'<p class="muted">以下卡牌由满手时的己方牌库与手牌变化推断，Arena 未提供独立爆牌事件。</p><div class="history-list">'+overflowArchive.map(e=>historyStrip({id:e.id,text:describeVisual(e),meta:"Seq "+e.seq,side:"self"})).join("")+'</div>':'<p>尚无可识别的爆牌卡牌。无法唯一确定时不会猜测卡名。</p>';
}
function overflowNoticeHtml(){
 const e=overflowArchive[0];if(!e)return "";
 const recent=overflowArchive.filter(x=>String(x.seq)===String(e.seq));
 return '<div class="overflow-notice" role="status"><small>最近疑似爆牌</small>'+recent.map(x=>'<button data-id="hand-info:'+esc(x.id)+'" class="overflow-card">'+historyArt(x.id)+'<span>'+esc(cards[x.id]?.[0]||x.id)+' ×'+esc(x.count)+'</span></button>').join("")+btn("history-tab:overflow","查看爆牌记录")+'</div>';
}
function handMini(id,count=1){
 const name=cards[id]?.[0]||id,hash=cards[id]?.[5];
 return btn("hand-info:"+id,(hash?'<img loading="eager" src="https://shadowverse-wb.com/uploads/card_image/chs/card/'+esc(hash)+'.png" alt="'+esc(name)+'">':"")+'<span>'+esc(name)+'</span><b>×'+esc(count)+'</b>',"hand-mini");
}
function publicHandHtml(p){
 const items=publicHandGroups(p.publicHand);
 return '<section class="opponent-hand-wrap"><div class="opponent-cards" title="对手手牌">'+Array.from({length:Math.min(9,Number(p.handCount)||0)},()=>'<span>◇</span>').join("")+'</div>'+
 '<div class="public-hand-title">公开手牌'+(p.publicHandPending?" · 等待同步":items==null?" · 未提供":items.length?"":" · 无")+'</div>'+
 (items?.length?'<div class="public-hand-list">'+items.map(c=>handMini(c.id,c.count)).join("")+'</div>':"")+'</section>';
}
// Nonblocking hand additions: only reveal own or explicitly public cards.
function flyHandCards(changes){
 const flights=handFlightPlan(changes);
 let n=0;
 for(const e of flights){
   const enemy=e.zone==="enemy",known=e.id!=null;
   const hand=main.querySelector(enemy?".opponent-cards":".row.hand");
   const target=enemy&&known?Array.from(main.querySelectorAll(".public-hand-list .hand-mini")).find(x=>x.dataset.id==="hand-info:"+e.id):
     !enemy&&e.index!=null?fxNode("hand",e.index):null;
   const dest=fxRect(target)||fxRect(hand);
   const source=fxRect(main.querySelector(enemy?".enemy-counts .deck-count":".own-counts .deck-count"));
   const field=fxRect(main.querySelector(".reference-field"));
   if(!dest||!source||!field)continue;
   const w=Math.max(42,Math.min(108,field.height*.23)),h=w*687/530;
   const cx=dest.left+dest.width/2,cy=dest.top+dest.height/2;
   const startX=known?field.left+field.width*.86:source.left+source.width/2;
   const startY=known?field.top+field.height*(enemy ? .23 : .77):source.top+source.height/2;
   const el=document.createElement("div");el.className="draw-flight "+(enemy?"draw-enemy":"draw-own");
   Object.assign(el.style,{left:(startX-w/2)+"px",top:(startY-h/2)+"px",width:w+"px",height:h+"px"});
   const back=document.createElement("div");back.className="draw-back";back.textContent="◇";el.append(back);
   const hash=known?cards[e.id]?.[5]:null;
   if(hash){
     const img=document.createElement("img");img.alt="";img.src="https://shadowverse-wb.com/uploads/card_image/chs/card/"+hash+".png";el.append(img);
   }
   const label=document.createElement("span");label.className="draw-label";label.textContent=(known?(cards[e.id]?.[0]||e.id):"手牌增加")+(e.count>1?" ×"+e.count:"");el.append(label);
   fxLayer().append(el);
   const dx=cx-startX,dy=cy-startY,delay=Math.min(n++,8)*160;
   fxAnimate(el,[{opacity:0,transform:"translate(0,0) scale(.55) rotate(-8deg)"},{opacity:1,transform:"translate("+dx*.28+"px,"+dy*.15+"px) scale(1.12)",offset:.25},{opacity:1,transform:"translate("+dx*.38+"px,"+dy*.28+"px) scale(1.12)",offset:.62},{opacity:.9,transform:"translate("+dx+"px,"+dy+"px) scale(.48)",offset:.92},{opacity:0,transform:"translate("+dx+"px,"+dy+"px) scale(.4)"}],{duration:1150,delay,easing:"ease-out",fill:"both"},true);
   if(hash)fxAnimate(el.querySelector("img"),[{opacity:0,offset:0},{opacity:0,offset:.15},{opacity:1,offset:.27},{opacity:1,offset:1}],{duration:1150,delay,fill:"both"});
   if(target)fxPulse(target,"enter",delay+920);
 }
}
// Public action cards have their own nonblocking presentation queue.
function clearActionCues(){
 cueEpoch++;clearTimeout(cueTimer);cueTimer=null;cueQueue=[];cueRequests=Promise.resolve();activeBattleCue=null;
 document.getElementById("battle-action-cue")?.remove();
}
function paintActionCue(animate=false){
 const host=$("#battle-cue-dock");if(!host)return;
 const cue=activeBattleCue;
 if(!cue){host.innerHTML='<span class="cue-placeholder">暂无临时行动</span>';return;}
 const hash=cards[cue.id]?.[5];
 host.innerHTML='<div id="battle-action-cue" class="battle-action-cue '+(cue.enemy?"cue-enemy":"cue-own")+(animate&&motionEnabled()?" cue-motion":"")+'" role="status">'+
   (hash?'<img alt="" src="https://shadowverse-wb.com/uploads/card_image/chs/card/'+esc(hash)+'.png">':"")+
   '<div><small>'+(cue.enemy?"对手 · ":"我方 · ")+esc(cue.label)+'</small><strong>'+esc(cue.text||cards[cue.id]?.[0]||"卡牌行动")+'</strong></div></div>';
}
function queueActionCues(items){
 if(!items.length)return;
 cueQueue.push(...items);
 if(cueQueue.length>12)cueQueue=cueQueue.slice(-12);
 if(cueTimer!=null)return;
 const next=()=>{
   activeBattleCue=cueQueue.shift()||null;paintActionCue(true);
   if(!activeBattleCue){cueTimer=null;return;}
   cueTimer=setTimeout(next,1450);
 };
 next();
}
function paintOpponentTurn(){
 const host=$("#opponent-turn-log");if(!host||!game)return;
 const cached=opponentLogCache?.id===game.gameId&&opponentLogCache?.seat===game.yourSeat?opponentLogCache:null;
 const logs=replay?replay.logs:demo?demoLogs:cached?.logs;
 const seq=demo&&!replay?(game.seq??demoLogs.length):game.seq;
 const result=opponentTurnHistory(logs,game.yourSeat,seq);
 const heading=$("#opponent-turn-heading");
 if(heading)heading.textContent=result.complete?"对手上一轮行动":"对手近期行动";
 const scroll=host.scrollTop;
 host.innerHTML=result.rows.length?historyLogRows(result.rows,true):'<span class="cue-placeholder">'+(!logs&&!demo&&!replay?"等待行动记录":"暂无行动记录")+'</span>';
 host.scrollTop=scroll;
}
function refreshOpponentTurn(state){
 if(demo||replay||!state?.gameId||state.seq==null)return;
 const id=state.gameId,seat=state.yourSeat,seq=Number(state.seq),stamp=epoch;
 if(opponentLogCache?.id===id&&opponentLogCache?.seat===seat&&opponentLogCache.seq>=seq)return;
 void publicReplayApi("games/"+id+"/spectate").then(info=>{
   if(stamp!==epoch||game?.gameId!==id||game?.yourSeat!==seat||demo||replay||!Array.isArray(info?.logs))return;
   if(opponentLogCache?.id===id&&opponentLogCache?.seat===seat&&opponentLogCache.seq>seq)return;
   opponentLogCache={id,seat,seq,logs:info.logs};
   paintOpponentTurn();
 }).catch(()=>{});
}
function confirmedCue(action){
 if(!action||action.actionType!=="move")return null;
 const kind=action.moveKind;
 if(!kind||kind==="ExtraPp")return null;
 const label=kind.startsWith("Play")?"使用卡牌":kind==="SuperEvolve"?"超进化":kind==="Evolve"?"进化":kind.startsWith("Attack")?"攻击":kind==="Fuse"?"融合":"发动能力";
 const id=action.cardId??null;
 return {id,label,text:cards[id]?.[0]||action.cardName||label,enemy:false};
}
function fetchOpponentCues(previous,state,confirmed){
 if(demo||replay||!previous||previous.gameId!==state.gameId||Number(state.seq)<=Number(previous.seq))return;
 // A single acknowledged own action cannot contain an opponent action.
 if(previous.isYourTurn&&confirmed&&Number(state.seq)-Number(previous.seq)===1)return;
 const id=state.gameId,stamp=epoch,visualStamp=cueEpoch;
 const live=()=>epoch===stamp&&cueEpoch===visualStamp&&game?.gameId===id&&!demo&&!replay&&game.status!=="finished";
 const request=publicReplayApi("games/"+id+"/spectate").catch(()=>null);
 cueRequests=cueRequests.then(async()=>{
   const info=await request;
   if(live()&&info)queueActionCues(opponentActionCues(info.logs,previous.seq,state.seq,state.yourSeat,cards));
 }).catch(()=>{});
}
function fxImpact(rect,tone="hit",delay=0){
 if(!rect)return;
 const el=document.createElement("div");el.className="battle-impact "+(tone==="heal"?"impact-heal":tone==="super"?"impact-super":"");
 const size=Math.max(46,Math.min(150,Math.max(rect.width,rect.height)*.9));
 Object.assign(el.style,{left:(rect.left+rect.width/2-size/2)+"px",top:(rect.top+rect.height/2-size/2)+"px",width:size+"px",height:size+"px"});
 fxLayer().append(el);
 fxAnimate(el,[{opacity:0,transform:"scale(.3)"},{opacity:1,transform:"scale(.75)",offset:.2},{opacity:.7,transform:"scale(1.15)",offset:.5},{opacity:0,transform:"scale(1.55)"}],{duration:720,delay,easing:"ease-out",fill:"both"},true);
}
function playBattleVisuals(changes,rects,confirmed){
 if(!motionEnabled())return;
 const isPlay=confirmed?.moveKind?.startsWith("Play");
 const isEvo=["Evolve","SuperEvolve"].includes(confirmed?.moveKind);
 let hitDelay=isPlay?620:isEvo?480:180;
 flyHandCards(changes);
 if(confirmed&&["Attack","AttackLeader"].includes(confirmed.moveKind)){
   const from=rects.get("board:"+confirmed.index),to=rects.get("target:0");
   if(from?.r&&to?.r&&from.img){
     const dx=to.r.left+to.r.width/2-from.r.left-from.r.width/2;
     const dy=to.r.top+to.r.height/2-from.r.top-from.r.height/2;
     fxGhost(from,[{transform:"translate(0,0)",opacity:.95},{transform:"translate("+dx*.88+"px,"+dy*.88+"px) scale(.92)",opacity:1,offset:.62},{transform:"translate("+dx*.95+"px,"+dy*.95+"px) scale(.85)",opacity:0}],{duration:520,easing:"ease-in"});
     hitDelay=360;
   }
 }
 // Cap effects per packet: a fast AI may finish several moves between polls.
 for(const e of changes.filter(e=>!["pp","copies","handNew","publicHandNew","handCount"].includes(e.kind)).sort((a,b)=>(["handNew","publicHandNew","handFull","overflowRisk"].includes(b.kind)?1:0)-(["handNew","publicHandNew","handFull","overflowRisk"].includes(a.kind)?1:0)).slice(0,20)){
   const node=fxNode(e.zone,e.index),r=fxRect(node);
   if(e.kind==="turn"){
     // Turn announcements are handled by the independent, configurable banner.
     continue;
   }else if(e.kind==="life"){
     const leader=fxLeader(e.zone);fxPulse(leader,e.delta<0?"hit":"heal",hitDelay);fxImpact(fxRect(leader),e.delta<0?"hit":"heal",hitDelay);
     fxText(fxRect(leader),fxSigned(e.delta),e.delta<0?"hit":"heal",hitDelay);
   }else if(["handWarn","handFull","overflowRisk"].includes(e.kind)){
     const anchor=main.querySelector((e.zone==="enemy"?".enemy-counts":".own-counts")+" .hand-capacity");
     fxPulse(anchor,e.kind==="handWarn"?"evolve":"hit");
     fxText(fxRect(anchor),e.kind==="handWarn"?"仅剩1格":e.kind==="handFull"?"手牌已满":"可能爆牌",e.kind==="handWarn"?"evolve":"hit",250);
   }else if(e.kind==="enter"){
     fxAnimate(node,[{opacity:.45,transform:"translateY("+(e.zone==="enemy"?-13:13)+"px) scale(.9)"},{opacity:1,transform:"none"}],{duration:460,delay:isPlay?220:100,easing:"ease-out",fill:"backwards"});
     fxPulse(node,"enter",isPlay?300:180);fxImpact(r,"heal",isPlay?300:180);fxText(r,"入场","enter",isPlay?420:240);
   }else if(e.kind==="leave"){
     const old=rects.get(e.zone+":"+e.oldIndex);
     fxGhost(old,[{opacity:.9,transform:"scale(1)"},{opacity:0,transform:"scale(.72)"}],{duration:580,delay:hitDelay+160,easing:"ease-in",fill:"both"});
     fxImpact(old?.r,"hit",hitDelay);fxText(old?.r,"离场","neutral",hitDelay+220);
   }else if(e.kind==="evolve"){
     fxPulse(node,e.level===2?"super":"evolve",180);fxImpact(r,e.level===2?"super":"heal",180);fxText(r,e.level===2?"超进化":"进化",e.level===2?"super":"evolve",260);
   }else if(e.kind==="stats"){
     const text=[e.atk?"攻 "+fxSigned(e.atk):"",e.hp?"命 "+fxSigned(e.hp):""].filter(Boolean).join("  ");
     const tone=e.hp<0||(!e.hp&&e.atk<0)?"hit":"heal";
     fxPulse(node,tone,hitDelay);fxImpact(r,tone,hitDelay);fxText(r,text,tone,hitDelay+(changes.some(x=>x.kind==="evolve"&&x.zone===e.zone&&x.index===e.index)?350:0));
   }else if(e.kind==="countdown")fxText(r,"吟唱 "+fxSigned(e.delta),"neutral");
   else if(e.kind==="effects"){
     const gained=e.gained||[],lost=e.lost||[];
     fxPulse(node,gained.length?"heal":"neutral",hitDelay+250);
     fxText(r,(gained.length?"获得 "+gained.slice(0,2).join("、"):"失去 "+lost.slice(0,2).join("、"))+(gained.length>2||lost.length>2?" …":""),gained.length?"heal":"neutral",hitDelay+450+(changes.some(x=>x.kind==="stats"&&x.zone===e.zone&&x.index===e.index)?650:0));
   }else if(e.kind==="keywords")fxPulse(node,"neutral");
 }
}
function battleRow(list,z,{me,other,ownTurn=false,mull=false,done=false,attackOps=[],interactive=true}) {
    const tiles=list.map((c,i)=>{
      const ops=interactive?valid(z,i):[], signal=readiness(z,c,ops,ownTurn,other.board);
      const baseCard=cards[idOf(c)]||[];
      const pp=resourceNumber(me.pp),extra=extraPpStatus(me,ownTurn).available?1:0;
      const availablePp=pp==null?null:pp+extra;
      const alt=z==="hand"?alternatePlayPlan(baseCard,ops,availablePp):[];
      const formKind=c.card?.form==="amulet"?"crystallize":c.card?.form==="spell"?"accelerate":null;
      const preview=z==="hand"&&!mull&&!done?alternatePreviewPlan(baseCard,c,ops,availablePp):null;
      const activeAlt=preview?.mode||null;
      const formMode=formKind?resolveAlternateMode(baseCard,formKind):activeAlt;
      const appearance=formMode?.imageHash?alternateFormCard(baseCard,formMode):baseCard;
      const battlefieldStatus=battlefieldStatusPlan(c,appearance,z);
      const presentation=statusPresentation(c,cards[idOf(c)],z,battlefieldStatus.hiddenLabels),v=presentation.stats;
      const stat=(cls,value,tone)=>value==null?"":'<b class="'+cls+' '+tone+'">'+esc(value)+'</b>';
      let statPlan=officialStatPlan(c,appearance,z);
      if(z==="hand"&&activeAlt){
        statPlan=statPlan.filter(s=>s.kind!=="cost"&&(!activeAlt.imageHash||!["attack","health"].includes(s.kind)));
        if(!activeAlt.imageHash&&baseCard[5])statPlan.push({kind:"cost",value:activeAlt.cost,tone:preview.legal?"stat-up":"",overlay:true});
      }
      const officialStats=officialStatMarkup(statPlan.filter(s=>s.overlay),z+"-"+i);
      const legacyStats=statPlan.filter(s=>!s.overlay).map(s=>stat(s.kind==="health"?"defense-stat":s.kind+"-stat",s.value,s.tone)).join("");
      const status=battlefieldStatusMarkup(battlefieldStatus)+officialStats+legacyStats+(c.type==="follower"?"":c.countdown!=null?'<b class="countdown-stat">吟唱 '+esc(c.countdown)+'</b>':c.stackCount!=null&&Number(c.stackCount)>0?'<b>'+esc(c.stackCount)+'</b>':"");
      const handCost=preview?'<span class="alternate-play-badge'+(preview.legal?"":" alternate-preview")+'" title="'+esc(preview.legal?"当前可用":"形态预览 · 当前不可使用")+'">'+esc(alternateModeLabel(activeAlt.kind)+" "+activeAlt.cost)+'</span>':alt.length?'<span class="alternate-play-badge">'+alt.map(x=>esc(x.label+(x.mode?" "+x.mode.cost:" · 费用未知"))).join(" / ")+'</span>':formKind&&!formMode?.imageHash?'<span class="alternate-play-badge">'+esc(alternateModeLabel(formKind))+'</span>':"";
      const special=z==="hand"&&ownTurn?abilityConditions(abilityText(cards[idOf(c)]),me,ops,other,{card:c,kind:catalogueKind(idOf(c),cards[idOf(c)]),zone:z,catalogue:cards}):{active:false,enhance:0};
      const draggable=z==="hand"&&ownTurn&&!replay&&!pendingChoice&&dragPlayActions(actions,me.hand,i).length>0;
      const attackDraggable=z==="board"&&ownTurn&&!replay&&!pendingChoice&&dragAttackTargets(actions,me.board,other.board,i).length>0;
      const pickTarget=interactive&&pendingChoice?.plan.zone===z&&pendingChoice.plan.targets.some(t=>t.index===i);
      const classes=[pickTarget?"choice-target":interactive&&pendingChoice?"choice-muted":special.active?"ready-gold":signal, c.isSuperEvolved?"super-frame":c.isEvolved?"evo-frame":"",
        draggable?"hand-draggable":"",attackDraggable?"attack-draggable":"",z==="hand"&&mull&&selection.has(i)?"selected":"",
        interactive&&z==="board"&&attackSource===i?"attack-source":"",
        z==="enemy"&&attackOps.some(a=>a.moveKind==="Attack"&&+a.target===i)?"attack-target":""].join(" ");
      const markers=(ops.some(a=>a.moveKind==="SuperEvolve")?'<span class="evo-badge super-badge" title="可超进化">S</span>':ops.some(a=>a.moveKind==="Evolve")?'<span class="evo-badge" title="可进化">E</span>':"")+
        (c.isSuperEvolved?'<em>超</em>':c.isEvolved?'<em>进</em>':"");
      const summary=presentation.rows.map(x=>x.detail).join(" · ");
      const badges=presentation.badges.length?'<span class="card-effects" title="'+esc(summary)+'">'+presentation.badges.map(x=>'<span class="effect-icon effect-'+x.tone+({"守护":" effect-ward","毁灭":" effect-bane","虹吸":" effect-drain","屏障":" effect-barrier","灵气":" effect-aura","威慑":" effect-intimidate","潜行":" effect-stealth","无法攻击":" effect-attack-sealed","免疫能力破坏":" effect-destroy-proof"}[x.label]||"")+'" title="'+esc(x.detail)+'">'+esc(x.short)+'</span>').join("")+(presentation.overflow?'<span class="effect-icon effect-neutral">+'+presentation.overflow+'</span>':"")+'</span>':"";
      const redrawMarker=z==="hand"&&mull&&!replay&&game.isYourTurn&&!done?'<span class="redraw-marker '+(selection.has(i)?"redraw-on":"")+'">'+(selection.has(i)?"✓ 换掉":"保留")+'</span>':"";
      return tile(idOf(c),"card:"+z+":"+i,status+handCost+(z==="hand"&&/魔力增幅时/.test(abilityText(cards[idOf(c)]))&&resourceNumber(c.boosts)!=null?'<span class="boost-counter" title="魔力增幅次数">增幅 '+esc(c.boosts)+'</span>':"")+(special.enhance?'<b class="enhance-cost" title="爆能强化 '+special.enhance+'">'+special.enhance+'</b>':"")+markers+redrawMarker+(pickTarget?'<span class="choice-target-label">选择目标</span>':"")+(formName(c.card)?'<span class="card-form">'+esc(formName(c.card))+'</span>':"")+badges,c.isSuperEvolved||c.isEvolved,classes,appearance);
    });
    if(z==="hand")return '<div class="row hand" style="--share:'+(88/Math.max(1,list.length))+'%">'+(mull&&!replay&&game.isYourTurn&&!done?'<div class="redraw-help">点击要换掉的卡牌，再次点击取消 · 已选 '+selection.size+' 张</div>':"")+tiles.join("")+'</div>';
    const slots=Array(5).fill("");
    tiles.forEach((markup,index)=>{const slot=boardSlotIndex(z,tiles.length,index);if(slot!=null)slots[slot]=markup;});
    return '<div class="row '+z+'"><div class="slot-grid">'+slots.map(markup=>'<div class="board-slot">'+markup+'</div>').join("")+'</div></div>';
  }


// Authoritative game is updated in accept() before this independent visual
// queue starts. Only the presentation DOM is delayed, never the network,
// server sequence, action legality or clock.
let presentationActive=false,presentationGeneration=0,presentationQueue=[];
const presentationAnimations=new Set(),presentationEffects=new Set();
let presentationCurrent=null;
function updatePresentationQueue(){
 const button=document.getElementById("presentation-skip");
 if(button)button.textContent="跳过演出"+(presentationQueue.length?" · 待播 "+presentationQueue.length+" 批":"");
}
function trackSceneAnimation(animation,dispose=null){
 presentationAnimations.add(animation);
 const completion=animation.finished.catch(()=>{}).finally(()=>{
  presentationAnimations.delete(animation);presentationEffects.delete(completion);
  if(dispose)dispose();
 });
 presentationEffects.add(completion);
 return completion;
}
async function waitSceneEffects(stamp){
 while(sceneAlive(stamp)&&presentationEffects.size)
  await Promise.all([...presentationEffects]);
}
let presentationScene=null,presentationGhosts=new Set();
let presentationTrace=[];
function tracePresentation(event,details={}){
 presentationTrace.push({time:new Date().toISOString(),event,...details});
 if(presentationTrace.length>35)presentationTrace.shift();
 const el=document.querySelector("#presentation-status");
 if(el)el.textContent=event==="skip"?"演出未启动："+(details.reason||"未知"):event==="plan"?"演出："+details.actions+" 个动作 / "+details.frames+" 个结算局面":event==="error"?"演出异常，已同步":event==="finished"?"演出完成":event==="cancel"?"演出已跳过":"正在演出";
}
const sceneAlive=stamp=>presentationActive&&stamp===presentationGeneration;
const sceneDelay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function htmlNode(markup){
 const t=document.createElement("template");t.innerHTML=markup;return t.content.firstElementChild;
}
function reconcileBattleNode(old,next){
 if(!old||!next)return;
 if(old.isEqualNode(next))return;
 if(old.nodeType!==next.nodeType||old.nodeName!==next.nodeName||old.namespaceURI!==next.namespaceURI||
   (old.nodeType===1&&((old.id||next.id)&&old.id!==next.id||(old.dataset?.id||next.dataset?.id)&&old.dataset?.id!==next.dataset?.id))){
  old.replaceWith(next.cloneNode(true));return;
 }
 if(old.nodeType!==1){old.nodeValue=next.nodeValue;return;}
 for(const a of [...old.attributes])if(!next.hasAttribute(a.name))old.removeAttribute(a.name);
 for(const a of next.attributes)if(old.getAttribute(a.name)!==a.value)old.setAttribute(a.name,a.value);
 // History and live action docks own their children. Their paint functions
 // update them after a normal render instead of discarding scroll state.
 if(old.id==="opponent-turn-log"||old.id==="battle-cue-dock")return;
 const current=[...old.childNodes],desired=[...next.childNodes];
 for(let i=0;i<desired.length;i++){
  if(current[i])reconcileBattleNode(current[i],desired[i]);
  else old.append(desired[i].cloneNode(true));
 }
 for(let i=desired.length;i<current.length;i++)current[i].remove();
}
function commitBattleMarkup(markup){
 const desired=htmlNode(markup),current=main.firstElementChild;
 if(current?.classList.contains("reference-board"))reconcileBattleNode(current,desired);
 else main.replaceChildren(desired);
}
function sceneStatus(phase,seq){
 const field=main.querySelector(".reference-field");if(!field)return;
 field.dataset.presentationPhase=phase;field.dataset.presentationSeq=String(seq??"");
}
function cancelPresentation(sync=false){
 const was=presentationActive;
 presentationGeneration++;presentationActive=false;presentationQueue=[];presentationScene=null;presentationCurrent=null;
 for(const a of presentationAnimations)try{a.cancel();}catch{}
 presentationAnimations.clear();presentationEffects.clear();
 for(const g of presentationGhosts)g.remove();
 presentationGhosts.clear();
 main.querySelectorAll(".presentation-source-hidden").forEach(x=>x.classList.remove("presentation-source-hidden"));
 main.querySelectorAll(".presentation-locked").forEach(x=>x.classList.remove("presentation-locked"));
 const field=main.querySelector(".reference-field");if(field){delete field.dataset.presentationPhase;delete field.dataset.presentationSeq;}
 document.getElementById("presentation-skip")?.remove();
 if(was){clearActionCues();if(sync){tracePresentation("cancel");resetCardVoices();if(game)render(null,true);}}
}
function sceneAnimate(node,frames,duration,stamp,easing="ease-in-out"){
 if(!node||!sceneAlive(stamp))return Promise.resolve();
 // Fixed duration regardless of network throughput or queue depth.
 if(typeof node.animate!=="function")return sceneDelay(duration);
 try{
  const a=node.animate(frames,{duration,easing,fill:"forwards"});
  return trackSceneAnimation(a);
 }catch{return sceneDelay(duration);}
}
function sceneGhost(node,rect,id,evolved=false){
 if(!rect)return null;
 const el=document.createElement("div");el.className="battle-fx-ghost presentation-ghost";
 const img=node?.querySelector("img")?.cloneNode(true);
 if(img){img.removeAttribute("loading");el.append(img);}
 else {
  const hash=(evolved&&cards[id]?.[6])||cards[id]?.[5];
  if(hash){const art=document.createElement("img");art.alt="";art.src="https://shadowverse-wb.com/uploads/card_image/chs/card/"+hash+".png";el.append(art);}
  else {const name=document.createElement("span");name.textContent=cards[id]?.[0]||"卡牌行动";el.append(name);}
 }
 Object.assign(el.style,{left:rect.left+"px",top:rect.top+"px",width:rect.width+"px",height:rect.height+"px"});
 fxLayer().append(el);presentationGhosts.add(el);return el;
}
function dropSceneGhost(el){if(el){presentationGhosts.delete(el);el.remove();}}
const moveTo=(x,y,scale=1)=>"translate("+x+"px,"+y+"px) scale("+scale+")";
function stageBoard(state,final=false){
 if(!state?.battle)return;
 const [me,other]=sides(state);
 const view={me,other,interactive:false};
 // The public hand is part of the staged board, not a separate polling
 // channel. Reconcile counts and revealed copies at each known boundary.
 const publicHand=main.querySelector(".opponent-hand-wrap");
 if(publicHand)reconcileBattleNode(publicHand,htmlNode(publicHandHtml(other)));
 for(const [zone,p,list] of [["enemy",other,other.board],["board",me,me.board],...(final&&Array.isArray(me.hand)?[["hand",me,me.hand]]:[])]){
  const old=main.querySelector(".row."+zone);if(!old||!Array.isArray(list))continue;
  const desired=htmlNode(battleRow(list,zone,view));reconcileBattleNode(old,desired);
 }
 for(const [zone,p] of [["board",me],["enemy",other]]){
  const life=fxLeader(zone);if(life&&p.life!=null)life.textContent=String(p.life);
  paintLeaderResources(p,zone==="board");
  const prefix=zone==="board"?".own-control":".enemy-control";
  const pp=main.querySelector(prefix+" .pp-value");
  if(pp&&p.pp!=null&&p.maxPp!=null){pp.firstChild.nodeValue=String(p.pp);const small=pp.querySelector("small");if(small)small.textContent=" / "+p.maxPp;}
  const beads=main.querySelectorAll(prefix+" .pp-beads>span");
  if(p.pp!=null&&p.maxPp!=null)beads.forEach((b,i)=>b.className=i<Number(p.pp)?"lit":i<Number(p.maxPp)?"empty":"locked");
 }
}
function matchingSceneCard(state,zone,id){
 if(id==null)return null;
 const [me,other]=sides(state),list=zone==="enemy"?other.board:me.board;
 const positions=(list||[]).flatMap((c,i)=>String(idOf(c))===String(id)?[i]:[]);
 return positions.length===1?fxNode(zone,positions[0]):null;
}
function showSceneAction(action){
 const label=({play:"使用卡牌",attack:"攻击",evolve:"进化",super_evolve:"超进化",act:"发动能力",skill:"效果发动",summon:"召唤",fuse:"融合",turn:"结束回合"})[action.kind]||"行动";
 activeBattleCue={id:action.id,label,text:action.label||cards[action.id]?.[0]||label,enemy:Number(action.seat)!==Number(game?.yourSeat)};
 paintActionCue(true);
}
async function commitScene(step,stamp,attackGhost=null){
 if(!step.after||!sceneAlive(stamp))return;
 const before=presentationScene||step.before,after=step.after;
 const changes=battleVisualDiff(battleVisualSnapshot(before),battleVisualSnapshot(after));
 const old=captureBattleVisuals(changes,null);
 // Capture survivors before the DOM changes. Only unique card IDs can be
 // followed through a shift in slot indexes; indistinguishable copies snap.
 const positions=new Map();
 for(const [zone,p] of [["board",sides(before)[0]],["enemy",sides(before)[1]]]){
  const list=p.board||[];
  for(let i=0;i<list.length;i++){
   const id=String(idOf(list[i]));if(list.filter(c=>String(idOf(c))===id).length!==1)continue;
   const node=fxNode(zone,i),r=fxRect(node);if(r)positions.set(zone+":"+id,r);
  }
 }
 stageBoard(after,step.final);presentationScene=after;sceneStatus("settlement",step.seq);
 // Start inferred entrance lines at the actual board-entry boundary,
 // not after all entry/shift animations finish.
 step.onEntry?.();
 const tasks=[];
 for(const [zone,p] of [["board",sides(after)[0]],["enemy",sides(after)[1]]]){
  for(let i=0;i<(p.board||[]).length;i++){
   const id=String(idOf(p.board[i])),prev=positions.get(zone+":"+id),node=fxNode(zone,i),r=fxRect(node);
   if(prev&&r&&(p.board||[]).filter(c=>String(idOf(c))===id).length===1&&Math.hypot(prev.left-r.left,prev.top-r.top)>2&&!(attackGhost?.zone===zone&&String(attackGhost.id)===id))
    tasks.push(sceneAnimate(node,[{transform:moveTo(prev.left-r.left,prev.top-r.top)},{transform:"none"}],230,stamp,"ease-out").then(()=>{if(node.isConnected)node.getAnimations().filter(a=>a.playState==="finished").forEach(a=>a.cancel());}));
  }
 }
 for(const e of changes){
  const node=fxNode(e.zone,e.index),r=fxRect(node);
  if(e.kind==="leave"){
   const saved=old.get(e.zone+":"+e.oldIndex);
   if(attackGhost?.zone===e.zone&&String(attackGhost.id)===String(e.id))continue;
   if(saved?.r){
    const ghost=sceneGhost(null,saved.r,e.id);if(saved.img&&ghost){ghost.replaceChildren(saved.img);}
    if(ghost)tasks.push(sceneAnimate(ghost,[{opacity:1,transform:"scale(1)"},{opacity:0,transform:"scale(.66)"}],310,stamp,"ease-in").then(()=>dropSceneGhost(ghost)));
   }
  }else if(e.kind==="life"){
   const leader=fxLeader(e.zone);fxImpact(fxRect(leader),e.delta<0?"hit":"heal");fxText(fxRect(leader),fxSigned(e.delta),e.delta<0?"hit":"heal");
  }else if(e.kind==="stats"){
   if(e.hp<0)fxImpact(r,"hit");else if(e.atk||e.hp)fxImpact(r,"heal");
   fxText(r,[e.atk?"攻 "+fxSigned(e.atk):"",e.hp?"命 "+fxSigned(e.hp):""].filter(Boolean).join(" "),e.hp<0?"hit":"heal");
  }else if(e.kind==="enter"){
   if(node)tasks.push(sceneAnimate(node,[{opacity:.25,transform:"scale(.86)"},{opacity:1,transform:"none"}],250,stamp,"ease-out").then(()=>{if(node.isConnected)node.getAnimations().filter(a=>a.playState==="finished").forEach(a=>a.cancel());}));
  }else if(e.kind==="evolve"){
   fxImpact(r,e.level===2?"super":"heal");fxText(r,e.level===2?"超进化":"进化",e.level===2?"super":"evolve");
  }else if(e.kind==="effects"||e.kind==="keywords")fxPulse(node,"neutral");
 }
 step.onSettlement?.();
 // A public gain should animate at the boundary where its visible count
 // increases. Do not animate a speculative gain from an omitted list.
 const handChanges=changes.filter(e=>e.zone!=="enemy"||e.kind!=="publicHandNew"||!sides(after)[1].publicHandPending);
 if(step.final)flyHandCards(handChanges);
 else flyHandCards(handChanges.filter(e=>e.zone==="enemy"&&["publicHandNew","handCount"].includes(e.kind)));
 await Promise.all(tasks);
}
async function animateSceneAction(action,step,stamp,commit){
 if(!sceneAlive(stamp))return;
 const before=presentationScene||step.before,loc=locatePresentationAction(before,action);
 showSceneAction(action);sceneStatus(action.kind,step.seq);
 if(!loc){await sceneDelay(100);if(commit)await commitScene(step,stamp);return;}
 const source=loc.sourceIndex==null?null:fxNode(loc.sourceZone,loc.sourceIndex),from=fxRect(source);
 const target=loc.targetLeader?fxLeader(loc.targetZone):loc.targetIndex==null?null:fxNode(loc.targetZone,loc.targetIndex);
 const targetRect=fxRect(target);
 if((action.kind==="evolve"||action.kind==="super_evolve")&&source){
  const tone=action.kind==="super_evolve"?"super":"heal";
  fxImpact(from,tone);
  await sceneAnimate(source,[{transform:"none",filter:"brightness(1)"},{transform:"scale(1.08)",filter:"brightness(1.6)"}],180,stamp,"ease-in");
  if(!sceneAlive(stamp))return;
  if(source.isConnected)source.getAnimations().filter(a=>a.playState==="finished").forEach(a=>a.cancel());
  // Apply only the explicitly known evolution appearance now. If this is
  // the last action at an exact boundary, settlement has the real stats.
  if(commit){await commitScene(step,stamp);}
  else {
   const evolved=evolutionPresentationState(before,action);
   if(evolved!==before){
    stageBoard(evolved);presentationScene=evolved;
    fxText(fxRect(fxNode(loc.zone,loc.sourceIndex)),action.kind==="super_evolve"?"超进化":"进化",action.kind==="super_evolve"?"super":"evolve");
   }
  }
  if(!sceneAlive(stamp))return;
  const node=fxNode(loc.zone,loc.sourceIndex);
  if(node){
   await sceneAnimate(node,[{transform:"scale(1.08)",filter:"brightness(1.4)"},{transform:"none",filter:"brightness(1)"}],220,stamp,"ease-out");
   if(node.isConnected)node.getAnimations().filter(a=>a.playState==="finished").forEach(a=>a.cancel());
  }
  return;
 }
 if(action.kind==="attack"&&from&&targetRect){
  const vector=collisionVector(from,targetRect),ghost=sceneGhost(source,from,action.id);
  if(vector&&ghost){
   source.classList.add("presentation-source-hidden");
   const contact=moveTo(vector.x,vector.y,.92);
   const distance=Math.hypot(vector.x,vector.y),back=distance>1?moveTo(-vector.x/distance*9,-vector.y/distance*9,1.02):"none";
   await sceneAnimate(ghost,[{transform:"none"},{transform:back}],150,stamp,"ease-out");
   await sceneAnimate(ghost,[{transform:back},{transform:contact}],320,stamp,"ease-in");
   if(!sceneAlive(stamp)){dropSceneGhost(ghost);return;}
   sceneStatus("collision",step.seq);fxImpact(targetRect,"hit");
   void sceneAnimate(target,[{transform:"none"},{transform:"scale(.94)"},{transform:"none"}],160,stamp,"ease-out").then(()=>{if(target.isConnected)target.getAnimations().filter(a=>a.playState==="finished").forEach(a=>a.cancel());});
   const settle=commit?commitScene(step,stamp,{zone:loc.zone,id:action.id}):Promise.resolve();
   await sceneDelay(120);
   if(!sceneAlive(stamp)){dropSceneGhost(ghost);return;}
   // The server's post-action state, not local damage arithmetic, decides
   // whether the attacker returns or vanishes at contact.
   const dest=commit?matchingSceneCard(step.after,loc.zone,action.id):source;
   if(dest)dest.classList.add("presentation-source-hidden");
   const r=fxRect(dest);
   await sceneAnimate(ghost,r?[{transform:contact},{transform:moveTo(r.left-from.left,r.top-from.top)}]:[{transform:contact,opacity:1},{transform:contact+" scale(.7)",opacity:0}],320,stamp,"ease-out");
   source.classList.remove("presentation-source-hidden");dest?.classList.remove("presentation-source-hidden");dropSceneGhost(ghost);
   await settle;return;
  }
 }
 if(action.kind==="play"||action.kind==="summon"){
  if(action.kind==="play"&&loc.zone==="enemy"&&!step.exact){
   const label=main.querySelector(".public-hand-title");
   if(label)label.textContent="公开手牌 · 等待同步";
  }
  const row=main.querySelector(".row."+loc.zone),field=fxRect(row);
  const reveal=from||fxRect(loc.zone==="enemy"?main.querySelector(".opponent-cards"):main.querySelector(".row.hand"))||field;
  if(field&&reveal&&action.id!=null){
   let dest=null;
   if(commit&&step.after){
    const p=action.seat===0?step.after.battle.first:step.after.battle.second,list=p.board||[];
    const positions=list.flatMap((c,i)=>String(idOf(c))===String(action.id)?[i]:[]);
    if(positions.length===1){const index=boardSlotIndex(loc.zone,list.length,positions[0]);if(index!=null)dest=fxRect(row.querySelectorAll(".board-slot")[index]);}
   }
   dest=dest||field;
   const w=from?.width||Math.min(100,field.height*.66),h=w*687/530;
   const initial=from||{left:reveal.left+reveal.width/2-w/2,top:reveal.top+reveal.height/2-h/2,width:w,height:h};
   const ghost=sceneGhost(source,initial,action.id);
   if(ghost){
    source?.classList.add("presentation-source-hidden");
    const x=dest.left+dest.width/2-initial.left-initial.width/2,y=dest.top+dest.height/2-initial.top-initial.height/2;
    await sceneAnimate(ghost,[{opacity:.65,transform:"scale(.8)"},{opacity:1,transform:moveTo(x*.55,y*.55,1.13),offset:.55},{opacity:1,transform:moveTo(x,y)}],action.kind==="summon"?220:480,stamp,"ease-out");
    if(sceneAlive(stamp)&&commit)await commitScene(step,stamp);
    await sceneAnimate(ghost,[{opacity:1,transform:moveTo(x,y)},{opacity:0,transform:moveTo(x,y,.96)}],action.kind==="summon"?80:130,stamp,"ease-out");
    source?.classList.remove("presentation-source-hidden");dropSceneGhost(ghost);return;
   }
  }
 }
 if(source){
  const tone=action.kind==="super_evolve"?"super":action.kind==="evolve"?"heal":"hit";
  if(action.kind!=="turn")fxImpact(from,tone);
  await sceneAnimate(source,[{transform:"none",filter:"brightness(1)"},{transform:"scale(1.07)",filter:"brightness(1.3)"},{transform:"none",filter:"brightness(1)"}],270,stamp,"ease-out");
  if(source.isConnected)source.getAnimations().filter(a=>a.playState==="finished").forEach(a=>a.cancel());
 }else {
  // Do not flash an unidentifiable card for only 150ms. Keep the actual
  // action cue visible long enough to read; no guessed attack target.
  await sceneDelay(action.kind==="turn"?220:500);
 }
 if(commit&&sceneAlive(stamp))await commitScene(step,stamp);
}
function startPresentation(before,after,confirmed=null,info=null){
 const reason=!motionEnabled()?"动画已关闭或系统减少动态效果":document.hidden?"页面在后台":!before?.battle||!after?.battle||before.gameId!==after.gameId?"初始局面":String(before.phase).startsWith("mulligan")||String(after.phase).startsWith("mulligan")?"换牌阶段":!main.querySelector(".reference-field")?"战场未挂载":before.seq==null||after.seq==null||!Number.isFinite(Number(before.seq))||!Number.isFinite(Number(after.seq))||Number(after.seq)<=Number(before.seq)?"无递增行动序号":null;
 if(reason){tracePresentation("skip",{reason,from:before?.seq??null,to:after?.seq??null});return false;}
 // Fetch public frames/logs at receipt time, not when the packet reaches
 // the head of the queue. The network clock and visual clock are separate.
 const needInfo=info==null&&!demo&&!replay&&(voicePlayer.enabled||!confirmed||Number(after.seq)-Number(before.seq)>1);
 const request=needInfo?publicReplayApi("games/"+after.gameId+"/spectate").catch(()=>null):Promise.resolve(info||{logs:[]});
 // Retain each accepted sequence interval; no coalescing of increasing
 // sequence numbers. JSON responses are immutable for the presentation.
 presentationQueue.push({before,after,confirmed,request});
 updatePresentationQueue();
 if(presentationActive)return true;
 presentationActive=true;presentationScene=before;
 const stamp=++presentationGeneration;
 cancelHandDrag();clearActionCues();clearLifePopup();
 main.querySelector(".reference-board")?.classList.add("presentation-locked");
 const skip=document.createElement("button");skip.id="presentation-skip";skip.dataset.id="presentation-skip";skip.textContent="跳过演出";skip.className="presentation-skip";
 main.querySelector(".battle-info-current")?.prepend(skip);
 updatePresentationQueue();
 sceneStatus("queued",after.seq);
 tracePresentation("queued",{from:before.seq,to:after.seq,confirmed:confirmed?.moveKind??null});
 void (async()=>{
  try{
   while(sceneAlive(stamp)&&presentationQueue.length){
    const item=presentationQueue.shift();presentationCurrent=item;
    updatePresentationQueue();
    // Do not discard a slow but valid spectate response at 1500ms.
    // publicReplayApi already enforces a 20s network timeout. Skip/navigation
    // remain available, and later accepted packets keep buffering.
    const data=voiceSpectateInfo(await item.request);
    if(!sceneAlive(stamp))return;
    const steps=presentationPlan(item.before,item.after,item.confirmed,data,cards);
    tracePresentation("plan",{from:item.before.seq,to:item.after.seq,logs:Array.isArray(data?.logs)?data.logs.length:0,frames:steps.filter(s=>s.exact).length,actions:steps.reduce((n,s)=>n+s.actions.length,0),spectate:!!data});
    const voices=voicePlayer.enabled?transitionVoiceEvents(item.before,item.after,item.confirmed,data?.logs||[],cards,steps):[];
    const playEntries=seq=>{
     const entries=voices.filter(v=>v.entry==="summon"&&v.seq<=seq);
     for(const ev of entries)voices.splice(voices.indexOf(ev),1);
     if(entries.length)voicePlayer.enqueue(entries);
    };
    for(const step of steps){
     if(!sceneAlive(stamp))return;
     if(step.exact){
      step.onEntry=()=>{if(sceneAlive(stamp))playEntries(step.seq);};
      step.onSettlement=()=>{
       if(!sceneAlive(stamp))return;
       const settled=voices.filter(v=>v.settlement&&v.seq===step.seq);
       for(const ev of settled)voices.splice(voices.indexOf(ev),1);
       if(settled.length)voicePlayer.enqueue(settled);
      };
     }
     if(!step.actions.length){
      // Even when public action logs are absent, observed state transitions
      // remain visible. Do not invent the attacker or intermediate damage.
      await commitScene(step,stamp);
      if(sceneAlive(stamp))playEntries(step.seq);
      await waitSceneEffects(stamp);
      if(sceneAlive(stamp))await sceneDelay(180);
      continue;
     }
     for(let i=0;i<step.actions.length;i++){
      const action=step.actions[i];
      const vi=voices.findIndex(v=>v.id===String(action.id)&&v.seat===action.seat&&(action.kind==="summon"?v.entry==="summon"&&!v.inferred&&v.seq===step.seq:!v.entry&&(v.slot===action.kind||action.kind==="play"&&v.slot.startsWith("play"))&&v.seq===step.seq));
      if(vi>=0)voicePlayer.enqueue(voices.splice(vi,1));
      tracePresentation("action-start",{seq:step.seq,kind:action.kind,queued:presentationQueue.length});
      await animateSceneAction(action,step,stamp,i===step.actions.length-1&&step.exact);
      await waitSceneEffects(stamp);
      if(!sceneAlive(stamp))return;
      tracePresentation("action-end",{seq:step.seq,kind:action.kind,queued:presentationQueue.length});
     }
     if(step.exact)playEntries(step.seq);
    }
    if(voices.length)voicePlayer.enqueue(voices);
    presentationCurrent=null;
   }
  }catch(e){tracePresentation("error",{message:String(e?.message||"unknown").slice(0,180)});console.warn("Battle presentation skipped",e?.message);}
  finally{
   if(sceneAlive(stamp)){
    tracePresentation("finished",{seq:game?.seq??null});
    cancelPresentation(false);
    if(game)render(null,true);
   }
  }
 })();
 return true;
}
document.addEventListener("visibilitychange",()=>{if(document.hidden&&presentationActive)cancelPresentation(true);});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&presentationActive&&!modal.open){e.preventDefault();cancelPresentation(true);}});

function render(confirmed=null,settled=false) {
  if(presentationActive)return;
  cancelHandDrag();

  const [me, other] = sides(),
    done = game.status === "finished",
    mull = game.phase.startsWith("mulligan"),
    ownTurn = game.isYourTurn && !done && !mull;
  const nextVisual=battleVisualSnapshot(game);
  const sameVisual=visualPrevious&&nextVisual&&visualPrevious.gameId===nextVisual.gameId&&visualPrevious.seat===nextVisual.seat;
  if(!sameVisual){visualArchive=[];lastLifeFeedback=[];clearLifePopup();clearActionCues();document.getElementById("battle-fx-layer")?.remove();}
  const changes=battleVisualDiff(visualPrevious,nextVisual);
  const lifeEvents=lifeFeedback(changes);
  if(lifeEvents.length)lastLifeFeedback=lifeEvents;
  const fxConfirmed=sameVisual?confirmed:null;
  const rects=motionEnabled()?captureBattleVisuals(changes,fxConfirmed):new Map();
  visualPrevious=nextVisual;
  if(changes.length)visualArchive=[...changes,...visualArchive].slice(0,80);
  actions = game.isYourTurn && !done ? (game.legalActions || []) : [];
  if(pendingChoice&&(pendingChoice.gameId!==game.gameId||String(pendingChoice.seq)!==String(game.seq)||!ownTurn))pendingChoice=null;
  const evo=evolutionStatus(me,actions,ownTurn&&!replay,Number(game.yourSeat)===1);
  const enemyEvo=evolutionStatus(other,[],false,Number(game.yourSeat)===0);
  const attackOps = attackSource == null ? [] : valid("board", attackSource).filter(a => ["Attack","AttackLeader"].includes(a.moveKind));
  function stats(p,name,own) {
    const resource=own?evo:enemyEvo;
    const point=(kind,state,points)=>{
      const drag=own&&ownTurn&&!replay&&!pendingChoice&&evolveDragTargets(actions,me.board,kind==="ep"?"Evolve":"SuperEvolve").length>0;
      const title=!state.unlocked?"第 "+state.threshold+" 回合解禁":Number(points)<=0?"点数已耗尽":drag?"拖到随从上进行"+(kind==="ep"?"进化":"超进化"):"已解禁 · 剩余点数";
      return '<span class="evo-orb '+kind+(state.lit&&!mull?" "+kind+"-live":"")+(drag?" evo-draggable":"")+'" data-evo="'+kind+'" title="'+esc(title)+'"><small>'+kind.toUpperCase()+'</small><b>'+esc(points)+'</b></span>';
    };
    const owner=replay?(replayOwners[p.isSecond?1:0]||""):!demo?(own?resolveOwnerName(agent):opponentOwner):"";
    const leader='<div class="leader-identity">'+(!demo&&!replay&&resolveDeckClass(own?agent:opponentMeta)?officialClassHtml(resolveDeckClass(own?agent:opponentMeta)):"")+'<div class="leader-names"><strong title="'+esc(name)+'">'+esc(name)+'</strong>'+(!demo||replay?'<small class="leader-owner" title="'+esc(owner||"公开用户名未取得")+'">'+esc(owner||"公开用户名未取得")+'</small>':"")+'<small class="leader-seat">'+(p.isSecond?"后手":"先手")+(p.maxLife!=null?' · 生命上限 '+esc(p.maxLife):"")+'</small></div><b class="life" title="生命值上限 '+esc(p.maxLife??"未提供")+'">'+esc(p.life)+'</b></div>';
    return '<div class="reference-leader '+(own?'own-leader':'enemy-leader')+'">'+
      (!own&&attackOps.some(a=>a.moveKind==="AttackLeader")?btn("attack-leader",leader,"leader-target"):leader)+
      '<span class="evo-points">'+point("ep",resource.ep,p.ep)+point("sep",resource.sep,p.sep)+'</span>'+leaderSideHtml(p,own)+'</div>';
  }
  function counters(p,own) {
    return '<div class="reference-counts '+(own?"own-counts":"enemy-counts")+'"><span>墓场 <b>'+esc(p.graveyardCount)+'</b>'+(p.banishedCount!=null?'　消失 <b>'+esc(p.banishedCount)+'</b>':"")+'</span><span class="hand-capacity '+(handCapacity(p.handCount).tone?'hand-'+handCapacity(p.handCount).tone:'')+'">手牌 <b>'+esc(p.handCount)+'/9</b>　牌库 <b class="deck-count">'+esc(p.deckCount)+'</b>'+(handCapacity(p.handCount).tone?'<strong class="hand-cap-label">'+(handCapacity(p.handCount).tone==="full"?"手牌已满 · 注意爆牌":"仅剩 1 个空位")+'</strong>':"")+'</span></div>';
  }
  const row=(list,z)=>battleRow(list,z,{me,other,ownTurn,mull,done,attackOps});
  const result = replay&&done&&game.battle.winner==null ? "对局结束" : game.battle.isBothLose ? "双方落败" : game.battle.isDraw ? "平局" : game.battle.winner == game.yourSeat ? "胜利" : "败北";
  const turnText=done?result:mull?"开局重新抽取": "第 "+esc(me.turnCount)+" 回合"+(game.battle.totalTurns!=null?" · 总回合 "+esc(game.battle.totalTurns)+(game.battle.turnLimit!=null?"/"+esc(game.battle.turnLimit):""):"");
  const prompt=replay?(replay.replayFrames[replayIndex].description||"重播"):done?"对局结束":!game.isYourTurn?"等待对手":mull?"选择要换掉的卡":pendingChoice?"选择能力目标":attackSource!=null?"选择攻击目标": "我方行动";
  const extra=replay?{available:me.canUseExtraPp===true,label:me.canUseExtraPp?"可用 · 重播记录":"不可用 · 重播记录"}:extraPpStatus(me,ownTurn);
  function pp(p,own) {
    const max=Number(p.maxPp)||0, now=Number(p.pp)||0;
    return '<div class="pp-box"><small>'+(own?"我方":"对手")+' PP</small><div class="pp-value">'+esc(now)+'<small> / '+esc(max)+'</small></div><div class="pp-beads">'+Array.from({length:10},(_,i)=>'<span class="'+(i<now?'lit':i<max?'empty':'locked')+'"></span>').join("")+'</div></div>';
  }
  const notices=collectEvolutionNotices(evo,ownTurn&&!replay);
  const resultHtml=done&&!resultDismissed?'<div class="result-overlay"><div class="result-card '+(result==="胜利"?"victory":"defeat")+'" role="dialog" aria-label="对局结算"><div class="result-ornament">✦　◇　✦</div><small>'+(result==="胜利"?"VICTORY":result==="败北"?"DEFEAT":"RESULT")+'</small><h2>'+result+'</h2><p>第 '+esc(me.turnCount)+' 回合 · '+esc(me.life)+' : '+esc(Math.max(0,other.life))+'</p>'+settlementLifeHtml()+(!demo&&!replay?'<p id="settlement-status" aria-live="polite">'+esc(settlement?.gameId===game.gameId?settlement.label:"正在同步评分与战绩…")+'</p>':"")+btn("dismiss-result","查看战场")+btn(replay?"replay-list":demo?"demo":"home",replay?"其他对局":demo?"再次演练":"返回大厅","primary")+'</div></div>':"";
  const battleMarkup='<section class="table reference-board '+(mull&&game.isYourTurn&&!done?'reference-mulligan':'')+'">'+
    '<aside class="battle-left-rail"><div class="top-left">'+btn("menu","☰ 菜单","menu")+btn("state-info","局面数据","fixture-open")+(overflowArchive.length?btn("history-tab:overflow","疑似爆牌","mobile-overflow-link"):"")+(demo&&!replay?btn("fixture-panel","JSON 调试","fixture-open"):"")+(fixture?'<div class="fixture-nav">'+btn("fixture-prev","上一帧")+btn("fixture-next","下一帧")+'</div>':"")+'</div>'+
    '<div class="reference-side"><section class="inspector" aria-label="卡牌详情"><div class="inspector-heading"><span>卡牌详情</span>'+btn("inspect-expand","展开","inspect-expand")+'</div><div id="card-inspector" class="inspector-body"><p class="muted">悬停卡牌查看能力<br>点击卡牌选择操作</p></div></section>'+btn("history","▤ 对战记录","history-button")+
    '<section class="effect-panel"><div class="inspector-heading">附加效果 / 当前状态</div><div id="effect-info">'+esc(prompt)+'</div></section>'+overflowNoticeHtml()+'</div>'+counters(me,true)+'</aside>'+
    '<div class="reference-top">'+publicHandHtml(other)+stats(other,opponent||"对手",false)+'</div>'+counters(other,false)+
    '<div class="reference-field"><div class="battle-info-lane" role="complementary" aria-label="战场临时信息"><section class="battle-info-history"><small id="opponent-turn-heading">对手上一轮行动</small><div id="opponent-turn-log"></div></section><section class="battle-info-current"><small>临时行动</small><div id="battle-cue-dock"></div></section></div><div class="field-half enemy-field-half"><small class="field-label">对手战场</small>'+row(other.board,"enemy")+'</div><div class="turn">'+(replay?"真实重播 "+(replayIndex+1)+"/"+replay.replayFrames.length+" · ":fixture?"JSON "+(fixtureIndex+1)+"/"+fixture.length+" · ":demo?"演练 · ":"")+turnText+'　'+esc(prompt)+'</div><div class="field-half own-field-half"><small class="field-label">己方战场</small>'+row(me.board,"board")+'</div></div>'+
    '<aside class="reference-controls"><div class="enemy-control">'+pp(other,false)+'</div><div class="turn-control">'+
    (replay?replayControls():done?btn("show-result",result,"orb"):game.isYourTurn?(mull?btn("redraw",selection.size?"换牌 ×"+selection.size:"全部保留","orb"):actions.some(a=>a.actionType==="end_turn")?btn("end","结束<br>回合","orb"):""):'<div class="orb waiting-orb">对手<br>回合</div>')+
    (!demo&&!replay&&!done?'<div id="turn-clock" class="turn-clock" role="timer" aria-label="行动超时倒计时"><small>行动剩余 · 估算</small><strong>--:--</strong><span class="clock-track"><span></span></span><small class="clock-hint"></small></div>':"")+
    (pendingChoice?'<div class="choice-controls"><small>'+esc(pendingChoice.name)+' · 选择目标</small>'+btn("cancel-choice","取消选择")+btn("choice-advanced","兼容选择")+"</div>":attackSource!=null?btn("cancel-attack","取消攻击"):"")+'</div><div class="own-control">'+pp(me,true)+
    (me.isSecond?'<div class="extra-pp '+(extra.available?'extra-live':'')+'"><strong>额外能量点 +1</strong><small>'+esc(replay?extra.label:extra.available?"可用 · 出牌时自动扣除":extra.label)+'</small></div>':"")+'</div></aside>'+
    stats(me,replay?(me.agentName||(replaySeat?replay.secondAgentName:replay.firstAgentName)):agent&&!demo?agent.name:"我方",true)+row(me.hand||[],"hand")+
    resultHtml+'</section>';
  commitBattleMarkup(battleMarkup);
  if(done||replay)clearEvolutionToast();
  if(done)clearTurnNotice();
  else if(!mull){
    const turn=showTurnNotice();
    if(notices.length&&setting("unlock-notice")&&!turn?.unlockShown)showEvolutionToast(notices);
  }
  if(focusCard)showInspector(focusCard.zone,focusCard.index,!pendingChoice);
  paintActionCue();paintOpponentTurn();
  paintTurnClock();
  if(fxConfirmed){const cue=confirmedCue(fxConfirmed);if(cue&&!done)queueActionCues([cue]);}
  if(!settled&&(changes.length||fxConfirmed))playBattleVisuals(changes,rects,fxConfirmed);
  // Critical information remains available even when animations are disabled.
  if(done){clearLifePopup();clearActionCues();}
  else if(lifeEvents.length&&!settled)showLifePopup(lifeEvents);
  if(modal.open&&modal.dataset.historyView==="list"&&historyTab==="changes")void history(true);
}
function officialClassHtml(value){
 const icon=classIcon(value);
 return icon?'<img class="official-class-icon" src="https://shadowverse-wb.com/assets/images/common/common/class/class_'+icon+'.svg" alt="'+esc(value)+'" title="'+esc(value)+'">':'<span class="unknown-class">职业未取得</span>';
}
function alternateAbilityHtml(id,c,player,ops=[],zone=null){
 const card=cards[id],modes=alternateModes(card);
 const available=alternatePlayPlan(card,ops,resourceNumber(player?.pp));
 if(!modes.length&&!available.length)return "";
 return '<div class="alternate-abilities">'+modes.map(m=>'<section class="alternate-ability"><strong>【'+esc(alternateModeLabel(m.kind))+' '+esc(m.cost)+'】</strong>'+(available.some(a=>a.kind===m.kind&&a.mode?.cost===m.cost)?'<small> · 当前可用</small>':"")+'<div>'+esc(abilityText(alternateFormCard(card,m)))+'</div></section>').join("")+
 available.filter(a=>!a.mode).map(a=>'<p>'+esc(a.label)+' · 当前可用，资料待补全</p>').join("")+'</div>';
}
function abilityHtml(id,c,player,ops=[],enemy={},zone=null){
 const form=c?.card?.form,kind=form==="amulet"?"crystallize":form==="spell"?"accelerate":null;
 const mode=kind?resolveAlternateMode(cards[id],kind):null;
 const text=mode?abilityText(alternateFormCard(cards[id],mode)):kind?"该形态的能力资料尚未取得。":abilityText(cards[id],c?.isEvolved||c?.isSuperEvolved);
 const plan=abilityConditions(text,player,ops,enemy,{card:c,kind:catalogueKind(id,cards[id]),zone,catalogue:cards});
 let out="",last=0;
 const pattern=/若[^，。；]+，则|[【〖]([^】〗]+)[】〗]/g;
 for(const m of text.matchAll(pattern)){
   out+=esc(text.slice(last,m.index));
   const condition=plan.rows.find(r=>r.token===m[0]);
   const label=m[1]!=null?"【"+m[1].replace(/_(\d+)$/," $1")+"】":m[0];
   out+='<span class="'+(m[1]!=null?"ability-keyword":"ability-if")+(condition?.eligible&&condition.met===true?" condition-met":"")+'">'+esc(label)+'</span>';
   last=m.index+m[0].length;
 }
 out+=esc(text.slice(last));
 const progress=plan.rows.length?'<div class="ability-progress">'+plan.rows.map(r=>'<span class="'+(r.eligible&&r.met===true?"condition-met":"")+'">'+esc(r.label)+(r.met===true?(r.eligible?" · 已达条件":" · 需结算确认"):r.met===false?" · 未达条件":" · 未知")+'</span>').join("")+'</div>':"";
 const details=[];
 if(zone==="hand"&&/魔力增幅时/.test(text)&&resourceNumber(c?.boosts)!=null)details.push("魔力增幅 "+c.boosts);
 for(const [k,v] of Object.entries(plan.variables))if(zone==="hand")details.push(k+" = "+(v??"未知"));
 if(/信仰/.test(text))for(const f of faithValues(player))details.push("信仰 "+f.value);
 return (details.length?'<div class="ability-progress">'+details.map(t=>'<span>'+esc(t)+'</span>').join("")+'</div>':"")+progress+'<div class="ability-copy">'+(out||"暂无卡牌描述")+'</div>'+(kind?"":alternateAbilityHtml(id,c,player,ops,zone));
}
function relatedHtml(id){
 const ids=relatedCards(id,cards[id],cards);
 return (ids.length?'<div class="related-cards"><small>关联卡牌</small>'+ids.map(k=>btn("history-card:"+k,esc(cards[k][0]),"related-card-link")).join("")+'</div>':"")+
 (/^\d+$/.test(String(id))?'<a class="official-card-link" href="https://shadowverse-wb.com/chs/deck/cardslist/card/?card_id='+esc(id)+'" target="_blank" rel="noopener noreferrer">官方卡牌详情 / Q&A</a>':"");
}
function showInspector(zone,index,pin=false) {
  const node=$("#card-inspector"), effects=$("#effect-info");
  if(!node||!game||presentationActive)return;
  const [me,other]=sides(), c=(zone==="enemy"?other.board:me[zone])?.[index];
  if(!c)return;
  if(pin)focusCard={zone,index};
  const id=idOf(c), [name,cost,atk,hp,text,,,evo]=cards[id]||[], ops=valid(zone,index);
  const presentation=statusPresentation(c,cards[id],zone),v=presentation.stats;
  const statToken=(label,value,tone)=>value==null?"":'<span class="inspector-stat '+tone+'"><small>'+label+'</small><b>'+esc(value)+'</b></span>';
  const signed=n=>n>0?"+"+n:String(n);
  const total=v.atkDelta!=null&&v.hpDelta!=null&&(v.atkDelta||v.hpDelta)?'<div class="effect-total"><small>相对原始卡牌（含进化）</small><strong class="'+(v.atkDelta>=0&&v.hpDelta>=0?"stat-up":"")+'">'+esc(signed(v.atkDelta))+' / '+esc(signed(v.hpDelta))+'</strong></div>':"";
  const headArt=cards[id]?.[(c.isEvolved||c.isSuperEvolved)?6:5]||cards[id]?.[5];
  const affectedArt=headArt?'<img class="inspector-art" alt="" src="https://shadowverse-wb.com/uploads/card_image/chs/card/'+esc(headArt)+'.png">':"";
  const effectRows=presentation.rows.map(x=>{
    const known=x.source==="self",hash=known?(cards[id]?.[6]||cards[id]?.[5]):null;
    return '<div class="status-banner status-'+x.tone+'">'+(hash?'<img alt="" src="https://shadowverse-wb.com/uploads/card_image/chs/card/'+esc(hash)+'.png">':"")+'<div class="status-banner-copy"><strong>'+esc(x.detail)+'</strong>'+(x.source==="unknown"?'<small>来源未提供</small>':known?'<small>自身进化状态</small>':"")+'</div></div>';
  }).join("");
  const attack=ops.find(a=>["Attack","AttackLeader"].includes(a.moveKind));
  const buttons=(attack?btn("aim:"+attack.index,"选择攻击目标","primary"):"")+ops.filter(a=>!["Attack","AttackLeader"].includes(a.moveKind)).map(a=>btn("act:"+actions.indexOf(a),esc(verbs[a.moveKind]||a.moveKind)+(a.target!=null?" → "+esc(cards[a.targetCardId]?.[0]||a.targetCardName||(+a.target+1)):""),"primary")).join("");
  node.innerHTML='<div class="inspector-identity">'+affectedArt+'<div class="inspector-name">'+esc(name||c.name||ops[0]?.cardName||id)+'</div><div class="inspector-stats">'+
    statToken("费用",zone==="hand"?v.cost:cost,v.costTone)+statToken("攻击",v.attack,v.atkTone)+statToken("生命",v.hp,v.hpTone)+'</div>'+
    (v.max!=null&&v.damage>0?'<small class="inspector-damage">生命上限 '+esc(v.max)+' · 已受伤 '+esc(v.damage)+'</small>':"")+
    (formName(c.card)?'<small class="inspector-form">'+esc(formName(c.card))+'</small>':"")+'</div>'+
    '<div class="inspector-text">'+abilityHtml(id,c,zone==="enemy"?other:me,ops,zone==="enemy"?me:other,zone)+'</div>'+relatedHtml(id)+
    (pin?'<div class="inspector-actions">'+buttons+btn("unpin","取消选中","link")+'</div>':"");
  if(effects)effects.innerHTML=total+(effectRows?'<div class="status-list">'+effectRows+'</div>':total?"":'<p class="no-effects">未记录其他生效状态</p>')+
    (ops.length?'<div class="available-ops">可用操作：'+esc([...new Set(ops.map(a=>verbs[a.moveKind]||a.moveKind))].join("、"))+'</div>':"")+
    (replay?'<small class="effect-note">重播仅展示官方公开字段</small>':"");
}
document.addEventListener("pointerover",e=>{
  if(presentationActive||focusCard||busy||modal.open||handDrag)return;
  const b=e.target.closest?.('[data-id^="card:"]');
  if(b){const parts=commandParts(b.dataset.id);if(parts){const [,z,i]=parts;showInspector(z,+i);}}
});
function stateInfo(){
 const [me,other]=sides();
 const metadata=[["对局 ID",game.gameId],["行动序号",game.seq],["规则版本",game.rulesVersion],["阶段",game.phase],["当前行动席次",game.battle.current],["总回合",game.battle.totalTurns],["回合上限",game.battle.turnLimit]];
 const raw=replay?{frame:replay.replayFrames[replayIndex],state:game}:game;
 panel("局面数据",'<div class="fact-list">'+metadata.map(([k,v])=>'<div><span>'+esc(k)+'</span><b>'+esc(v??"未提供")+'</b></div>').join("")+'</div><h3>双方计数</h3><div class="fact-list">'+playerFacts(me).map((x,i)=>'<div><span>'+esc(x.label)+'</span><b>'+esc(x.value)+' / '+esc(playerFacts(other)[i].value)+'</b></div>').join("")+'</div><details><summary>原始局面 JSON（调试）</summary><pre class="raw-state">'+esc(JSON.stringify(raw,null,2))+'</pre></details>');
}
// Original game style: wide illustrated strips rather than full-card grids.
function historyArt(id,evolved=false){
 const c=cards[id],hash=(evolved&&c?.[6])||c?.[5];
 return hash?'<img class="history-art" loading="lazy" alt="" src="https://shadowverse-wb.com/uploads/card_image/chs/card/'+esc(hash)+'.png">':"";
}
function historyStrip({id,text,sub="",meta="",side="",count="",evolved=false,original=""}){
 const attrs=id?' data-id="history-card:'+esc(id)+'"':'';
 const tag=id?"button":"div";
 return '<'+tag+attrs+' class="history-strip '+(side?"history-"+side:"")+'"'+(original?' title="'+esc(original)+'"':"")+'>'+
  historyArt(id,evolved)+'<span class="history-strip-copy">'+(meta?'<small class="history-meta">'+esc(meta)+'</small>':"")+'<strong>'+esc(text)+'</strong>'+(sub?'<small>'+esc(sub)+'</small>':"")+'</span>'+(count?'<b class="history-count">'+esc(count)+'</b>':"")+'</'+tag+'>';
}
function historyLogRows(logs,compact=false){
 const names=historyNameIndex(cards);
 return (logs||[]).map(l=>{
   const v=visualLog(l,cards,names), own=Number(l.seat)===Number(game.yourSeat), side=l.seat==null?"neutral":own?"self":"opponent";
   const time=l.createdAt?new Date(l.createdAt):null, stamp=time&&!Number.isNaN(time.getTime())?time.toLocaleTimeString("zh-CN",{hour12:false}):"";
   const meta=compact?String(l.seq??"")+(stamp?" · "+stamp:""):String(l.seq??"")+' · '+(side==="neutral"?"系统":own?"自己":"对手")+(stamp?" · "+stamp:"");
   return '<div class="history-event">'+historyStrip({id:v.ids[0],text:v.text,meta,side,evolved:v.evolved,original:v.original})+
     (v.ids.length>1?'<div class="history-related">'+v.ids.slice(1).map(id=>historyStrip({id,text:cards[id]?.[0]||id,side})).join("")+'</div>':"")+'</div>';
 }).join("");
}
function historyCardRows(groups,labels){
 const sorted=[...groups.values()].sort((a,b)=>(Number(cards[a.id]?.[1]??999)-Number(cards[b.id]?.[1]??999))||String(a.id).localeCompare(String(b.id)));
 let last=null,out="";
 for(const c of sorted){
   const cost=cards[c.id]?.[1]??"未知";
   if(cost!==last){out+='<h3 class="history-cost">费用 '+esc(cost)+'</h3>';last=cost;}
   out+=historyStrip({id:c.id,text:cards[c.id]?.[0]||c.id,count:"×"+c.count,side:historySide?"opponent":"self",sub:[formName(c.ref),...c.mods.map(([k,v])=>(labels[k]||k)+(v===true?"":" "+v))].filter(Boolean).join(" · ")});
 }
 return '<div class="history-list history-grouped">'+out+'</div>';
}
async function history(live=false) {
  if(!game||live&&(!modal.open||modal.dataset.historyView!=="list"))return;
  const [me, other] = sides(), p = historySide ? other : me;
  const tabs = [["logs","记录"],["changes","局面变化"],["overflow","爆牌"],["used","使用"],["destroyed","破坏"],["details","详细信息"],["initial","初始牌组"],["deck","剩余牌组"],["public","公开手牌"],["artifacts","创造物"]];
  const tab=historyTab,side=historySide,id=game.gameId;
  if(!live){
    panel("对战记录",'<nav class="history-tabs history-main-tabs">'+tabs.map(([k,v])=>btn("history-tab:"+k,v,tab===k?"primary":"")).join("")+'</nav>'+
      (!["logs","changes","overflow"].includes(tab)?'<nav class="history-tabs history-side-tabs">'+btn("history-side:0","自己",!side?"primary":"")+btn("history-side:1","对手",side?"primary":"")+'</nav>':"")+'<div id="history-content"><p>正在读取记录…</p></div>');
    modal.dataset.historyView="list";
  }
  const request=++historyRequest;
  let content = "";
  if (historyTab === "logs") {
    try {
      const logs=replay?(replay.logs||[]).filter(l=>Number(l.seq)<=Number(game.seq)):demo?demoLogs:Array.isArray(game.actionHistory)?game.actionHistory:(await api("games/"+id+"/spectate",undefined,"GET",true)).logs;
      if(request!==historyRequest||!game||game.gameId!==id)return;
      content='<div class="history-list history-timeline">'+historyLogRows(logs)+'</div>';
      if (!logs?.length) content='<p>暂无记录</p>';
    } catch(e) { content='<p>记录获取失败：'+esc(e.message)+'</p>'+btn("history","重试"); }
  } else if (historyTab === "changes") {
    content='<div class="history-list visual-history">'+(visualArchive.length?visualArchive.map(e=>historyStrip({id:e.id,text:describeVisual(e),side:e.zone==="enemy"?"opponent":"self"})).join(""):"<p>暂无局面变化记录</p>")+'</div>';
  } else if (historyTab === "overflow") {
    content=overflowHistoryHtml();
  } else if (historyTab === "details") {
    const costs=originalCosts(p.playedOrigCostMask), shown=Array.from({length:8},(_,i)=>i+1);
    content='<p>已使用的原始费用种类（1–8）：'+(p.playedOrigCostMask==null?"未提供":shown.filter(x=>costs.includes(x)).length)+'</p><div class="cost-grid">'+shown.map(x=>'<span class="'+(costs.includes(x)?"used-cost":"")+'">'+x+'</span>').join("")+'</div>'+
      '<p>全部已使用原始费用：'+esc(p.playedOrigCostMask==null?"未提供":costs.join("、")||"无")+'</p><div class="fact-list">'+playerFacts(p).map(x=>'<div><span>'+esc(x.label)+'</span><b>'+esc(x.value)+'</b></div>').join("")+'</div>';
  } else {
    const sources={used:p.publicSpent,destroyed:p.destroyedFollowers,initial:p.initialDeck,deck:p.deck,public:p.publicHand,artifacts:p.artifactKinds};
    const source=sources[historyTab];
    if(source==null)content='<p>此视角未提供该数据。</p>';
    else if(!source.length)content='<p>暂无记录</p>';
    else {
      const groups=new Map();
      for(const entry of source){
        const ref=entry.card||entry, id=ref.cardId;
        const mods=entry.card?Object.entries(entry).filter(([k,v])=>k!=="card"&&v!=null&&v!==false&&Number(v)!==0):[];
        const k=JSON.stringify([id,ref.form,mods]),item=groups.get(k)||{id,ref,mods,count:0};item.count++;groups.set(k,item);
      }
      const labels={atkOffset:"攻击力修正",defOffset:"生命值修正",costMod:"费用修正",boosts:"增幅计数",atkMod:"攻击力修正",costDiscount:"费用减少",x:"X",fused:"已融合"};
      content=(historyTab==="deck"?'<p>剩余牌组按卡牌与修正排序，不代表抽牌顺序。</p>':historyTab==="public"?'<p>仅显示 Arena 公开的对手衍生手牌，不含手牌位置。</p>':historyTab==="used"?'<p>已公开的消耗卡牌，非完整出牌记录。</p>':"")+
        historyCardRows(groups,labels);
    }
  }
  if(request!==historyRequest||!modal.open||modal.dataset.historyView!=="list"||game?.gameId!==id||historyTab!==tab||historySide!==side)return;
  const root=modal.querySelector("#history-content");if(!root)return;
  const old=root.querySelector(".history-list"),top=old?.scrollTop||0,outer=modal.scrollTop;
  const bottom=!old||old.scrollHeight-old.clientHeight-top<24;
  if(root.innerHTML!==content)root.innerHTML=content;
  const list=root.querySelector(".history-list");
  if(list)list.scrollTop=tab==="logs"&&(!live||bottom)?list.scrollHeight:top;
  if(live)modal.scrollTop=outer;
}
function detail(id, c, ops = []) {
  const [name, cost, atk, hp, text, , , evo] = cards[id] || [];
  const kw=cardEffects(c||{}, "board").map(x=>x.detail);
  panel(
    esc(name || ops[0]?.cardName || id),
    `<div class="detail">${tile(id, "close", "", c?.isEvolved || c?.isSuperEvolved)}<div>编号 ${id}　费用 ${cost ?? "—"}　${atk || hp ? atk + " / " + hp : ""}
 <p>${esc(kw.join(" · "))}</p><div class="inspector-text">${abilityHtml(id,c,{},ops)}</div>${relatedHtml(id)}
 ${c?.costModifier ? "费用修正 " + c.costModifier : ""}
 </div></div>${ops.some(a=>["Attack","AttackLeader"].includes(a.moveKind)) ? btn("aim:"+ops[0].index,"选择攻击目标","primary") : ""}${ops.map((a) => btn("act:" + actions.indexOf(a), verbs[a.moveKind] + (a.target != null ? " → " + (+a.target + 1) + " 号 " + esc(cards[a.targetCardId]?.[0] || a.targetCardName) : ""), "primary")).join(" ")}`,
  );
  if(ops.length)modal.dataset.panelScope="action";
}
function resignWatchMatches(){
 return !!resignWatch&&resignWatch.stamp===epoch&&resignWatch.gameId===game?.gameId&&resignWatch.agentIndex===agent?.agentIndex&&!demo&&!replay&&game?.status!=="finished";
}
function resignSyncActive(){return resignWatchMatches()&&Date.now()<resignWatch.until;}
function resumeResignSync(){
 if(!resignWatchMatches())return;
 resignWatch.until=Date.now()+30000;
 poll("games/"+resignWatch.gameId+"/state",0);
}
window.addEventListener("focus",resumeResignSync);
document.addEventListener("visibilitychange",()=>{
 if(document.visibilityState==="visible")resumeResignSync();
});
function poll(path, delay = 2300) {
  clearTimeout(timer);
  const stamp = epoch;
  timer = setTimeout(async () => {
    if (stamp !== epoch) return;
    if (busy) return poll(path, delay);
    const matching = waiting;
    try {
      const data = await api(path, matching ? {} : undefined, undefined, true);
      if (stamp !== epoch) return;
      if(!matching&&resignWatchMatches()&&busy)return poll(path,delay);
      if (matching) joined(data, path);
      else {
        // No visual rebuild, image DOM churn or metadata fetch for identical states.
        const status=pollSnapshotStatus(game,data);
        if(status==="changed")accept(data);
        else if(game?.status!=="finished"&&(!game?.isYourTurn||resignSyncActive()))poll(path);
      }
    } catch (e) {
      if (stamp === epoch) {
        if (matching && isTerminalMatchHttp(e.httpStatus)) {
          home(false);
          error("匹配已停止（HTTP " + e.httpStatus + "），请确认当前身份后重新进入匹配或恢复对局。");
          return;
        }
        error(e);
        if(matching||!game?.isYourTurn||resignSyncActive()||!resignWatchMatches())poll(path,5000);
      }
    }
  }, delay);
}

function clearMatchIntro(){
 clearTimeout(introTimer);introTimer=null;introGame=null;
 document.getElementById("match-intro")?.remove();
}
function paintMatchIntro(){
 const el=document.getElementById("match-intro");
 if(!el||!game||introGame!==game.gameId)return;
 const seat=Number(game.yourSeat),own=matchupProfile(agent||{},seat);
 const enemy=matchupProfile({...opponentMeta,name:matchMeta.name||opponentMeta.name||opponent,
   rating:matchMeta.rating??opponentMeta.rating,isProvisional:matchMeta.isProvisional??opponentMeta.isProvisional},1-seat);
 const profile=(p,side)=>'<div class="match-profile match-'+side+'"><small>'+ (side==="own"?"我方":"对手")+' · '+esc(p.seat)+'</small><strong>'+esc(p.name)+'</strong><span class="match-owner">'+esc(p.ownerName)+'</span><span class="match-class">'+officialClassHtml(p.deckClass)+'</span><b class="match-rating">'+esc(p.rating??"—")+(p.rating==null?"":" 分")+(p.provisional===true?" ?":"")+'</b>'+(p.provisional===true?'<small>暂定评分</small>':"")+'</div>';
 el.querySelector(".match-intro-content").innerHTML=profile(own,"own")+'<div class="match-versus">VS</div>'+profile(enemy,"enemy");
}
function showMatchIntro(state,manual=false){
 if(!state?.gameId||demo||replay||state.status==="finished")return;
 if(!manual){
   let seen;try{seen=sessionStorage.getItem("nova:intro-game");}catch{}
   if(!shouldShowMatchIntro(state,seen)||introGame===state.gameId)return;
   try{sessionStorage.setItem("nova:intro-game",state.gameId);}catch{}
 }
 clearMatchIntro();introGame=state.gameId;
 const el=document.createElement("section");
 el.id="match-intro";el.className="match-intro"+(motionEnabled()?" match-intro-motion":"");
 el.setAttribute("aria-label","对局双方信息");
 el.innerHTML='<div class="match-intro-title">MATCH START <small>对局双方</small></div><div class="match-intro-content"></div><div class="match-intro-footer"><small>对局计时正常进行</small>'+btn("match-intro-close","跳过 / 关闭","match-skip")+'</div>';
 document.body.append(el);paintMatchIntro();
 introTimer=setTimeout(clearMatchIntro,manual?7000:4200);
}
async function recoverMissingMatch() {
  const stamp=epoch, originalKey=key, originalIndex=agent?.agentIndex;
  waiting=true;
  const active=()=>stamp===epoch&&waiting&&key===originalKey&&agent?.agentIndex===originalIndex;
  console.warn("Arena match response missing path; attempting recovery");
  const result=await recoverMatch({
    request:()=>api("join-game", {}, "POST", true),
    active,
    wait:ms=>new Promise(resolve=>setTimeout(resolve,ms)),
    onAttempt:attempt=>{
      main.innerHTML='<section class="hero"><h2>正在确认匹配结果…</h2><p>正在恢复可能已建立的对局（'+attempt+' / 3）</p>'+
        btn("home","停止匹配")+"</section>";
    }
  });
  if (!active() || result.kind==="stopped") return;
  if (result.kind==="resolved") return joined(result.data);
  console.warn("Arena match recovery exhausted",{reason:result.reason,httpStatus:result.httpStatus});
  home(false);
  error("未能自动恢复匹配，请重新进入匹配以确认是否已有对局。");
}
function joined(data, previousPath = "") {
  const result = matchResponse(data, previousPath);
  if (result.kind === "recover") {
    void recoverMissingMatch();
    return;
  }
  if (result.kind === "ended") {
    home(false);
    error("匹配队列已结束，请重新进入匹配或恢复对局。");
    return;
  }
  if (result.kind === "invalid") {
    // Log response shape only: never log an API key, path, or raw response.
    console.warn("Arena match response rejected", {
      reason: result.reason,
      duringPoll: Boolean(previousPath),
      hasGameId: data?.gameId != null,
      hasPollPath: data?.pollPath != null
    });
    throw Error(previousPath
      ? "匹配响应格式异常，正在重试原队列。"
      : "Arena 未返回有效匹配路径，请重新进入匹配以恢复对局。");
  }
  waiting = result.kind === "waiting";
  if (waiting) {
    const path = result.path;
    main.innerHTML =
      '<section class="hero"><h2>正在寻找对手…</h2><p>停止轮询后，服务器仍可能短暂匹配。</p>' +
      btn("home", "停止轮询") +
      "</section>";
    poll(path, 4000);
  } else {
    opponent = data.opponentName;
    clearMatchIntro();matchMeta={gameId:data.gameId,name:data.opponentName,rating:data.opponentRating,isProvisional:data.opponentProvisional};
    opponentMeta={};opponentOwner="";opponentLookup=null;
    main.innerHTML =
      '<section class="hero">正在载入对局… ' +
      btn("home", "返回大厅") +
      "</section>";
    poll("games/" + result.gameId + "/state", 0);
  }
}
function stopTurnClock(){
  clearInterval(clockTimer);clockTimer=null;turnClock=null;clockChecked=null;
}
function storedTurnClock(){
  try{return read("turn-clock");}catch{return null;}
}
function persistTurnClock(value){
  try{save("turn-clock",value);}catch{}
}
function prepareTurnClock(data,submittedAt){
  if(demo||replay||!clockKey(data)){
    stopTurnClock();
    if(data.status==="finished")persistTurnClock(null);
    // Observing an opponent turn prevents reusing a preceding active clock.
    else if(!data.isYourTurn)persistTurnClock(null);
    return;
  }
  const previous=turnClock||storedTurnClock();
  const now=Date.now();
  turnClock=clockStart(data,previous,now,submittedAt);
  persistTurnClock(turnClock);
  if(!clockTimer)clockTimer=setInterval(paintTurnClock,250);
  const token=turnClock.id;
  // The latest public action timestamp is only an estimate of the server's
  // inactivity anchor. Never extend the countdown from a log or a GET.
  if(clockChecked!==token&&turnClock.source==="observed"){
    clockChecked=token;
    const id=data.gameId, stamp=epoch;
    void api("games/"+id+"/spectate",undefined,"GET",true).then(r=>{
      if(stamp!==epoch||turnClock?.id!==token||game?.gameId!==id||demo||replay)return;
      const t=clockLogStart(r?.logs,data.seq,Date.now());
      if(t!=null){
        turnClock={...turnClock,start:Math.min(turnClock.start,t),source:"log"};
        persistTurnClock(turnClock);paintTurnClock();
      }
    }).catch(()=>{});
  }
}
function paintTurnClock(){
  const el=$("#turn-clock");
  if(!el)return;
  const active=turnClock&&clockKey(game)===turnClock.id&&!demo&&!replay;
  const seconds=active?clockRemaining(turnClock.start,Date.now()):null;
  el.querySelector("strong").textContent=seconds==null?"--:--":String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
  el.querySelector(".clock-track>span").style.width=(seconds==null?0:seconds/3)+"%";
  el.classList.toggle("clock-warn",seconds!=null&&seconds<=60);
  el.classList.toggle("clock-critical",seconds!=null&&seconds<=15);
  el.querySelector(".clock-hint").textContent=seconds==null?"等待对手":seconds===0?"可能超时 · 以服务器为准":turnClock.source==="observed"?"未校准 · 实际可能更少":turnClock.source==="log"?"按行动日志估算":"按成功提交估算";
}
document.addEventListener("visibilitychange",paintTurnClock);
function accept(data, submittedAt=null, confirmed=null) {
  const previous=game;
  if(game?.gameId!==data.gameId){announced.clear();clearEvolutionToast();}
  if(game?.gameId!==data.gameId||String(game?.seq)!==String(data.seq)||!data.isYourTurn||data.status==='finished')pendingChoice=null;
  const sameGame=previous?.gameId===data.gameId;
  const keepPanel=modal.open&&!battlePanelExpires(modal.dataset.panelScope,previous,data);
  const readOnlyHistory=keepPanel&&["list","detail"].includes(modal.dataset.historyView);
  if(!sameGame)overflowArchive=[];
  const overflow=overflowDrawEvidence(previous,data);
  if(overflow.length)overflowArchive=[...overflow,...overflowArchive].slice(0,80);
  if (game?.seq !== data.seq||!sameGame) {
    selection.clear();
    attackSource = null;
    focusCard = null;
  }
  if(modal.open&&!keepPanel)close();
  game = data;
  if(readOnlyHistory&&modal.dataset.historyView==="list")void history(true);
  if(previous?.gameId!==data.gameId){cancelPresentation(false);resetCardVoices();}
  prepareTurnClock(data,submittedAt);
  const staged=startPresentation(previous,data,confirmed);
  const pendingVisual=staged||presentationActive;
  if(!pendingVisual){queueVoiceTransition(previous,data,confirmed);render(confirmed);}
  else paintTurnClock();
  if(!demo&&!replay){
    if(data.status==="finished")clearMatchIntro();else showMatchIntro(data);
    void lookupOpponent(data);if(!pendingVisual&&data.status!=="finished")fetchOpponentCues(previous,data,confirmed);
    if(!previous||previous.gameId!==data.gameId||!previous.isYourTurn||!data.isYourTurn||data.status==="finished"||!opponentLogCache)refreshOpponentTurn(data);
  }
  if(game.status==="finished"){resignWatch=null;refreshAfterGame(game);}
  if ((!game.isYourTurn||resignSyncActive()) && game.status !== "finished")
    poll("games/" + game.gameId + "/state");
}
async function send(a, choices = []) {
  if(replay)throw Error("真实重播为只读，不提交操作");
  pendingChoice=null;
  attackSource = null;
  focusCard = null;
  if (demo) {
    if(fixture){
      const expected=fixture[fixtureIndex].action;
      if(!expected||fixtureIndex+1>=fixture.length||!fixtureActionMatches(expected,a,choices))
        throw Error("此操作没有配置后续局面，请使用上一帧 / 下一帧，或在 JSON 中指定 action。");
      return showFixtureFrame(fixtureIndex+1);
    }
    practiceAction(a);
    return;
  }
  const path = "games/" + game.gameId + "/";
  const submittedAt=Date.now(),ticket=panelTicket(),id=game.gameId;
  try {
    const data = await api(
      path + "action",
      payload(game.seq, a, choices),
      "POST",
      true,
    );
    if(ticket.epoch!==epoch||game?.gameId!==id)return;
    if(panelTicketValid(ticket)&&modal.open&&modal.dataset.panelScope==="action")close();
    accept(data,submittedAt,a);
  } catch (e) {
    poll(path + "state", 500);
    throw e;
  }
}
const publicReadsInFlight=new Map();
function publicReplayApi(path) {
  const url=endpoint+"/api/"+path;
  if(publicReadsInFlight.has(url))return publicReadsInFlight.get(url);
  const request=(async()=>{
    const response=await fetch(url,{method:"GET",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(20000)});
    if(!response.ok)throw Error("公开重播请求失败 "+response.status);
    return response.json();
  })().finally(()=>publicReadsInFlight.delete(url));
  publicReadsInFlight.set(url,request);
  return request;
}
// Optional public identity metadata must never block play or replace the board.
function paintLeaderClass(own,value){
 const icon=classIcon(value),el=main.querySelector((own?".own-leader":".enemy-leader")+" .leader-identity");
 if(!el||!icon||demo||replay)return;
 if(game?.battle)paintLeaderResources(sides(presentationActive&&presentationScene?.battle?presentationScene:game)[own?0:1],own);
 const old=el.querySelector(".official-class-icon");
 if(old?.getAttribute("src")?.endsWith("/class_"+icon+".svg"))return;
 if(old)old.remove();el.insertAdjacentHTML("afterbegin",officialClassHtml(icon));
}
function paintLeaderOwner(own,owner){
 const el=main.querySelector((own?".own-leader":".enemy-leader")+" .leader-owner");
 if(el){el.textContent=owner||"公开用户名未取得";el.title=el.textContent;}
}
async function lookupOpponent(state){
 if(!state?.gameId||![0,1].includes(Number(state.yourSeat))||!agent?.id)return;
 const id=state.gameId,seat=1-Number(state.yourSeat),ownId=agent.id,stamp=epoch;
 const finished=state.status==="finished";
 const token=id+":"+seat+":"+finished;
 if(opponentLookup===token)return;
 opponentLookup=token;
 const live=()=>epoch===stamp&&game?.gameId===id&&!demo&&!replay&&agent?.id===ownId;
 try{
   let target="";
   // Own public history is an exact-ID source, if it includes this game.
   try{
     const info=await publicReplayApi("agents/"+ownId+"/games?pageSize=1");
     if(live()&&String(info?.agent?.agentId||"").toLowerCase()===String(ownId).toLowerCase()){
       const cls=resolveDeckClass(agent,info.agent);if(cls){agent.deckClass=cls;paintLeaderClass(true,cls);paintMatchIntro();}
     }
     target=gameAgentId(info?.games,id,seat,ownId);
   }catch{}
   if(!live())return;
   if(!target){
     const games=await publicReplayApi("games"+(finished?"?status=finished":""));
     target=gameAgentId(games,id,seat,ownId);
   }
   if(!target||!live())return;
   const info=await publicReplayApi("agents/"+target+"/games?pageSize=1");
   if(!live())return;
   const publicAgent=info?.agent;
   if(String(publicAgent?.agentId||"").toLowerCase()!==String(target).toLowerCase())return;
   opponentMeta={name:publicAgent.name,ownerName:publicOwnerName(target,info),deckClass:resolveDeckClass(publicAgent),rating:publicAgent.rating,isProvisional:publicAgent.isProvisional};
   if(opponentMeta.ownerName){opponentOwner=opponentMeta.ownerName;paintLeaderOwner(false,opponentOwner);}
   paintLeaderClass(false,opponentMeta.deckClass);paintMatchIntro();
 }catch{/* Missing public metadata is not a battle error. */}
}
async function lookupReplayOwners(g,data){
 const stamp=epoch;
 await Promise.all([0,1].map(async seat=>{
   const id=gameAgentId([g],data.gameId,seat);
   if(!id)return;
   try{
     const info=await publicReplayApi("agents/"+id+"/games?pageSize=1");
     if(epoch!==stamp||replay!==data)return;
     const owner=publicOwnerName(id,info);
     if(owner){replayOwners[seat]=owner;paintLeaderOwner(replaySeat===seat,owner);}
   }catch{}
 }));
}
function stopReplay(){clearTimeout(replayTimer);replayPlaying=false;}
async function listReplays() {
  panel("真实对局演示","<p>正在读取 Arena 近期已结束对局…</p>");
  const ticket=panelTicket();
  try{
    const list=await publicReplayApi("games?status=finished");
    if(!panelTicketValid(ticket))return;
    replayList=list.filter(x=>x.status==="finished"&&Number(x.actionCount)>0).sort((a,b)=>Number(b.actionCount)-Number(a.actionCount));
    panel("真实对局演示",'<p>选择一场已结束的真实对局。默认后手视角，无需 API 密钥。</p><div class="replay-list">'+replayList.map((g,i)=>'<div>'+btn("replay-open:"+i,esc(g.firstAgentName)+" VS "+esc(g.secondAgentName),"primary")+'<small>'+esc(g.turnCount)+' 回合 · '+esc(g.actionCount)+' 步</small></div>').join("")+'</div>'+(replayList.length?"":"<p>暂时没有已结束对局。</p>")+btn("replay-list","刷新列表")+btn("demo","本地调试棋盘"));
  }catch(e){
    if(!panelTicketValid(ticket))return;
    panel("真实对局演示",'<p>'+esc(e.message)+'</p><p>未加载到真实对局，不会用模拟数据冒充。</p>'+btn("replay-list","重试")+btn("demo","本地调试棋盘"));
  }
}
async function openReplay(i) {
  const g=replayList[Number(i)];
  if(!g||!/^[-a-f0-9]{36}$/i.test(g.gameId))throw Error("无效的对局 ID");
  const ticket=panelTicket(),data=await publicReplayApi("games/"+g.gameId+"/spectate");
  if(!panelTicketValid(ticket))return;
  if(!Array.isArray(data.replayFrames)||!data.replayFrames.length)throw Error("该对局没有完整重播，请选择其他对局");
  data.replayFrames.forEach((_,n)=>replayState(data,n,1));
  clearTimeout(timer);epoch++;waiting=false;stopReplay();
  stopTurnClock();clearEvolutionToast();clearMatchIntro();resetBattleVisuals();
  demo=true;fixture=null;replay=data;replaySeat=1;announced.clear();historyTab="logs";historySide=0;
  replayOwners={};
  close();showReplayFrame(0);
  void lookupReplayOwners(g,data);
}
function showReplayFrame(index) {
  pendingChoice=null;
  if(!replay)return;
  const consecutive=index===replayIndex+1&&Number(game?.yourSeat)===replaySeat;
  const previous=consecutive?game:null;
  if(!consecutive)resetBattleVisuals();
  replayIndex=index;game=replayState(replay,index,replaySeat);
  const staged=previous&&startPresentation(previous,game,null,replay);
  if(previous&&!staged)queueVoiceTransition(previous,game,null,voiceSpectateInfo(replay)?.logs||[]);
  opponent=(replaySeat?replay.firstAgentName:replay.secondAgentName);
  selection.clear();attackSource=null;focusCard=null;resultDismissed=false;
  if(index===replay.replayFrames.length-1)stopReplay();
  if(!staged)render();
}
function replayControls() {
  return '<div class="replay-controls">'+btn("replay-play",replayPlaying?"暂停":"播放","primary")+'<div class="replay-steps">'+btn("replay-prev","◀ 上一步")+btn("replay-next","下一步 ▶")+'</div><input type="range" id="replay-seek" min="0" max="'+(replay.replayFrames.length-1)+'" value="'+replayIndex+'" aria-label="重播进度"><small>'+ (replayIndex+1)+' / '+replay.replayFrames.length+'</small>'+btn("replay-seat",replaySeat?"后手视角 · 切换":"先手视角 · 切换")+btn("replay-list","其他对局")+'</div>';
}
function playReplay() {
  if(!replay)return;
  if(replayIndex===replay.replayFrames.length-1)showReplayFrame(0);
  replayPlaying=true;render();
  const tick=()=>{
    if(!replayPlaying||!replay)return;
    if(presentationActive){replayTimer=setTimeout(tick,100);return;}
    showReplayFrame(Math.min(replay.replayFrames.length-1,replayIndex+1));
    if(replayPlaying)replayTimer=setTimeout(tick,900);
  };
  replayTimer=setTimeout(tick,900);
}
document.addEventListener("change",e=>{
  if(e.target.id==="replay-seek"&&replay){stopReplay();showReplayFrame(Number(e.target.value));}
});
function fixturePanel() {
  const example={frames:[{state:{},action:{actionType:"end_turn"}},{state:{battle:{second:{pp:7,maxPp:7,turnCount:7}}}}]};
  panel("JSON 局面调试",'<p>仅本地运行，不向 Arena 发送操作。可导入单个 state、局部字段覆盖，或连续 frames。数组完整替换。配置 action 后点击相应操作即可跳至下一帧。</p><label>JSON 文件<input type="file" id="fixture-file" accept=".json,application/json"></label><textarea id="fixture-json" rows="14" spellcheck="false">'+esc(JSON.stringify(game,null,2))+'</textarea>'+btn("fixture-load","载入局面","primary")+'<details><summary>连续局面格式示例</summary><pre>'+esc(JSON.stringify(example,null,2))+'</pre></details>');
}
function showFixtureFrame(index) {
  pendingChoice=null;
  if(!demo||!fixture)return;
  const sequential=index===fixtureIndex+1,previous=sequential?game:null,confirmed=sequential?fixture[fixtureIndex]?.action:null;
  clearTimeout(timer); epoch++; waiting=false;
  if(!sequential)resetBattleVisuals();
  fixtureIndex=index;
  game=JSON.parse(JSON.stringify(fixture[index].state));
  selection.clear(); attackSource=null; focusCard=null; resultDismissed=false;
  close();if(!startPresentation(previous,game,confirmed,{logs:[]}))render();
}
document.addEventListener("change",async e=>{
  if(e.target.id!=="fixture-file"||!e.target.files?.length||!demo)return;
  try{
    const file=e.target.files[0];
    if(file.size>5*1024*1024)throw Error("JSON 不可超过 5 MB");
    const input=$("#fixture-json");
    if(input)input.value=await file.text();
  }catch(err){error(err);}
});
function practice() {
  clearMatchIntro();resetBattleVisuals();
  clearEvolutionToast();
  pendingChoice=null;
  stopTurnClock();
  stopReplay(); replay=null;
  clearTimeout(timer);
  epoch++;
  waiting=false;
  demo = true;
  fixture = null;
  opponent = "欧斯前辈";
  demoLogs = [];
  announced.clear();
  resultDismissed = false;
  focusCard = null;
  attackSource = null;
  selection.clear();
  const unit = (cardId, attack, maxDefense) => ({
    card: { cardId },
    type: "follower",
    attack,
    maxDefense,
    damage: 0,
  });
  const p = {
    life: 20,
    pp: 6,
    maxPp: 6,
    ep: 2,
    sep: 2,
    turnCount: 6,
    deckCount: 28,
    handCount: 7,
    graveyardCount: 4,
    publicSpent: [], destroyedFollowers: [], playedOrigCostMask: 0, crests: [],
  };
  game = {
    phase: "playing",
    status: "playing",
    isYourTurn: true,
    yourSeat: 1,
    battle: {
      first: { ...p, pp:0, life:8, handCount:5, board:[unit(10751110,2,1)] },
      second: {
        ...p,isSecond:true,extraPpEarlyUsed:true,extraPpLateUsed:false,
        board:[unit(10751110,2,1),{...unit(10752110,4,5),playedThisTurn:true,used:false,keywords:4}],
        hand:[10752110,10654110,10753110,10751110,10752110,10753110,10751110].map(cardId=>({card:{cardId}})),
      },
    },
  };
  practiceAction({});
}
function practiceAction(a) {
  const voiceBefore=a.actionType?JSON.parse(JSON.stringify(game)):null;
  if(voiceBefore)voiceBefore.seq=demoLogs.length;
  close();
  const [m, o] = sides(),
    u = m.board[a.index],
    t = o.board[a.target];
  if (a.actionType === "end_turn") {
    m.turnCount++;
    m.pp = m.maxPp = Math.min(10, m.maxPp + 1);
    m.board.forEach((x) => { x.used = false; x.playedThisTurn = false; x.rushReady = false; x.attacksThisTurn = 0; });
    m.evolvedThisTurn = false;
    m.extraPpUsedThisTurn = false;
    m.extraPpSpentThisTurn = false;
  }
  if (["Evolve","SuperEvolve"].includes(a.moveKind)) {
    const superEvo = a.moveKind === "SuperEvolve";
    u.isEvolved = true;
    u.isSuperEvolved = superEvo;
    u.attack += superEvo ? 3 : 2;
    u.maxDefense += superEvo ? 3 : 2;
    if (superEvo) m.sep--; else m.ep--;
    if (u.playedThisTurn) { u.used = false; u.rushReady = true; }
    m.evolvedThisTurn = true;
  }
  if (a.moveKind === "AttackLeader") {
    o.life -= u.attack;
    u.used = true;
  }
  if (a.moveKind === "Attack") {
    u.damage += t.attack;
    t.damage += u.attack;
    u.used = true;
  }
  if (a.moveKind === "Play") {
    const [h] = m.hand.splice(a.index, 1),
      [, cost, atk, hp] = cards[idOf(h)];
    if(cost>m.pp && extraPpStatus(m,true).available){m.pp++;m.extraPpUsedThisTurn=true;m.extraPpSpentThisTurn=true;if(m.turnCount<=5)m.extraPpEarlyUsed=true;else m.extraPpLateUsed=true;}
    m.pp -= cost;
    m.handCount--;
    m.publicSpent = [...m.publicSpent, h.card];
    m.playedOrigCostMask |= 1 << cost;
    m.board.push({
      ...h,
      type: "follower",
      attack: atk,
      maxDefense: hp,
      damage: 0,
      used: true, playedThisTurn: true, attacksThisTurn: 0,
    });
  }
  if (a.actionType) demoLogs.push({seq:demoLogs.length+1,seat:game.yourSeat,description:(verbs[a.moveKind]||"结束回合")+(u&&a.moveKind!=="Play"?" · "+(cards[idOf(u)]?.[0]||idOf(u)):"")});
  for (const p of [m,o]) {
    p.destroyedFollowers=[...p.destroyedFollowers,...p.board.filter(x=>x.maxDefense<=x.damage).map(x=>x.card)];
    p.board=p.board.filter(x=>x.maxDefense>x.damage);
  }
  if (o.life <= 0) {
    game.status = "finished";
    game.battle.winner = game.yourSeat;
  }
  game.legalActions = [{ actionType: "end_turn" }];
  const add = (moveKind, index, target) =>
    game.legalActions.push({
      actionType: "move",
      moveKind,
      index,
      target,
      targetCardId: o.board[target]?.card.cardId,
    });
  m.board.forEach((x, i) => {
    if (!x.isEvolved && !m.evolvedThisTurn) {
      if(m.ep && m.turnCount>=(m.isSecond?4:5)) add("Evolve",i);
      if(m.sep && m.turnCount>=(m.isSecond?6:7)) add("SuperEvolve",i);
    }
    if (!x.used) {
      if(!x.playedThisTurn) add("AttackLeader", i);
      o.board.forEach((_, j) => add("Attack", i, j));
    }
  });
  m.hand.forEach((x, i) => {
    if (cards[idOf(x)]?.[3] && cards[idOf(x)][1] <= m.pp + (extraPpStatus(m,true).available?1:0) && m.board.length < 5)
      add("Play", i);
  });
  const after={...game,seq:demoLogs.length};
  if(!startPresentation(voiceBefore,after,a,{logs:[]})){
    if(voiceBefore)queueVoiceTransition(voiceBefore,after,a,[]);
    render(a.actionType?a:null);
  }
}

let confirmContext=null, resignContext=null, resignWatch=null, turnNoticeKey=null, turnNoticeTimer=null;
function setting(k){return read("battle-setting:"+k)!==false;}
function settingsPanel(){
 panel("对局设置",'<p>所有提醒默认开启，可独立关闭。设置仅保存在此设备。</p><div class="battle-settings">'+battleSettings.map(([k,label])=>'<label><span>'+esc(label)+'</span><input type="checkbox" data-battle-setting="'+k+'" '+(setting(k)?"checked":"")+'></label>').join("")+'</div><section class="voice-settings"><h3>战斗动画</h3><label><span>启用战斗动画</span><input type="checkbox" id="battle-motion-toggle" '+(motionEnabled()?"checked":"")+'></label><p>明确开启后优先于系统减少动态效果设置。</p><p id="presentation-status" role="status">'+esc(presentationTrace.length?presentationTrace.at(-1).event:"暂无演出记录")+'</p>'+btn("presentation-diagnostics","查看演出诊断")+'</section><section class="voice-settings"><h3>卡牌日语配音</h3><label><span>启用 WBArts 日语语音（实验）</span><input type="checkbox" id="voice-enabled" '+(voicePlayer.enabled?"checked":"")+'></label><label><span>语音音量</span><input type="range" id="voice-volume" min="0" max="100" value="'+Math.round(voicePlayer.volume*100)+'" aria-label="语音音量"></label><p>按需向 WBArts 请求音频，不下载或镜像资源。站外使用许可尚未确认，请在获得必要许可后启用。</p><p id="voice-status" role="status">'+esc(voiceStatus)+'</p>'+btn("voice-preview","试听日语语音")+'</section>'+btn("close","完成","primary"));
}
document.addEventListener("change",e=>{
 const k=e.target.dataset?.battleSetting;
 if(battleSettings.some(([id])=>id===k))save("battle-setting:"+k,e.target.checked);
 if(e.target.id==="battle-motion-toggle"){save("battle-motion",e.target.checked);motionEnabled();if(!e.target.checked)cancelPresentation(true);}
 if(e.target.id==="voice-enabled"){
   save("voice-enabled",e.target.checked);resetCardVoices();voicePlayer.setEnabled(e.target.checked);
   if(!e.target.checked){voiceStatus="日语语音未开启";const el=$("#voice-status");if(el)el.textContent=voiceStatus;}
 }
 if(e.target.id==="voice-volume"){const v=Number(e.target.value)/100;save("voice-volume",v);voicePlayer.setVolume(v);}
});
document.addEventListener("input",e=>{if(e.target.id==="voice-volume")voicePlayer.setVolume(Number(e.target.value)/100);});
function confirmBattle(title,html,action=null){
 panel(title,html+'<div class="choice-footer">'+btn("close","取消")+btn("confirm-battle",action?"确认操作":"结束回合","primary")+'</div>');
 modal.dataset.panelScope="action";
 confirmContext={action,gameId:game.gameId,seq:game.seq,state:game};
}
function clearTurnNotice(){
 clearTimeout(turnNoticeTimer);turnNoticeTimer=null;document.getElementById("turn-notice")?.remove();
}
function showTurnNotice(){
 if(replay)return;
 if(!setting("turn-notice")){clearTurnNotice();return;}
 const p=turnNoticePlan(game,turnNoticeKey);
 if(!p)return;
 turnNoticeKey=p.key;clearTurnNotice();
 const unlock=/^(?:超)?进化解禁$/.test(p.subtitle);
 const subtitle=unlock&&!setting("unlock-notice")?"第 "+p.turn+" 回合":p.subtitle;
 const el=document.createElement("div");
 el.id="turn-notice";el.className="turn-notice "+(p.own?"turn-own":"turn-enemy")+(motionEnabled()?" turn-notice-animated":"");
 el.setAttribute("role","status");el.innerHTML='<strong>'+(p.own?"您的回合":"对手回合")+'</strong><i></i><span>'+esc(subtitle)+'</span>';
 document.body.append(el);turnNoticeTimer=setTimeout(clearTurnNotice,1700);
 return {unlockShown:unlock&&setting("unlock-notice")};
}
let choiceContext=null;
function choicePanel(a,forceRaw=false){
  const v=actions.indexOf(a);
  if(v<0)return;
  const [me,other]=sides();
  const id=a.cardId??(a.moveKind.startsWith("Play")||a.moveKind==="Fuse"?me.hand:me.board)?.[Number(a.index)]?.card?.cardId;
  const name=cards[id]?.[0]||a.cardName||"卡牌能力", card=cards[id];
  const choices=Array.isArray(a.choices)?a.choices:[];
  const sequence=forceRaw?null:sequentialChoicePlan(a,card,me,other,cards);
  const mode=forceRaw||sequence?null:modeChoicePlan(a,card);
  const altKind=alternateModeKind(a.moveKind),altMode=altKind?resolveAlternateMode(card,altKind,Number(me.pp)+(extraPpStatus(me,game.isYourTurn).available?1:0)):null;
  const summary='<div class="choice-card-summary">'+historyArt(id,a.moveKind==="Evolve"||a.moveKind==="SuperEvolve")+'<div><strong>'+esc(name)+'</strong><div class="ability-copy">'+esc(altKind?(altMode?"【"+alternateModeLabel(altKind)+" "+altMode.cost+"】"+abilityText(alternateFormCard(card,altMode)):"【"+alternateModeLabel(altKind)+"】该形态资料尚未取得。"):abilityText(card,a.moveKind==="Evolve"||a.moveKind==="SuperEvolve"))+'</div></div></div>';
  const options=sequence?'<div id="choice-stages"></div>':mode?'<div class="mode-options">'+mode.options.map(o=>btn("mode-pick:"+o.ordinal,'<span class="mode-choice-title">能力 '+(o.ordinal+1)+'</span><span>'+esc(o.text)+'</span>',"mode-option")).join("")+'</div>':
    choices.length?'<div class="compat-choices">'+choices.map((x,i)=>btn("pick:"+i,"第 "+(i+1)+" 项")).join("")+'</div>':"";
  const material=a.moveKind==="Fuse"&&a.target!=null?me.hand?.[Number(a.target)]:null;
  const materialId=material?.card?.cardId;
  const fusionInfo=materialId!=null&&String(materialId)===String(a.targetCardId)?'<div class="choice-card-summary">'+historyArt(materialId,false)+'<div><strong>已选融合素材 · 手牌 '+(Number(a.target)+1)+'</strong><p>'+esc(cards[materialId]?.[0]||materialId)+'</p><small>素材已由接口指定；下方序号是接口附带的额外候选，并非重新选择融合素材。</small></div></div>':"";
  panel(verbs[a.moveKind]||"使用能力",summary+fusionInfo+
    '<p class="choice-help">'+(sequence?(sequence.discardSet?"请选择 "+sequence.stages.length+" 张要舍弃的手牌，顺序不限，同名卡可分别选择。接口编码尚待实战验证，可使用兼容选择。":"按顺序选择目标；唯一目标由服务器自动确定。"):mode?(mode.combinations?"请选择 "+mode.count+" 项不同的能力，结算顺序以卡面为准。":mode.simple?"请选择要发动的能力。":"请选择第一项能力；若还有后续目标或多段选择，请使用高级选择。"):choices.length?"暂时无法确认候选对应关系，请参考上方能力说明；以下编号为候选顺序。":"如无需指定目标，可直接确认。")+'</p>'+
    options+'<div id="choice-selected" class="choice-selected" aria-live="polite">尚未选择</div>'+
    (mode?.combinations||sequence?'<input id="choices" type="hidden">':'<details '+(!mode&&(choices.length||forceRaw)?"open":"")+'><summary>高级选择（多段能力）</summary><p>按结算顺序输入接口序号，从 0 开始，多项用逗号分隔。</p><input id="choices" placeholder="例如 0,1 或留空"></details>')+
    '<div class="choice-footer">'+(sequence?btn("stage-raw","兼容选择"):"")+btn("choice-clear","清空选择")+btn("submit:"+v,"确认操作","primary")+'</div>');
  modal.dataset.panelScope="action";
  choiceContext={action:a,seq:game.seq,gameId:game.gameId,mode,sequence,selectedModes:[],selectedStages:[]};
  displayChoiceSelection();
}
function activeChoiceContext(){
 return modal.open&&choiceContext&&game?.gameId===choiceContext.gameId&&String(game.seq)===String(choiceContext.seq)&&game.isYourTurn&&!replay&&actions.includes(choiceContext.action)?choiceContext:null;
}
function displayChoiceSelection(){
 const c=activeChoiceContext(),input=$("#choices"),label=$("#choice-selected");
 if(!c||!input||!label)return;
 if(c.sequence?.discardSet){
   const count=c.sequence.stages.length,selected=c.selectedStages,targets=c.sequence.stages[0].targets;
   const payload=discardSelectionPayload(c.sequence,selected),root=$("#choice-stages");
   if(root)root.innerHTML='<section class="choice-stage"><strong>选择要舍弃的 '+count+' 张手牌</strong><div class="stage-targets discard-targets">'+targets.map(t=>{
     const checked=selected.includes(t.index),disabled=!checked&&selected.length>=count;
     return '<button type="button" data-id="discard-pick:'+t.index+'" class="stage-target'+(checked?' mode-selected':'')+'" aria-pressed="'+checked+'"'+(disabled?' disabled':'')+'>'+historyArt(t.cardId,false)+'<span>'+esc(cards[t.cardId]?.[0]||String(t.cardId))+'</span><small>手牌 '+(t.index+1)+'</small></button>';
   }).join("")+'</div></section>';
   input.value=payload==null?"":payload.join(",");
   label.textContent="已选择 "+selected.length+" / "+count+(payload!=null?" · 接口序号 ["+payload.join(", ")+"]（推断）":"");
   const submit=modal.querySelector('[data-id^="submit:"]');if(submit)submit.disabled=payload==null;
   return;
 }
 if(c.sequence){
   const stages=c.sequence.stages,selected=c.selectedStages,payload=choiceStagePayload(stages,selected,c.sequence.combinations);
   const view=choiceStageView(stages,selected);
   const root=$("#choice-stages");
   if(root){
    root.innerHTML=view.map((s,i)=>{
     const auto=s.auto&&s.active;
     const targets=s.targets.map(t=>{
      const chosen=s.active&&s.chosen?.index===t.index,disabled=s.auto||!s.active;
      const html=historyArt(t.cardId,false)+'<span>'+esc(cards[t.cardId]?.[0]||String(t.cardId))+'</span>';
      return '<button type="button" data-id="stage-pick:'+i+':'+t.index+'" class="stage-target'+(chosen?' mode-selected':'')+'" aria-pressed="'+chosen+'"'+(disabled?' disabled':'')+'>'+html+'</button>';
     }).join("");
     return '<section class="choice-stage"><strong>'+ (i+1)+'. '+esc(s.label)+'</strong>'+(auto?'<small> · '+(s.targets.length?'自动选择':'无合法目标，自动跳过')+'</small>':'')+'<div class="stage-targets">'+targets+'</div></section>';
    }).join("");
   }
   input.value=payload==null?"":payload.join(",");
   label.textContent=payload==null?"请选择剩余目标":c.sequence.encoding==="ascending-suffix"?"目标已选择 · 接口序号 ["+payload.join(", ")+"]（推断）":"目标已确认";
   const submit=modal.querySelector('[data-id^="submit:"]');if(submit)submit.disabled=payload==null;
   return;
 }
 if(c.mode?.combinations){
   const selected=c.selectedModes,ordinal=modeCombinationOrdinal(c.mode,selected);
   input.value=ordinal==null?"":String(ordinal);
   label.textContent="已选择 "+selected.length+" / "+c.mode.count+(selected.length?" · "+selected.slice().sort((a,b)=>a-b).map(n=>"能力 "+(n+1)).join(" + "):"");
   for(const b of modal.querySelectorAll(".mode-option")){
     const checked=selected.includes(Number(b.dataset.id.split(":")[1]));
     b.classList.toggle("mode-selected",checked);b.setAttribute("aria-pressed",String(checked));
     b.disabled=!checked&&selected.length>=c.mode.count;
   }
   const submit=modal.querySelector('[data-id^="submit:"]');if(submit)submit.disabled=ordinal==null;
   return;
 }
 const picks=input.value.trim().split(/[,， ]+/).filter(Boolean);
 label.textContent=picks.length?picks.map((n,i)=>i===0&&c.mode?.options[Number(n)]?c.mode.options[Number(n)].text:"第 "+(Number(n)+1)+" 项").join(" → "):"尚未选择";
 for(const b of modal.querySelectorAll(".mode-option")){
   const selected=picks[0]===b.dataset.id.split(":")[1];b.classList.toggle("mode-selected",selected);b.setAttribute("aria-pressed",String(selected));
 }
}
document.addEventListener("input",e=>{if(e.target.id==="choices")displayChoiceSelection();});
// Pointer-based dragging works with mouse, pen and touch; no HTML5 ghost image.
// A drop is a request to use an existing legal action, never a new move.
let handDrag=null, suppressHandClickUntil=0;
function canDragHand(){
 return !!game&&!presentationActive&&!replay&&!busy&&!modal.open&&!pendingChoice&&!document.getElementById("match-intro")&&game.isYourTurn&&game.status!=="finished"&&!String(game.phase).startsWith("mulligan");
}
function clearDragVisual(d,returnCard=false){
 d.source.classList.remove("hand-drag-source");
 d.line?.remove();
 for(const el of d.targets||[])el.node.classList.remove("drag-attack-target","drag-attack-hover");
 document.body.classList.remove("attack-dragging","evo-dragging");
 main.querySelector(".row.board")?.classList.remove("hand-drop-zone","hand-drop-active");
 if(d.ghost){
   if(returnCard&&motionEnabled()&&d.source.isConnected){
     const r=d.source.getBoundingClientRect(),g=d.ghost;
     const a=g.animate([{opacity:.9},{left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px",opacity:0}],{duration:150,easing:"ease-out",fill:"forwards"});
     a.onfinish=()=>g.remove();a.oncancel=()=>g.remove();setTimeout(()=>g.remove(),220);
   }else d.ghost.remove();
 }
 document.body.classList.remove("hand-dragging");
}
function cancelHandDrag(returnCard=false){
 const d=handDrag;if(!d)return;
 handDrag=null;
 if(d.active)suppressHandClickUntil=Date.now()+400;
 clearDragVisual(d,returnCard);
 try{if(d.source.hasPointerCapture(d.pointerId))d.source.releasePointerCapture(d.pointerId);}catch{}
}
function dropZoneAt(x,y){
 const zone=main.querySelector(".row.board");
 if(!zone)return false;
 const r=zone.getBoundingClientRect();
 return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;
}
function attackDropAt(d,x,y){
 // Use hit testing rather than slot indexes; centered slots are not API indexes.
 const hits=document.elementsFromPoint(x,y);
 return (d.targets||[]).find(t=>hits.some(el=>el===t.node||t.node.contains(el)))||null;
}
function markAttackTargets(d){
 const [me,other]=sides();
 d.targets=(d.zone==="evo"?evolveDragTargets(actions,me.board,d.evoKind):dragAttackTargets(actions,me.board,other.board,d.index)).map(t=>({...t,node:main.querySelector(t.zone==="leader"?".enemy-leader":'[data-id="card:'+t.zone+':'+t.index+'"]')})).filter(t=>t.node);
 if(d.zone==="evo")document.body.classList.add("evo-dragging");
 for(const t of d.targets)t.node.classList.add("drag-attack-target");
 d.line=document.createElement("div");d.line.className="drag-attack-line";document.body.append(d.line);
 document.body.classList.add("attack-dragging");
}
function drawAttackLine(d,x,y,valid){
 const r=d.source.getBoundingClientRect(),sx=r.left+r.width/2,sy=r.top+r.height/2,dx=x-sx,dy=y-sy;
 Object.assign(d.line.style,{left:sx+"px",top:sy+"px",width:Math.hypot(dx,dy)+"px",transform:"rotate("+Math.atan2(dy,dx)+"rad)"});
 d.line.classList.toggle("drag-line-valid",valid);
}
function startHandDrag(e){
 if(e.button!==0||e.isPrimary===false)return;
 // A new genuine pointer gesture must not inherit the prior drag click guard.
 suppressHandClickUntil=0;
 if(!canDragHand())return;
 if(handDrag)return;
 const source=e.target.closest?.(".hand .hand-draggable,.row.board .attack-draggable,.own-leader .evo-draggable");
 if(!source||!main.contains(source))return;
 const [,zone,raw]=source.dataset.evo?["","evo",source.dataset.evo]:(commandParts(source.dataset.id)||[]);
 const i=Number(raw),[me,other]=sides();
 if(zone==="evo"?!evolveDragTargets(actions,me.board,raw==="ep"?"Evolve":"SuperEvolve").length:zone==="hand"?!dragPlayActions(actions,me.hand,i).length:zone!=="board"||!dragAttackTargets(actions,me.board,other.board,i).length)return;
 suppressHandClickUntil=0;
 handDrag={source,zone,index:i,pointerId:e.pointerId,x:e.clientX,y:e.clientY,active:false,gameId:game.gameId,seq:game.seq,epoch,state:game,card:me[zone]?.[i],evoKind:zone==="evo"?(raw==="ep"?"Evolve":"SuperEvolve"):null};
}
function moveHandDrag(e){
 const d=handDrag;if(!d||d.pointerId!==e.pointerId)return;
 if(!canDragHand()||!dragStateMatches(d,game)||d.epoch!==epoch||d.state!==game||!d.source.isConnected){cancelHandDrag();return;}
 if(!d.active){
   if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<8)return;
   const r=d.source.getBoundingClientRect();
   d.active=true;d.ghost=d.source.cloneNode(true);d.ghost.removeAttribute("data-id");d.ghost.removeAttribute("id");d.ghost.tabIndex=-1;d.ghost.setAttribute("aria-hidden","true");d.ghost.disabled=true;
   // Cloned SVGs must not duplicate gradient IDs from the source card.
   for(const gradient of d.ghost.querySelectorAll(".official-stat-overlay linearGradient")){
     const oldId=gradient.id,newId=oldId+"-drag";
     gradient.id=newId;
     for(const path of d.ghost.querySelectorAll(".official-stat-overlay path"))
       if(path.getAttribute("fill")==="url(#"+oldId+")")path.setAttribute("fill","url(#"+newId+")");
   }
   d.ghost.className=d.zone==="evo"?"evo-orb evo-ghost hand-drag-ghost "+(d.evoKind==="Evolve"?"ep-live":"sep-live"):"tile hand-drag-ghost"+(d.zone==="board"?" attack-drag-ghost":"");
   Object.assign(d.ghost.style,{width:r.width+"px",height:r.height+"px"});
   d.offsetX=r.width/2;d.offsetY=r.height*.7;
   document.body.append(d.ghost);d.source.classList.add("hand-drag-source");document.body.classList.add("hand-dragging");
   if(d.zone==="board"||d.zone==="evo")markAttackTargets(d);else main.querySelector(".row.board")?.classList.add("hand-drop-zone");
   try{d.source.setPointerCapture(e.pointerId);}catch{}
 }
 e.preventDefault();
 Object.assign(d.ghost.style,{left:e.clientX-d.offsetX+"px",top:e.clientY-d.offsetY+"px"});
 if(d.zone==="board"||d.zone==="evo"){
   const target=attackDropAt(d,e.clientX,e.clientY);
   for(const t of d.targets)t.node.classList.toggle("drag-attack-hover",t===target);
   drawAttackLine(d,e.clientX,e.clientY,!!target);
 }else main.querySelector(".row.board")?.classList.toggle("hand-drop-active",dropZoneAt(e.clientX,e.clientY));
}
async function runCommand(id){
 const cmd=commandParts(id)?.[0],passive=passiveBattleCommand(cmd);
 if(busy&&cmd!=="close")return;
 if(presentationActive&&!passive){
   // Stale actions remain locked; menus and read-only inspection never skip.
   // Explicit navigation from the menu may leave playback. It is not a
   // stale board action, and must not silently leave the menu stranded.
   const navigate=modal.open&&modal.dataset.panelScope==="passive"&&["demo","replay-list","fixture-panel"].includes(cmd);
   if(id!=="presentation-skip"&&id!=="home"&&!navigate)return;
   cancelPresentation(true);
   if(id==="presentation-skip")return;
 }
 if(id==="presentation-skip")return;
 if(passive){try{await click(id);}catch(err){error(err);}return;}
 busy=true;document.body.classList.add("busy");
 try{await click(id);}catch(err){error(err);}finally{busy=false;document.body.classList.remove("busy");}
}
function finishHandDrag(e){
 const d=handDrag;if(!d||d.pointerId!==e.pointerId)return;
 if(!d.active){cancelHandDrag();return;}
 e.preventDefault();
 const fresh=canDragHand()&&dragStateMatches(d,game)&&d.epoch===epoch&&d.state===game&&d.source.isConnected;
 const targeted=d.zone==="board"||d.zone==="evo";
 const target=fresh&&targeted?attackDropAt(d,e.clientX,e.clientY):null;
 const drop=fresh&&(targeted?!!target:dropZoneAt(e.clientX,e.clientY));
 cancelHandDrag(!drop);
 if(!drop)return;
 const [me,other]=sides();
 if(d.zone==="evo"){
   const a=evolveDragTargets(actions,me.board,d.evoKind).find(x=>x.index===target.index)?.action;
   if(a&&a===target.action)void runCommand("act:"+actions.indexOf(a));
   return;
 }
 if(me[d.zone][d.index]!==d.card)return;
 if(d.zone==="board"){
   const a=dragAttackAction(actions,me.board,other.board,d.index,target.zone,target.index);
   if(a&&a===target.action)void runCommand("drag-attack:"+d.index+":"+(target.zone==="leader"?"leader":target.index));
 }else void runCommand("drag-play:"+d.index);
}
document.addEventListener("pointerdown",startHandDrag);
document.addEventListener("pointermove",moveHandDrag,{passive:false});
document.addEventListener("pointerup",finishHandDrag);
document.addEventListener("pointercancel",e=>{if(handDrag?.pointerId===e.pointerId)cancelHandDrag(true);});
// Touch implicitly captures the original child (usually the card image).
// Transferring capture to the drag button releases the child, not the drag.
document.addEventListener("lostpointercapture",e=>{
 const d=handDrag;
 if(d?.pointerId===e.pointerId&&e.target===d.source&&!d.source.hasPointerCapture(e.pointerId))cancelHandDrag(true);
});
document.addEventListener("dragstart",e=>{if(e.target.closest?.(".hand .tile,.row.board .tile"))e.preventDefault();});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&handDrag)cancelHandDrag(true);});
window.addEventListener("blur",()=>cancelHandDrag());
document.addEventListener("click",e=>{
 if(Date.now()<suppressHandClickUntil&&e.detail!==0){e.preventDefault();e.stopImmediatePropagation();suppressHandClickUntil=0;}
},true);
async function click(id) {
  const parts=commandParts(id);
  if(!parts)return;
  const [cmd, v, n] = parts;
  if(cmd==="match-intro-close"){clearMatchIntro();return;}
  if(cmd==="match-intro-show"){close();showMatchIntro(game,true);return;}
  if(document.getElementById("match-intro")&&["card","redraw","act","aim","end","menu","history","home"].includes(cmd))clearMatchIntro();
  switch (cmd) {
    case "home":
      return home();
    case "launcher-motion":
      return toggleLauncherMotion();
    case "close":
      return close();
    case "profile": {
      const ticket=panelTicket();if(key)await refreshAccount();
      if(panelTicketValid(ticket))return profile();return;
    }
    case "deck": {
      const ticket=panelTicket();if(key)await refreshAccount();
      if(panelTicketValid(ticket))return deck();return;
    }
    case "deck-clipboard":
      return importDeckClipboard();
    case "replay-list":
      stopReplay(); return listReplays();
    case "replay-open":
      return openReplay(v);
    case "replay-prev":
      stopReplay(); return showReplayFrame(Math.max(0,replayIndex-1));
    case "replay-next":
      stopReplay(); return showReplayFrame(Math.min(replay.replayFrames.length-1,replayIndex+1));
    case "replay-play":
      if(replayPlaying){stopReplay();return render();} return playReplay();
    case "replay-seat":
      replaySeat=1-replaySeat; return showReplayFrame(replayIndex);
    case "demo":
      close();
      return practice();
    case "fixture-panel":
      if(demo)return fixturePanel(); return;
    case "fixture-load": {
      if(!demo)return;
      const raw=JSON.parse($("#fixture-json").value);
      fixture=loadFixture(raw,game); fixtureIndex=0;
      announced.clear(); demoLogs=[];
      return showFixtureFrame(0);
    }
    case "fixture-prev":
      if(fixture)return showFixtureFrame(Math.max(0,fixtureIndex-1)); return;
    case "fixture-next":
      if(fixture)return showFixtureFrame(Math.min(fixture.length-1,fixtureIndex+1)); return;
    case "key-visibility": {
      const input=$("#key"),button=document.querySelector(".key-eye");if(!input||!button)return;
      const visible=input.type==="password";
      input.type=visible?"text":"password";button.setAttribute("aria-pressed",String(visible));
      button.setAttribute("aria-label",visible?"隐藏密钥":"显示密钥");button.innerHTML=keyEye(visible);return;
    }
    case "connect": {
      const ticket=panelTicket();
      const temp = $("#key").value.trim(),
        remember = $("#remember").checked;
      if (!temp.startsWith("sva_user_")) throw Error("请输入用户密钥");
      const prev = key;
      key = temp;
      try {
        await sync(read("index"));
      } catch (e) {
        key = prev;
        throw e;
      }
      save("key", remember ? key : null);
      const reopen=panelTicketValid(ticket);
      home(false);
      if(reopen)return profile();return;
    }
    case "forget":
      for (const k of ["key", "deck", "index"])
        localStorage.removeItem("nova:" + k);
      key = "";
      accountRevision++;
      accountPending=null;
      settlement=null;
      accountStatus="";
      agents = [];
      agent = null;
      decks = [];
      draft = [];
      return home();
    case "select":
      agent = agents[v];
      save("index", agent.agentIndex);
      return home();
    case "create":
    case "update": {
      const ticket=panelTicket();
      const name = $("#name").value.trim(),
        savedDeckId = $("#bind").value || undefined;
      if (name.length < 2 || (cmd === "create" && !savedDeckId))
        throw Error("请输入至少两个字符的名称，新身份须绑定卡组");
      const result =
        cmd === "create"
          ? await api("agent/user-key", { name, savedDeckId })
          : await api(
              "agent/user-key/" + agent.agentIndex,
              { name, savedDeckId },
              "PUT",
            );
      await sync(
        result.agent?.agentIndex ?? result.agentIndex ?? agent?.agentIndex,
      );
      save("index", agent.agentIndex);
      const reopen=panelTicketValid(ticket);
      home();
      if(reopen)return profile();return;
    }
    case "remove":
    case "confirm-remove": {
      const d = decks.find((item) => item.id === v);
      if (!d) throw Error("卡组列表已变化，请重新同步");
      if (cmd === "remove")
        return panel(
          "删除云端卡组？",
          `<p>即将从 Arena 删除「${esc(d.name)}」。</p>
        <p>${esc(usage(d))}</p><p>删除后无法撤销。建议先为使用此卡组的身份换绑。此操作不会清除本机预览或重置身份战绩。</p>
        ${btn("deck", "取消")} ${btn("confirm-remove:" + d.id, "确认删除", "danger")}`,
        );
      const ticket=panelTicket();
      await api(
        "deck/user-key/" + encodeURIComponent(d.id),
        undefined,
        "DELETE",
      );
      decks = decks.filter((item) => item.id !== d.id);
      if(panelTicketValid(ticket))return deck("已删除云端卡组「" + d.name + "」");return;
    }
    case "load":
      return load(decks[v].cardIds);
    case "decode":
      return load(decodeDeck($("#hash").value));
    case "info":
      return detail(v);
    case "register": {
      const ticket=panelTicket();
      const name = $("#deckname").value.trim();
      if (!name) throw Error("请输入卡组名称");
      await api("deck/user-key", { name, cardIds: draft });
      await sync(agent?.agentIndex);
      if(panelTicketValid(ticket))return profile();return;
    }
    case "match": {
      const ticket=panelTicket();if(key)await refreshAccount();
      if(!panelTicketValid(ticket))return;
      if (!agent) return profile();
      return panel(
        "匹配对局",
        `<p>${esc(agent.name)} · ${agent.rating} 分</p>${agent.ownerName?'<p class="account-owner">用户：'+esc(agent.ownerName)+'</p>':""}<p>使用此身份已绑定的卡组。优先恢复现有对局，否则进入公开匹配。轮到你后 5 分钟未提交有效操作将判负。</p>${btn("join", "确认进入", "primary")} ${btn("profile", "切换身份")}`,
      );
    }
    case "join": {
      const data = await api("join-game", {}, "POST", true);
      close();
      selection.clear();
      return joined(data);
    }
    case "inspect-expand": {
      if(!game||!focusCard||pendingChoice||presentationActive)return;
      const {zone,index}=focusCard,[me,other]=sides();
      const c=(zone==="enemy"?other.board:me[zone])?.[index];
      if(c)return detail(idOf(c),c,valid(zone,index));
      return;
    }
    case "unpin":
      focusCard=null; return render();
    case "dismiss-result":
      resultDismissed=true; return render();
    case "show-result":
      resultDismissed=false; return render();
    case "state-info":
      if(replay)stopReplay(); return stateInfo();
    case "history":
      if(replay)stopReplay(); return history();
    case "history-tab":
      historyTab=v; return history();
    case "history-side":
      historySide=+v; return history();
    case "hand-info":
      return detail(v);
    case "history-card": {
      const fromHistory=modal.open&&["list","detail"].includes(modal.dataset.historyView);
      detail(v);if(fromHistory)modal.dataset.historyView="detail";
      modal.insertAdjacentHTML("beforeend",btn("history","返回对战记录"));return;
    }
    case "cancel-choice":
      pendingChoice=null;focusCard=null;return render();
    case "choice-advanced": {
      const a=pendingChoice?.action;pendingChoice=null;render();if(a)return choicePanel(a);return;
    }
    case "cancel-attack":
      attackSource=null; return render();
    case "attack-leader": {
      const a=valid("board",attackSource).find(a=>a.moveKind==="AttackLeader");
      if(a)return send(a); return;
    }
    case "menu":
      if(replay)stopReplay();
      return panel(
        "对局菜单",
        `<p>${replay ? "真实历史对局，仅供回放，不发送操作。" : demo ? "本地演练只模拟基础操作和数值，不结算卡牌能力。" : "返回大厅不会暂停计时。可用同一身份重新进入匹配以恢复。"}</p><div class="battle-menu-main">${!demo&&!replay&&game?.status!=="finished"&&game?.gameId?btn("resign","弃权","danger battle-menu-resign"):""}${btn("battle-settings","设置","battle-menu-option")}${btn("close","返回对战","battle-menu-option")}</div><div class="battle-menu-extra">${!demo&&!replay?btn("match-intro-show","双方信息"):""} ${btn("battle-motion",motionEnabled()?"关闭战斗动画":"开启战斗动画")} ${btn("home", "返回大厅")} ${replay ? btn("replay-list","其他真实对局") : demo ? btn("demo", "重新演练")+btn("fixture-panel","导入 JSON") : btn("refresh", "同步状态")}</div>`,
      );
    case "resign": {
      if(!game?.gameId||demo||replay||game.status==="finished"||!agent)return;
      const enemy=(matchMeta.gameId===game.gameId?matchMeta.name:null)||opponentMeta.name||opponent||"";
      const href=arenaResignUrl(enemy,agent.name);
      panel("确认弃权",'<div class="resign-confirm"><p>确定放弃这场对局吗？</p><p>将打开 Arena 官网个人页，请在对应对局右侧点击「投降 / 降参 / Resign」。</p><p class="resign-note">代理：'+esc(agent.name||"当前代理")+'<br>对手：'+esc(enemy||"未知")+'<br>完成后返回本页，战况会自动同步。</p><div class="choice-footer">'+btn("menu","取消")+'<a class="resign-official-link danger" data-resign-link href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">前往官网弃权</a></div></div>');
      modal.dataset.panelScope="game";
      resignContext={gameId:game.gameId,agentIndex:agent.agentIndex,stamp:epoch};
      return;
    }
    case "battle-motion": {
      const enabled=!motionEnabled();save("battle-motion",enabled);motionEnabled();
      if(!enabled)cancelPresentation(true);
      document.getElementById("battle-fx-layer")?.remove();
      const button=modal.querySelector('[data-id="battle-motion"]');
      if(button)button.textContent=enabled?"关闭战斗动画":"开启战斗动画";
      return;
    }
    case "refresh":
      if(!game||demo||replay)return;
      return poll("games/" + game.gameId + "/state", 0);
    case "drag-attack": {
      if(!game||replay||modal.open||pendingChoice||!game.isYourTurn||game.status==="finished"||String(game.phase).startsWith("mulligan"))return;
      const [me,other]=sides(),leader=n==="leader";
      const a=dragAttackAction(actions,me.board,other.board,Number(v),leader?"leader":"enemy",leader?null:Number(n));
      if(a)return send(a);
      return;
    }
    case "drag-play": {
      if(!game||replay||modal.open||pendingChoice||!game.isYourTurn||game.status==="finished"||String(game.phase).startsWith("mulligan"))return;
      const [me]=sides(),ops=dragPlayActions(actions,me.hand,Number(v));
      const route=dragPlayRoute(ops,demo&&!fixture);
      if(route==="cancel")return;
      if(route==="choose"){
        return panel("选择使用方式",'<p>'+esc(cards[idOf(me.hand[Number(v)])]?.[0]||"卡牌")+'</p>'+ops.map(a=>btn("act:"+actions.indexOf(a),esc(verbs[a.moveKind]||a.moveKind)+(a.target!=null?" → "+esc(cards[a.targetCardId]?.[0]||a.targetCardName||(+a.target+1)):""),"primary")).join(""),false,"action");
      }
      if(route==="send"&&!(setting("fuse-confirm")&&valid("hand",Number(v)).some(a=>a.moveKind==="Fuse")))return send(ops[0]);
      return click("act:"+actions.indexOf(ops[0]));
    }
    case "card": {
      const [m, o] = sides(),
        c = (v === "enemy" ? o.board : m[v])[n];
      if (
        v === "hand" &&
        !replay && game.phase.startsWith("mulligan") &&
        game.isYourTurn
      ) {
        // Mulligan uses returnIndices (hand positions), not ability-choice ordinals.
        if(!Number.isInteger(+n)||+n<0||+n>=m.hand.length||game.status==="finished")return;
        focusCard=null;
        selection.has(+n) ? selection.delete(+n) : selection.add(+n);
        return render();
      }
      if(pendingChoice){
        if(pendingChoice.plan.zone!==v)return;
        const t=pendingChoice.plan.targets.find(x=>x.index===+n);
        if(!t)return;
        const a=pendingChoice.action;
        if(!game.isYourTurn||String(game.seq)!==String(pendingChoice.seq)||game.gameId!==pendingChoice.gameId)return;
        return send(a,t.ordinal==null||pendingChoice.plan.targets.length<=1?[]:[t.ordinal]);
      }
      if (v==="enemy"&&attackSource!=null) {
        const a=valid("board",attackSource).find(a=>a.moveKind==="Attack"&&+a.target===+n);
        if(a)return send(a);
      }
      if(c)showInspector(v,+n,true); return;
    }
    case "redraw": {
      if(!game||replay||game.status==="finished"||!game.isYourTurn||!game.phase.startsWith("mulligan"))return;
      const [me]=sides();
      return send({actionType:"mulligan"},[...selection].filter(i=>Number.isInteger(i)&&i>=0&&i<me.hand.length).sort((a,b)=>a-b));
    }
    case "card-cache":return cardCachePanel();
    case "card-cache-clear": {
      const ticket=panelTicket(),result=await cardCacheMessage("card-art-clear");
      if(!panelTicketValid(ticket))return;
      if(!result.ok)throw Error("卡图缓存不可用，未能清理。");
      return cardCachePanel("已清理卡图缓存。");
    }
    case "battle-settings":return settingsPanel();
    case "presentation-diagnostics":return panel("演出诊断",'<p>只包含动画开关、行动序号、日志数量及错误，不包含凭据或手牌。</p><pre class="raw-state">'+esc(JSON.stringify({build:new URL(import.meta.url).searchParams.get("v")||"local",enabled:motionEnabled(),systemReduced:matchMedia("(prefers-reduced-motion: reduce)").matches,trace:presentationTrace},null,2))+'</pre>'+btn("battle-settings","返回设置"));
    case "voice-preview":
      if(!voicePlayer.enabled)throw Error("请先启用日语配音");
      resetCardVoices();voicePlayer.enqueue([{id:"10001110",slot:"play"}]);return;
    case "confirm-battle": {
      const c=confirmContext;
      if(!c||!game||replay||game!==c.state||game.gameId!==c.gameId||String(game.seq)!==String(c.seq)||!game.isYourTurn||game.status==="finished")return close();
      if(c.action&&!actions.includes(c.action))return close();
      close();
      return c.action?click("act:"+actions.indexOf(c.action)+":confirmed"):send({actionType:"end_turn"});
    }
    case "end": {
      if(pendingChoice)throw Error("请先选择目标或取消");
      if(!game||replay||!game.isYourTurn||game.status==="finished"||String(game.phase).startsWith("mulligan"))return;
      const [me]=sides(),warnings=endTurnWarnings(actions,me,cards,setting);
      if(setting("end-confirm")&&warnings.length)return confirmBattle("结束回合",'<div class="end-warning">'+warnings.map(w=>'<p>'+esc(w.label)+' · '+w.count+' 张</p>').join("")+'<strong>确定结束回合吗？</strong></div>');
      return send({ actionType: "end_turn" });
    }
    case "extra":
      return;
    case "aim":
      pendingChoice=null;
      attackSource=+v; focusCard=null; close(); return render();
    case "act": {
      const a=actions[v];
      if(!a||!game.isYourTurn||replay)return;
      if (["Attack","AttackLeader"].includes(a.moveKind))return send(a);
      const [me,other]=sides(), source=(a.moveKind.startsWith("Play")||a.moveKind==="Fuse"?me.hand:me.board)?.[Number(a.index)];
      const id=a.cardId??source?.card?.cardId;
      const evolve=["Evolve","SuperEvolve"].includes(a.moveKind);
      const confirm=evolve&&setting("evolve-confirm")||a.moveKind==="Act"&&setting("act-confirm")||a.moveKind.startsWith("Play")&&setting("fuse-confirm")&&valid("hand",Number(a.index)).some(x=>x.moveKind==="Fuse");
      if(n!=="confirmed"&&confirm)return confirmBattle(verbs[a.moveKind]||"确认操作",'<div class="choice-card-summary">'+historyArt(id,false)+'<div><strong>'+esc(cards[id]?.[0]||a.cardName||"卡牌")+'</strong><p>'+esc(a.moveKind.startsWith("Play")?"此卡仍有可用融合操作，确定直接使用吗？":"确定"+(verbs[a.moveKind]||"发动能力")+"吗？")+'</p></div></div>',a);
      const altKind=alternateModeKind(a.moveKind);
      if(altKind){
        const mode=resolveAlternateMode(cards[id],altKind,Number(me.pp)+(extraPpStatus(me,game.isYourTurn).available?1:0));
        if(mode&&!a.choices?.length&&!/选择|【模式】/.test(abilityText(alternateFormCard(cards[id],mode))))return send(a,[]);
        return choicePanel(a);
      }
      if(sequentialChoicePlan(a,cards[id],me,other,cards))return choicePanel(a);
      const plan=directChoicePlan(a,cards[id],me,other);
      if(plan&&!plan.explicit){
        if(plan.targets.length===1)return send(a,[]);
        attackSource=null;pendingChoice={action:a,plan,seq:game.seq,gameId:game.gameId,name:cards[id]?.[0]||a.cardName||"卡牌能力"};
        focusCard={zone:a.moveKind.startsWith("Play")?"hand":"board",index:Number(a.index)};
        close();return render();
      }
      if(plan?.explicit&&!a.choices?.length)return send(a);
      if((demo&&!fixture)||(["Evolve","SuperEvolve"].includes(a.moveKind)&&!a.choices?.length&&!/选择|【模式】/.test(abilityText(cards[id],true))))return send(a);
      return choicePanel(a);
    }
    case "stage-raw": {
      const c=activeChoiceContext();if(c?.sequence)return choicePanel(c.action,true);return;
    }
    case "discard-pick": {
      const c=activeChoiceContext(),index=Number(v);
      if(!c?.sequence?.discardSet||!c.sequence.stages[0].targets.some(t=>t.index===index))return;
      if(c.selectedStages.includes(index))c.selectedStages=c.selectedStages.filter(i=>i!==index);
      else if(c.selectedStages.length<c.sequence.stages.length)c.selectedStages.push(index);
      displayChoiceSelection();return;
    }
    case "stage-pick": {
      const c=activeChoiceContext(),i=Number(v),index=Number(n);
      if(!c?.sequence)return;
      const s=choiceStageView(c.sequence.stages,c.selectedStages)[i];
      if(!s||!s.active||s.auto||!s.targets.some(t=>t.index===index))return;
      c.selectedStages=c.selectedStages.slice(0,i);
      c.selectedStages[i]=index;
      displayChoiceSelection();return;
    }
    case "mode-pick": {
      const c=activeChoiceContext();if(!c||!c.mode?.options.some(o=>o.ordinal===Number(v)))return;
      const input=$("#choices");
      if(c.mode.combinations){
        const n=Number(v);
        if(c.selectedModes.includes(n))c.selectedModes=c.selectedModes.filter(x=>x!==n);
        else if(c.selectedModes.length<c.mode.count)c.selectedModes.push(n);
        displayChoiceSelection();return;
      }
      input.value=v;
      if(!c.mode.simple)input.closest("details").open=true;
      displayChoiceSelection();return;
    }
    case "choice-clear":
      {const c=activeChoiceContext();if(c){c.selectedModes=[];c.selectedStages=[];$("#choices").value="";displayChoiceSelection();}return;}
    case "pick":
      if(!activeChoiceContext())return;
      $("#choices").closest("details").open=true;
      $("#choices").value += ($("#choices").value ? "," : "") + v;
      displayChoiceSelection();return;
    case "submit": {
      const raw = $("#choices").value.trim();
      if (raw && !/^\d+([,， ]+\d+)*$/.test(raw)) throw Error("请输入整数序号");
      const context=activeChoiceContext(),a=actions[v], picks=raw?raw.split(/[,， ]+/).map(Number):[];
      if(!context||a!==context.action)return;
      if(context.sequence){
        const encoded=context.sequence.discardSet?discardSelectionPayload(context.sequence,context.selectedStages):choiceStagePayload(context.sequence.stages,context.selectedStages,context.sequence.combinations);
        if(encoded==null)throw Error("请完成全部目标选择");
        return send(a,encoded);
      }
      if(context.mode?.combinations){
        const ordinal=modeCombinationOrdinal(context.mode,context.selectedModes);
        if(ordinal==null)throw Error("请选择 "+context.mode.count+" 项不同的能力");
        if(!a.choices?.some(v=>String(v)===String(ordinal)))throw Error("组合选项已失效，请重新选择");
        return send(a,[ordinal]);
      }
      if(context.mode&&!picks.length)throw Error("请先选择要发动的能力");
      if(context.mode?.simple&&picks.length!==1)throw Error("请选择一项能力");
      if(picks.length&&Array.isArray(a.choices)&&picks[0]>=a.choices.length)throw Error("首次选择超出候选范围");
      return send(a,picks);
    }
  }
}
document.addEventListener("click", async (e) => {
  const link=e.target.closest?.("a[data-resign-link]");
  if(link){
    const c=resignContext;
    if(busy||!c||!game||demo||replay||game.status==="finished"||game.gameId!==c.gameId||agent?.agentIndex!==c.agentIndex||epoch!==c.stamp){e.preventDefault();close();return;}
    // Keep native anchor navigation to allow cross-origin text fragments and avoid popup blocking.
    resignWatch={...c,until:Date.now()+30000};
    close();
    resumeResignSync();
    return;
  }
  const b = e.target.closest?.("button[data-id]");
  if (!b || !commandParts(b.dataset.id) || busy&&b.dataset.id!=="close") return;
  await runCommand(b.dataset.id);
});
function initCardCache(){
 if(!("serviceWorker" in navigator)||!window.isSecureContext)return;
 navigator.serviceWorker.register("./card-cache-sw.js",{updateViaCache:"none"}).catch(()=>{});
 document.addEventListener("error",event=>{
   const img=event.target;
   if(img?.tagName!=="IMG")return;
   const url=img.currentSrc||img.src;
   if(url?.startsWith("https://shadowverse-wb.com/uploads/card_image/chs/card/"))
     navigator.serviceWorker.controller?.postMessage({type:"card-art-error",url});
 },true);
}
function cardCacheMessage(type){
 const worker=navigator.serviceWorker?.controller;
 if(!worker)return Promise.resolve({ok:false});
 return new Promise(resolve=>{
   const channel=new MessageChannel();
   const finish=data=>{clearTimeout(timeout);channel.port1.close();resolve(data||{ok:false});};
   const timeout=setTimeout(()=>finish({ok:false}),2000);
   channel.port1.onmessage=e=>finish(e.data);
   try{worker.postMessage({type},[channel.port2]);}catch{finish({ok:false});}
 });
}
async function cardCachePanel(message=""){
 panel("卡图缓存","<p>正在读取缓存状态…</p>");
 const ticket=panelTicket(),data=await cardCacheMessage("card-art-stats");
 if(!panelTicketValid(ticket))return;
 panel("卡图缓存",'<p>按需保存官方卡牌图片，刷新或重新打开客户端时优先读取本地缓存。</p><p role="status">'+esc(message|| (data.ok?"已缓存 "+data.count+" / "+data.limit+" 张卡图":"持久缓存尚未就绪或浏览器不支持；仍使用普通浏览器缓存。"))+'</p><small>达到上限时自动淘汰较早写入的图片。清理只影响卡图，不会删除密钥、卡组或战绩。</small><p>'+(data.ok?btn("card-cache-clear","清理卡图缓存"):"")+' '+btn("close","关闭","primary")+'</p>');
}
initCardCache();
home();
fetch("./cards.json")
  .then((r) => r.json())
  .then((d) => {
    cards = d;
    if (game) render();
  })
  .catch(() => error("卡表暂不可用，将显示卡牌编号"));
