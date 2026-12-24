# Validation — v0.2.2
- All 26 automated tests passed on Node.js 24.24.0. New pointer handler regressions verify that pointer capture is not placement, right-button rotation and subsequent click events never place, and only an unmodified exclusive primary-button press places.
- Static headless Chromium WebGL smoke passed five secondary presses (90/180/270/0/90 degrees), including extra right- and primary-looking click events; the cargo remained held each time. A separate primary press placed it, and pickup/replacement/drop still worked. Browser mouse events were dispatched for deterministic testing. No external requests, WebSockets or page errors. Physical Chromebook and Windows mouse/touchpad testing remains to be checked.
- No new npm dependencies or changes to authoritative object physics.

# Validation — v0.2.1
- All 24 automated tests passed on Node.js 24.24.0, including regressions for pickup attitude, 90-degree placement, repeated placement by a different player/viewpoint, camera-relative carry under roll, and drop retaining carried attitude.
- Static build and headless Chromium smoke passed: pointer lock, pickup, preview rotation, placement, re-pick, unrotated re-placement, retrieval and drop. Deterministic mouse events were dispatched for the headless test; physical input feel remains to be verified. No external requests, WebSocket connections or browser page errors.
- Orientation changes run in the shared world and presentation uses the same math. No new dependencies or changes to movement.

# Validation — v0.2.0
- Previous physical hardware baseline (Chris): Chromebook 60 FPS, Windows LAN client 200 FPS, ChromeOS port forwarding working. v0.1.2–v0.1.4 accepted on Chris's setup.
- All 22 automated tests passed on Node.js 24.24.0: existing gravity, flight, rotation, shared world, worker and networking regressions plus object ray targeting, range, ownership, obstruction, placement/rotation, cross-planet cargo transfer, drop dynamics and disconnect release.
- Two real WebSocket connections independently saw pickup, denied competing acquisition, placement, second-player pickup and disconnect release. The worker entry protocol test also picked up and released cargo.
- Static build succeeded. Headless Chromium WebGL smoke on a Python HTTP server at /planet-experiment/: pointer lock, look/pick, held-cube display, green placement ghost, 90-degree rotation, placement, retrieval, drop and object HUD verified. Browser mouse movement/button events were dispatched for deterministic pointer-lock testing; no page errors, WebSocket connections or external requests.
- Physical Chromebook/Windows input feel, LAN visuals and frame rates for v0.2.0 remain to be checked. GitHub Pages workflow unchanged.
