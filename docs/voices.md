# Japanese card voices

Experimental opt-in integration. Source: WBArts public Japanese index, preserved on `voice-resource-index` at blob `944444c57281c2ce5a0bc73b30fe0530305e5de6`. The compact public index keeps all 982 cards, 5537 slots, all variants, original relative audio paths and machine-readable link conditions/group keys. No audio is stored here. WBArts and the rights holders have not granted confirmed permission for this project's remote playback; obtain necessary permission before enabling. See the source report and https://sva.hypd.asia/terms.

- Confirmed local moves and public opponent/replay logs drive playback. Never play historical actions on first load or resume; sequential replay only.
- Normal play, Enhance, Accelerate, Crystallize, attack, evolution, super evolution, Act and destroyed-follower deltas. Evolved attack/death use dedicated slots when the source instance is identifiable, otherwise ordinary slots. A disappearance from the board alone is not a destruction.
- Link conditions: require known pre-action board, correct side, all partners, and exactly one eligible match. Excluded styles and conflicting priorities are not guessed. In multi-action updates the preceding per-action board may be unavailable, so ordinary playback is used.
- Special mode, skill, sky and other slots remain indexed but are not automatically selected without reliable event data. The current base-art client does not select alternate skins.
- Browser HTTP cache only; no prefetch, mirror, bulk download or automatic audio retries. One short bounded queue, no blocking of game commands. Disable or leave the match to stop playback.
- Browser autoplay restrictions and provider availability can prevent sound. Settings has a manual preview and volume control. Network or resource failures are nonfatal.

Tests use simulated audio and exact index counts; they do not verify actual remote playback or grant permission.

WBArts audio URLs redirect to the observed object origin `https://wbarts-catalog.cn-nb1.rains3.com` (302 Location reported for card 11021110). The page CSP permits HTTPS origins for `media-src` and `img-src` by resource type, including this and future HTTPS CDN destinations. Scripts and styles remain same-origin, API connections remain restricted to the configured relay and same origin, and frames, objects, base URLs and form submissions are blocked. HTTPS media permission does not imply permission to execute remote code, nor does it remove CORS or privacy risks. The browser follows redirects directly; no proxy, hardcoded object paths, or extra fetch is needed. Anonymous CORS and successful media delivery are still required; real playback is not guaranteed by the CSP test.
