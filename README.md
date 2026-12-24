# Planet Experiment — v0.2.2 Placement Input Fix

A browser-based space sandbox prototype with single-player and multiplayer modes. Both modes share the same authoritative world simulation, with two planets, radial gravity, assisted flight and six movable cargo cubes. Pick up, transport, drop, rotate and place objects without changing the flight controls.

## 1. Chromebook setup (development or multiplayer)

Players using the published browser demo do not need to install Node.js, npm or any other game software. The following steps are only for development or running a multiplayer server.

Use the ChromeOS Linux development environment (Terminal / penguin). Extract this ZIP into your Linux files or copy the extracted folder into your Linux home directory.

Install Node.js 20 or newer and npm if they are not installed. You can try your Linux distribution's packages:

```sh
sudo apt update
sudo apt install nodejs npm
node --version
npm --version
```

If the packaged Node.js version is older than 20, install a current Node.js release for Linux from https://nodejs.org/ before continuing.

From Terminal:

```sh
cd ~/planet-experiment
npm ci
npm test
npm start
```

Adjust the cd path if you extracted the folder elsewhere. npm ci downloads the exact locked PlayCanvas and ws dependencies once. Afterwards the game runs locally without Internet access or any CDN. Keep the terminal running. Open **http://localhost:8000** in Chrome.

The launch screen offers Single-player (local browser worker) and Multiplayer (shared Node.js world). Click a mode then click the scene to capture the mouse. Escape releases the pointer; click Menu to end the current session and choose again. Every single-player tab has its own private world, and switching modes or refreshing starts a fresh session. No saved games or persistent world state yet.

## 2. Two browser windows

1. Open http://localhost:8000 in two Chrome windows (or one regular and one incognito).
2. Select Multiplayer in both windows. Both HUDs should show CONNECTED, different player IDs, and Players online = 2.
3. The second player spawns about four metres behind the first, facing the first. The white geometric astronaut should be visible ahead.
4. Click the game in one window, move with WASD and toggle J. Click the other window to observe the first player's movements. Escape releases the mouse.
5. Press F3 to hide/show the HUD. R returns your own character to its spawn; it does not reset others.
6. Close one window and confirm the other shows one player online.
7. Stop the server with Ctrl+C. HUD should show disconnected; restart npm start and click Reconnect or reload.

Each connection gets a new ID. Refreshing or reconnecting spawns a new player, not a persistent account.

## 3. Static single-player edition

Build the static distribution:

```sh
npm run build
python3 -m http.server 8080 --directory dist
```

Open http://localhost:8080 and choose Single-player. The generated dist/ folder contains the engine, its license, scripts, styles and worker; no Node.js server, CDN or WebSocket is needed at play time. Use any static HTTP(S) host, including a project subdirectory. Opening index.html directly with file:// is not supported (ES modules and module workers require an HTTP origin).

The static build intentionally disables Multiplayer. Run npm start or visit a separately hosted Node.js edition to join a shared universe. This avoids cross-origin WebSocket and mixed-content problems. Browser caching/PWA installation and persistent save games are not yet implemented.

### Publish via GitHub Pages

1. Push the update to dev, test, then merge to main and tag v0.2.2.
2. On GitHub open the repository **Settings > Pages**; set **Build and deployment > Source** to **GitHub Actions**.
3. Open **Actions > Publish browser demo > Run workflow** and choose main if the first deployment did not automatically run. The included workflow installs locked dependencies with Node.js 24, runs tests, builds dist/ and deploys only from main.
4. The expected project URL is https://ccourson.github.io/planet-experiment/ (assuming the repository is public and has that name). Link the published URL from ChrisBot Labs.

Alternatively upload the contents of dist/ to any ordinary static web host. Keep the folder structure, including transport/ and workers/. Do not publish the entire development repository or node_modules.

## 4. LAN connections

Server defaults to 0.0.0.0:8000. On a conventional Linux host, other devices on the same trusted Wi-Fi/LAN can browse http://HOST_LAN_IP:8000 subject to firewall/router rules.

For ChromeOS Linux (Crostini), localhost is normally exposed to ChromeOS automatically. Other devices may need ChromeOS Settings > Developers > Linux development environment > Port forwarding: add TCP port 8000 and enable it. Use the Chromebook's Wi-Fi IP address (from its network details), not the internal Linux VM address. If the LAN cannot reach it, check the forwarding toggle, firewall and Wi-Fi client isolation. Setup labels can differ by ChromeOS version. LAN access was confirmed on a physical Chromebook with a Windows client in v0.1.1.

To bind only to Linux loopback: `HOST=127.0.0.1 npm start`.
To use another port: `PORT=8080 npm start`.

This prototype has no authentication or TLS. Use on a trusted local network only; do not expose port 8000 to the Internet.

## Controls

| Key | Action |
| --- | --- |
| Click scene | Capture pointer |
| Mouse | Yaw and pitch (unrestricted in flight, bounded when walking) |
| WASD | Walk / directional flight |
| Space | Jump / ascend |
| Left Shift | Descend (jetpack) |
| J | Toggle assisted jetpack |
| Q / E | Roll left / right while flying (90°/second) |
| G | Level the flight frame with local gravity (one-shot) |
| F | Pick up the cube you are looking at (within 6 m) |
| X | Drop held cube |
| Left mouse button | Place held cube on valid ground |
| Right mouse button | Rotate placement preview by 90° |
| R | Reset your player (drops held cube) |
| F3 | Toggle diagnostic HUD |
| Esc | Release pointer |

Origin is a 150 m radius planet with gravity 9.81 m/s² and field radius 450 m. Frontier is a 90 m radius planet with gravity 5 m/s² and field radius 250 m. They share one coordinate system. Use the jetpack to fly toward Frontier, then turn it off to fall toward the surface once in its gravity field. Reset if lost.

Flight mode uses the character's full orthonormal forward/up/right frame, fixed in world space until steered. Mouse yaw and pitch rotate around the current local axes, allowing full loops and inverted flight without Euler angle singularities. Hold Q or E to roll at 90 degrees/second; W/S, A/D, Space/Shift thrust along the forward, right and up axes respectively. Roll does not change the forward direction. It is ignored while walking.

The jetpack still cancels gravity and brakes when thrust is released. Press G inside a gravity field to level the full frame relative to the planet (up to 120 degrees/second); when alignment completes, the orientation is fixed again. Manual roll cancels a pending alignment. Turning off the jetpack restores radial gravity immediately while gradually leveling the frame; walking pitch becomes bounded again. G and jetpack-off level the frame, which can also change the view's pitch. No alignment is possible outside a gravity field.

The HUD reports INERTIAL, ALIGNING, GRAVITY ALIGNED or FREE SPACE. Gravity is the field strength, not the acceleration applied with the jetpack enabled. Local up is the rendered camera up vector; pitch and signed roll are relative to radial up inside a gravity field or world +Y outside it. Roll is undefined when looking along that reference axis (displayed as a dash). These angles are diagnostics, not Euler state. The server maintains the authoritative orthonormal basis; PlayCanvas uses quaternions to visually interpolate player orientation.

## Object interaction

1. Start a session and look slightly down. Three blue cargo cubes are nearby on Origin; three more are on Frontier.
2. Move the crosshair over one, within 6 metres. The interaction hint shows its ID and F to pick up.
3. Press F. The cube moves with your character, including when walking, rolling or flying across space. You can hold one at a time.
4. Look at the planetary surface within 8 metres. A green ghost marks valid placement; red means blocked. Right-click rotates the preview by 90 degrees relative to the orientation at pickup. Pickup preserves the cube’s visible attitude; it follows the camera frame while held. The placement preview preserves the previous world heading, adapting it to the surface normal, independently of the direction you look. A placed cube keeps its new heading on subsequent pickup and placement. The HUD’s Added rotation is the adjustment for the current placement, not the absolute heading. Right-click never places or releases the held cube. Only an unmodified left-button press places it, aligned with the surface. The first click captures the pointer without placing cargo.
5. Press F again to retrieve the placed cube. X drops it freely, inheriting your velocity; gravity pulls it to a planet and surface friction brings it to rest. In free space it drifts.
6. In multiplayer, try placing a cube near a second player, then let that player pick it up. A cube cannot be held by two players. Resetting or disconnecting releases carried cargo without deleting it.

The diagnostic panel tracks the world object count, held object ID, looked-at or held cube, state, mass, position, velocity and placement rotation. The cube's 10 kg mass is metadata for future inventory and production systems. Each cube is one metre on a side. Placement and pickup are validated against the authoritative simulation, including reach, obstruction by the planet or another cube, and conservative clearance from other cubes and players for placement. Preview feedback is local and approximate; the authority has the final say.

## Architecture

```
Single-player browser --- postMessage --- Web Worker ---- private world
                                             |
                                      world.js + simulation.js + objects.js
                                             |
Multiplayer browsers ----- WebSockets --- Node server ---- shared world

Both modes: 30 Hz snapshots, 120 Hz physics substeps.
```

- world.js: shared authoritative world, player and object registry, IDs, spawning, validated inputs, stale-input timeout and fixed-step clock.
- objects.js: deterministic cargo, oriented-box targeting, ownership, held poses, surface placement and dropped-object physics.
- server.js: static HTTP allowlist, WebSocket connections, heartbeat, rate limiting; delegates simulation to world.js.
- workers/simulation-worker.js: runs the same world.js in one private browser worker.
- transport/local.js and transport/websocket.js: common send/close/message interface for the two hosts.
- deployment.js: enables multiplayer in the Node-hosted edition; static build generates a single-player-only configuration.
- scripts/build-static.js: copies browser-only modules and PlayCanvas into dist/.
- .github/workflows/pages.yml: tests, builds and publishes main to GitHub Pages.
- simulation.js: pure vector math, planet definitions, radial gravity, position/velocity integration, sphere collision and assisted flight.
- pointer-controls.js: separate pointer capture, secondary-button rotation and primary-button placement.
- main.js: PlayCanvas rendering, primitive scenery and remote astronauts, controls, interpolated positions, responsive local camera aim, object meshes, placement preview, look-at targeting and HUD.
- index.html / style.css: canvas and diagnostics, including reconnect control.
- test/multiplayer.test.js: simulation checks and real WebSocket integration test using two separate clients.
- test/flight.test.js: straight-flight, alignment, gravity, antipode and walking regressions.
- test/objects.test.js: ownership, reach, planet occlusion, placement, rotation, drops, interplanetary cargo and disconnect release.
- test/world.test.js: deterministic shared-world parity, input validation, worker protocol and independent sessions.
- test/rotation.test.js: full local-axis rotations, directional thrust, roll, alignment and mode transitions.
- package.json / package-lock.json: locked dependencies.

Protocol (message objects; JSON over WebSockets, structured clone over worker messaging): authority sends welcome (id, tickRate) then snapshots (tick, tickRate, uptime, players, objects). Each player carries server-owned position, velocity, up, forward, pitch, jet, aligning, grounded, gravity source, acceleration, and last acknowledged input sequence, heldObject, placementTurns and objectMessage. Objects carry unique IDs, position, velocity, up, forward, mass, holder and state (resting, held, placed or free). Held objects also carry a grip basis and the placement reference attitude, derived exclusively by the authority. Clients send input (seq, keys, yaw, pitch, toggleJet, alignGravity, reset, action), never transforms. Action is one of pick, drop, rotate or place; the world derives object selection and placement from the player pose. Ping/pong reports round-trip time in multiplayer; local mode is labeled LOCAL in the HUD. The client smooths authoritative positions and applies unacknowledged look deltas to the camera; it does not advance physical state. Server tick rate shown in HUD is the configured target, not measured CPU throughput.

HUD altitude is measured from feet to nearest spherical surface even outside gravity. Looking-at uses bounding-sphere approximations and includes remote players, planets and ore deposits; it is display-only. Position/velocity and gameplay flags are server state.

## Automated tests

```sh
npm test
```

Uses Node's built-in test runner, starts an ephemeral localhost server, and checks both gravity and landing, leaving a gravity field, HTTP assets, unique IDs, spawn separation, movement observed by another client, rejection of client-supplied transforms (ignored), jetpack, resets, ping/pong and disconnect cleanup. Flight regression tests also check straight thrust across a gravity boundary, one-shot G alignment, gradual landing alignment, antipodal alignment and preservation of walking. Rotation tests verify opposite rolls, full pitch loops, orthonormality, six-axis thrust, walking limits and alignment. The multiplayer tests confirm that both clients receive the same authoritative roll basis and shared object state during pickup, transfer, placement and disconnect. Object tests verify gravity, free drift, ownership, blocked placement, rotation and flight carrying a cube between planets. The worker protocol test also verifies pickup and release. You do not need to start the game server before running tests.

## Deliberate limitations

- Prototype only; no account system, persistence, inventory, mining, crafting, ship construction or general object/player collisions.
- Six shared cargo cubes per world. Placed cubes attach to the spherical surface; no building grid, stacking, attachments, ore mining, or cube-to-cube/ore/player collision response. Decorative ore is not interactive. Objects and players reset when the world restarts; no inventory UI or persistence yet.
- Simple finite constant-strength gravity fields, simplified spherical collisions, assisted flight cancels gravity.
- Max 32 simultaneous clients is a guardrail, not a tested capacity. Local/LAN prototype, not production-hardened. No client-side movement prediction beyond camera look; high-latency movement will feel delayed.
- Both worlds run in memory; restarting either resets it and its player IDs. Browser background tabs may throttle or suspend their workers and timers.
- F3 may be intercepted by ChromeOS depending on function-key settings.
