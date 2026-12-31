# LITTLE ISLAND — 3D Asset Credits & Licenses

All third-party 3D models used by LITTLE ISLAND are **CC0 1.0 Universal (Public Domain Dedication)** low-poly assets by [Quaternius](https://quaternius.com). No attribution is legally required; this file records provenance, source URLs and verification.

- License deed: <https://creativecommons.org/publicdomain/zero/1.0/>
- Upstream packs used:
  - Ultimate Nature Pack — <https://quaternius.com/packs/ultimatenature.html> (CC0-1.0)
  - Medieval Village Pack — <https://quaternius.com/packs/medievalvillage.html> (CC0-1.0)
  - Animated Cute Fish Pack — <https://quaternius.com/packs/cutefish.html> (CC0-1.0)
- Per-pack license table (checked 2026-10-10): <https://github.com/trebeljahr/quaternius-showcase/blob/main/LICENSES.md>
- Files were fetched from the public GitHub mirror of the official Quaternius packs (`trebeljahr/quaternius-showcase`, `public/glb/<pack>/<file>.glb`) via `raw.githubusercontent.com`, then copied byte-for-byte into `assets/models/`.

Total shipped `.glb` payload: **1,594,408 bytes (≈1.6 MB)** — well under the 12 MB mobile budget.

## Shipped models

| Repo path | Original Quaternius file | Pack | Upstream source page | License | Size (bytes) |
|---|---|---|---|---|---:|
| `assets/models/nature/tree_common_1.glb` | `CommonTree_1.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 158,708 |
| `assets/models/nature/tree_common_2.glb` | `CommonTree_2.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 162,108 |
| `assets/models/nature/tree_common_3.glb` | `CommonTree_3.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 89,340 |
| `assets/models/nature/tree_birch_1.glb` | `BirchTree_1.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 98,204 |
| `assets/models/nature/tree_willow_1.glb` | `Willow_1.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 109,088 |
| `assets/models/nature/palm_1.glb` | `PalmTree_1.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 100,824 |
| `assets/models/nature/palm_2.glb` | `PalmTree_2.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 71,184 |
| `assets/models/nature/palm_3.glb` | `PalmTree_3.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 88,128 |
| `assets/models/nature/bush_1.glb` | `Bush_1.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 21,348 |
| `assets/models/nature/bush_2.glb` | `Bush_2.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 16,100 |
| `assets/models/nature/bush_berries_1.glb` | `BushBerries_1.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 50,896 |
| `assets/models/nature/rock_1.glb` | `Rock_1.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 5,516 |
| `assets/models/nature/rock_2.glb` | `Rock_2.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 6,100 |
| `assets/models/nature/rock_3.glb` | `Rock_3.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 5,812 |
| `assets/models/nature/grass_short.glb` | `Grass_Short.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 12,656 |
| `assets/models/nature/grass_blade.glb` | `Grass_2.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 12,636 |
| `assets/models/nature/wildflowers.glb` | `Flowers.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 26,560 |
| `assets/models/nature/fern.glb` | `Plant_1.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 18,416 |
| `assets/models/nature/lilypad.glb` | `Lilypad.glb` | Ultimate Nature Pack | <https://quaternius.com/packs/ultimatenature.html> | CC0-1.0 | 23,784 |
| `assets/models/village/cottage_house_1.glb` | `House_1.glb` | Medieval Village Pack | <https://quaternius.com/packs/medievalvillage.html> | CC0-1.0 | 410,268 |
| `assets/models/pier/dock_long.glb` | `Dock_Long.glb` | Animated Cute Fish Pack | <https://quaternius.com/packs/cutefish.html> | CC0-1.0 | 93,012 |
| `assets/models/boats/rowboat.glb` | `Boat.glb` | Animated Cute Fish Pack | <https://quaternius.com/packs/cutefish.html> | CC0-1.0 | 13,720 |

Mirror URL pattern for every row:
`https://raw.githubusercontent.com/trebeljahr/quaternius-showcase/HEAD/public/glb/<pack>/<original file>`

## Runtime material tweaks

Models are recolored in-engine only (no file edits): cottage roof re-tinted to warm terracotta shingles, cream plaster, glowing warm window panes; coastal rocks re-tinted to warm terracotta; foliage re-tinted to lush sunlit greens. Geometry and UVs are original Quaternius assets.

## Other dependencies

- **Three.js r180 (0.180.0)** — MIT License, loaded via jsDelivr import map (`three` and `three/addons/`).
- **Cloudflare Workers / Durable Objects / Workers Assets** — runtime hosting (Workers Free plan).
- All procedural geometry (lighthouse, benches, garden bed, cat, gulls, butterflies, clouds, sky dome, water shader, grass tufts placement) is original code in this repository.
- Avatar, UI, audio (Web Audio synthesis) are original code — no paid packs, no Nintendo/Animal Crossing rips.
