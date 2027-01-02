# LITTLE ISLAND (MyIsle Club)

A browser-first, mobile-friendly cozy 3D social island — **live at https://little-island.ccrlcy.workers.dev**

Four private little islands to belong to, five slow-living activities, and a handful of free decorations to make it yours.

## Live

- Production URL: **https://little-island.ccrlcy.workers.dev** (Cloudflare Workers Free + SQLite-backed Durable Object `IslandRoom`)
- Branch: `little-island-prototype` (never merged to `main`)
- Health: `GET /api/health` → `{ ok, service, phase: "phase-e" }`
- Island status: `GET /api/island/status?isle=<isleId>` → `{ island, onlineCount, maxPlayers, visibility, decor, players }`
- Privacy / Terms: `/privacy`, `/terms` (`/privacy.html`, `/terms.html` redirect via Workers Assets)
- Planned domain (not purchased / not connected yet): `@myisle.club`

## Features (Phase A → E)

### Island & avatar (Phase A)
- Three.js WebGL island: shader ocean with sun sparkles, shoreline foam, sky dome, procedural sand/grass/wood textures
- Rigged 3D explorer avatar (`assets/models/characters/little-island-explorer.glb`, 65-bone Mixamo skeleton driven procedurally in `src/explorerRig.js`; original procedural 2.5-head-ratio avatar kept as automatic fallback), 3rd-person orbit camera
- Keyboard (WASD/arrows), mobile virtual joystick + touch-drag look
- Palm & broadleaf trees, plank cottage with windows/porch/bench, rope-wrapped fishing pier with warm lantern, hillside lighthouse
- Circling seagulls, meadow butterflies, island cat, fluffy clouds
- Web Audio ambient waves & breeze toggle (`#sound-btn`)

### Core loop (Stage 2–3)
- **🎣 Fishing** at the pier: wait → bite → reel timing mini-game, 8 fish species / 4 rarity tiers, codex (`C` / `📖 CODEX`)
- **🌼 Foraging**: 4 respawning keepsakes (blossom, seashell, lavender, pine mushroom) around the island
- **🎒 Bag & codex** (`I` / `BAG`): local save (localStorage), restore on revisit, reset save
- **🐱 Island cat**: proximity greeting + pet interaction (`PET · E`)

### Social & personal islands (Phase B)
- **Per-person islands** (`?isle=<id>`): direct visit = your own island; invite link = boat travel to a friend's island
- **3-mode visibility**: 🔒 Solo / 💌 Invite / 🌐 Public — owner-only change via `ownerToken` (`set_visibility`, `POST /api/island/visibility`), non-owners kicked in Solo mode
- **Boat travel cutscene** (5.8s, skippable) with `body.traveling` hiding the HUD hint
- Real-time multiplayer (WebSocket Hibernation API): avatars, positions, chat, emotes, quick chats, report/block safety tools

### Cozy chat & trust (Phase C)
- **Quick-chat chips** with EN / KO / JA auto-translation (`#chat-lang-btn`, server `rate_limited` 1s cooldown)
- Collapsible chat drawer; `body.chat-open .hint` hidden on mobile
- `/privacy` and `/terms` static pages (KO/EN/JA, linked from the visibility modal)

### 4 new cozy activities — Phase D (5-activity loop complete)
| Activity | Spot | Interaction |
|---|---|---|
| 🍵 **차 마시기 (Tea)** | Cottage tea bench (`TEA · E`) | Avatar sits facing the tea tray, gentle rising steam, minimal timer card with **5분 / 10분 / 일어나기 · Stand up** and warm ambient message |
| 🌅 **사색 (Reflection)** | Lighthouse-view bench overlooking the sea (`REST · E`) | `body.contemplating` gently hides the HUD, camera eases out to an ocean/sky vista, frosted bar with a one-line reflection note (saved to `localStorage`) + **Exit** |
| 🌱 **농사 (Farming)** | 3×2 wooden garden bed by the cottage path (`FARM · E`) | Compact 6-plot panel: pick 🍓 딸기 / 🌿 허브 / 🌻 해바라기 seed → plant → **30s growth** (visible 3D sprout → mature plant) → harvest → crop added to BAG (`localStorage` persisted, new 🌱 CROPS tab) |
| 🚣 **뱃놀이 (Rowing)** | Docked rowboat beside the pier (`ROW · E`) | Avatar hops in and the rowboat gently cruises the island perimeter (~33s / full lap, animated oars), clean **STOP · E** bar returns safely to the pier (auto-returns after one lap) |

### Free fixed-slot decorations — Phase E
- Owner-only **🏡 꾸미기** button → `#decor-modal` with **6 fixed cozy slots**, each with 2 free variants or off (no real payment):
  `porch_lantern` (호박/바다빛 등불) · `path_flowers` (튤립/데이지) · `pier_flag` (산호/민트 깃발) · `cat_cushion` (햇살/니트 방석) · `garden_sign` (나무/꽃 팻말) · `cottage_wreath` (봄/열매 화환)
- Synced per island in the `IslandRoom` Durable Object SQLite (`decor_state` table): `set_decor` WS message (owner `ownerToken` only) → broadcasts `decor_updated` to everyone on the island; included in `welcome` and `/api/island/status?isle=...`
- Changes appear live in 3D for the owner and visitors; offline/solo edits are stored in `localStorage` and pushed when the owner reconnects
- `THREE.PointLight` count stays at **2** (all new decorations/steam use emissive/basic materials)

## Visual rebuild — CC0 stylized GLB diorama (2026-12-31)
- **Free CC0 assets only** (Quaternius, CC0-1.0): 22 lightweight `.glb` models in `assets/models/` (≈1.6 MB total) — leaf-cluster broadleaf trees, curved palms, berries/bushes, terracotta shoreline rocks, grass tufts & wildflowers (instanced), lilies, a timber-frame terracotta-shingle cottage (`House_1`, recolored), thick-plank rope pier (`Dock_Long`) and a wooden rowboat (`Boat`). Full provenance & license table: **`CREDITS.md`**.
- **Ocean shader**: vivid emerald-turquoise shallow-water glow hugging the shoreline → cerulean → cobalt deep water, multi-directional organic ripples, caustics shimmer, Fresnel sky reflection, sun sparkles and animated white shoreline foam.
- **Atmosphere**: ACES Filmic tone mapping (exposure 1.12), warm directional sun with 2048² PCF soft shadows, sky/ground hemisphere + back & front fill lights, gradient sky dome and towering puffy cumulus clusters (instanced).
- **Lush island**: vertex-tinted grass dome + improved sand & stone textures, 400 instanced grass tufts + 70 tall blades, ~110 instanced wildflowers in 10 clusters, 10 broadleaf trees + 7 palms, 28 bushes + 12 ferns, 19 terracotta boulders partly in the shallows, upgraded lighthouse (rock cliff, railing ring, finial), stone footpath + timber porch awning & glowing porch lantern.
- **Avatar overhaul (`src/avatar.js`)**: smooth bob haircut + single-surface fringe, clean warm face (glossy eyes with double catchlights, blush, tiny nose highlight, gentle smile), seated straw hat with rolled brim & ribbon (zero gap), knit scarf, detailed shoes/socks; same rig API & walk/wave/sit/blink animation.
- **Fixed 2 `THREE.PointLight`** (pier lantern + lighthouse beacon); `GLTFLoader` loaded through the `three/addons/` import map with a procedural fallback for every model key.

## Rigged explorer avatar — v3 (2027-01-02)
- **Main character**: `assets/models/characters/little-island-explorer.glb` — straw-hat explorer boy on a 65-joint Mixamo skeleton (Tripo H3.5 → 80k retopo → auto-rig, original IP). Optimized for the web: 8.86 MB → **1.31 MB** (2K textures as WebP q88, geometry Draco `KHR_draco_mesh_compression`).
- **No baked clips → `src/explorerRig.js`**: a lightweight bone puppeteer re-aims 15 Mixamo bones every frame for idle breathing, walk cycle, emote wave, fishing rod hold and seated poses (tea / reflection / rowing), so there is no T-pose.
- **Scale & grounding**: GLB is 0.98 m tall → placed at ×2.0 (1.96 m) with soles on local y = 0, same proportion as the previous avatar (camera look-at, nametag and bubble heights follow).
- **Fallback**: `src/character.js` clones the explorer rig when the GLB loads; if it fails (CDN/decoder error, corrupt file) the page silently uses the original procedural avatar from `src/avatar.js`. Force it with `?character=procedural`.
- **QA camera**: `?qaCam=explorer` shows a 3/4 full-body portrait used for visual regression.
- Loading the Draco mesh uses the Three.js r180 Draco decoder from the same jsDelivr CDN as Three itself (`DRACOLoader`).

## Controls

- **Desktop**: `WASD` / arrows move · drag to look · `Space` jump · `E` interact · `Q` wave · `I`/`B` bag · `C` codex · `Esc` cancel/exit
- **Mobile**: left joystick walk · drag screen to look · on-screen interact button + Wave/Jump

## Run locally

```bash
npm install
npm run dev        # wrangler dev on http://localhost:8787 (Workers + Durable Objects)
```
Solo-only static preview: `python3 -m http.server 8080` then open `http://localhost:8080` (or append `?offline=1`).
Three.js is loaded from jsDelivr via an import map, so an internet connection is required.

## Deploy

```bash
CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_TOKEN" npx wrangler deploy
```
Deploys only to the existing Cloudflare Workers **Free** worker `little-island` (`https://little-island.ccrlcy.workers.dev`). Never merges to `main`, never purchases a domain, never activates payments.

## Project docs

- `CREDITS.md` — CC0 3D asset credits, licenses, source URLs & sizes
- `PROJECT_HANDOFF.md` — full planning / dev handoff, road map and `@myisle.club` launch checklist
- `docs/monetization-plan.md` — hybrid monetization plan (free fixed-slot decor now; optional paid skins/seasonal packs later — **no payment gateway enabled**)
