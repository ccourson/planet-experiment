# Validation — v0.1.4
- Previous v0.1.1 physical hardware baseline (Chris): Chromebook 60 FPS, Windows LAN client 200 FPS, ChromeOS port forwarding working; Node.js 18.20.4 tests passed. v0.1.2 and v0.1.3 were accepted on Chris's setup.
- v0.1.4: all 16 automated tests passed on Node.js 24.24.0, including all previous flight and multiplayer cases plus deterministic world parity, stale input and transform rejection, and the actual worker entry tested via Node worker_threads messaging adapter.
- Static build generated successfully. Actual headless Chromium WebGL smoke with Python static HTTP server at /planet-experiment/: menu, disabled multiplayer option, single-player worker, HUD, pointer lock and jetpack ascent passed. No WebSocket connections or requests outside the static host.
- Actual Chromium smoke on Node edition: multiplayer, return to menu, single-player, return to menu, new multiplayer session (new player ID) passed. No browser page errors.
- GitHub Pages workflow supplied but not executed on GitHub; physical Chromebook/Windows playtesting and performance for this release remain to be checked.
