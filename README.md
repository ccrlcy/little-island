# LITTLE ISLAND — Prototype 01

A browser-first, mobile-friendly 3D social-world prototype.

## Current build
- Three.js WebGL scene
- Small island with water, sand, grass, trees, flowers, cottage, rocks and pier
- Third-person avatar
- Keyboard movement (WASD / arrow keys)
- Drag-to-orbit camera
- Mobile virtual joystick and touch-drag camera
- Responsive intro and HUD

## Run
This is a static ES-module project. Serve the `little-island` folder over HTTP (not `file://`), for example:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080` from a desktop or mobile device on the same network.

Three.js is loaded from jsDelivr via an import map. No backend, account system, multiplayer, persistence, monetization, or production asset pipeline is included yet.

## Next milestones
1. Improve terrain and avatar animations; add collision and interaction zones.
2. Add fishing and collectible loop.
3. Add guest identity and persistence.
4. Add real-time multiplayer after the core loop is validated.

## Status
Stage 1 (stabilization), Stage 2 (fishing + codex), Stage 3 (foraging, bag, local save) implemented. Controls: WASD move, drag look, Space jump, E interact, I bag, C codex, Q wave. See PROJECT_HANDOFF.md.

## Multiplayer Dev (Phase 4-1)
Run with Cloudflare Workers + Durable Objects locally:
```bash
npm install
npm run dev
```
Then open `http://localhost:8787` (or `?offline=1` for solo mode). Static `python3 -m http.server 8080` also works in solo mode.
