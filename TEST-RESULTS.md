# Validation — v0.1.3
- v0.1.1 real hardware baseline (reported by Chris): Chromebook 60 FPS, Windows LAN client 200 FPS, ChromeOS port forwarding working, multiplayer and walking verified; Node.js 18.20.4 tests passed.
- v0.1.2: all seven automated tests passed. Chris then reported the flight patch worked well and felt nice on his setup.
- v0.1.3: all 13 automated tests passed on Node.js 24.24.0, retaining prior flight, gravity, walking and two-client synchronization coverage. New tests cover opposite Q/E roll, full pitch loops, repeated mixed-axis rotation, six local thrust directions, mode transitions, manual roll cancellation of G, straight forward thrust during roll, and synchronized server-owned roll.
- Actual headless Chromium WebGL browser smoke: loaded the v0.1.3 HUD, connected a second WebSocket client, captured mouse, enabled jetpack, held E, observed changing roll and local up readouts, pressed G and confirmed roll returned within 3 degrees of level. No browser page errors were reported.
- Physical Chromebook/Windows performance and subjective flight feel of this release still need retesting.
