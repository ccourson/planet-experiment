# Planet Experiment — v0.1.3 Six Degrees of Freedom

A locally hosted, browser-based space sandbox prototype. This release adds unrestricted three-axis flight rotation while retaining the two planets, radial gravity, first-person controls, assisted jetpack, decorative mineral deposits and diagnostic HUD.

## 1. Chromebook setup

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

## 2. Two browser windows

1. Open http://localhost:8000 in two Chrome windows (or one regular and one incognito).
2. Both HUDs should show CONNECTED, different player IDs, and Players online = 2.
3. The second player spawns about four metres behind the first, facing the first. The white geometric astronaut should be visible ahead.
4. Click the game in one window, move with WASD and toggle J. Click the other window to observe the first player's movements. Escape releases the mouse.
5. Press F3 to hide/show the HUD. R returns your own character to its spawn; it does not reset others.
6. Close one window and confirm the other shows one player online.
7. Stop the server with Ctrl+C. HUD should show disconnected; restart npm start and click Reconnect or reload.

Each connection gets a new ID. Refreshing or reconnecting spawns a new player, not a persistent account.

## 3. LAN connections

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
| R | Reset your player |
| F3 | Toggle diagnostic HUD |
| Esc | Release pointer |

Origin is a 150 m radius planet with gravity 9.81 m/s² and field radius 450 m. Frontier is a 90 m radius planet with gravity 5 m/s² and field radius 250 m. They share one coordinate system. Use the jetpack to fly toward Frontier, then turn it off to fall toward the surface once in its gravity field. Reset if lost.

Flight mode uses the character's full orthonormal forward/up/right frame, fixed in world space until steered. Mouse yaw and pitch rotate around the current local axes, allowing full loops and inverted flight without Euler angle singularities. Hold Q or E to roll at 90 degrees/second; W/S, A/D, Space/Shift thrust along the forward, right and up axes respectively. Roll does not change the forward direction. It is ignored while walking.

The jetpack still cancels gravity and brakes when thrust is released. Press G inside a gravity field to level the full frame relative to the planet (up to 120 degrees/second); when alignment completes, the orientation is fixed again. Manual roll cancels a pending alignment. Turning off the jetpack restores radial gravity immediately while gradually leveling the frame; walking pitch becomes bounded again. G and jetpack-off level the frame, which can also change the view's pitch. No alignment is possible outside a gravity field.

The HUD reports INERTIAL, ALIGNING, GRAVITY ALIGNED or FREE SPACE. Gravity is the field strength, not the acceleration applied with the jetpack enabled. Local up is the rendered camera up vector; pitch and signed roll are relative to radial up inside a gravity field or world +Y outside it. Roll is undefined when looking along that reference axis (displayed as a dash). These angles are diagnostics, not Euler state. The server maintains the authoritative orthonormal basis; PlayCanvas uses quaternions to visually interpolate player orientation.

## Architecture

```
Browser A ---- WebSocket /game ----+
                                    | Node.js server (HTTP + ws)
Browser B ---- WebSocket /game ----+    simulation.js (120 Hz substeps)
                                    |    30 Hz input/state synchronization
                                    +    one shared in-memory world
```

- server.js: static HTTP allowlist, WebSocket protocol, unique IDs, spawning, heartbeat, input validation, stale-input timeout, authoritative simulation.
- simulation.js: pure vector math, planet definitions, radial gravity, position/velocity integration, sphere collision and assisted flight.
- main.js: PlayCanvas rendering, primitive scenery and remote astronauts, controls, interpolated positions, responsive local camera aim, approximate look-at targeting and HUD.
- index.html / style.css: canvas and diagnostics, including reconnect control.
- test/multiplayer.test.js: simulation checks and real WebSocket integration test using two separate clients.
- test/flight.test.js: straight-flight, alignment, gravity, antipode and walking regressions.
- test/rotation.test.js: full local-axis rotations, directional thrust, roll, alignment and mode transitions.
- package.json / package-lock.json: locked dependencies.

Protocol (JSON): server sends welcome (id, tickRate) then snapshots (tick, tickRate, uptime, players). Each player carries server-owned position, velocity, up, forward, pitch, jet, aligning, grounded, gravity source, acceleration, and last acknowledged input sequence. Clients send input (seq, keys, yaw, pitch, toggleJet, alignGravity, reset), never transforms. Ping/pong reports round-trip time. The client smooths authoritative positions and applies unacknowledged look deltas to the camera; it does not advance physical state. Server tick rate shown in HUD is the configured target, not measured CPU throughput.

HUD altitude is measured from feet to nearest spherical surface even outside gravity. Looking-at uses bounding-sphere approximations and includes remote players, planets and ore deposits; it is display-only. Position/velocity and gameplay flags are server state.

## Automated tests

```sh
npm test
```

Uses Node's built-in test runner, starts an ephemeral localhost server, and checks both gravity and landing, leaving a gravity field, HTTP assets, unique IDs, spawn separation, movement observed by another client, rejection of client-supplied transforms (ignored), jetpack, resets, ping/pong and disconnect cleanup. Flight regression tests also check straight thrust across a gravity boundary, one-shot G alignment, gradual landing alignment, antipodal alignment and preservation of walking. Rotation tests verify opposite rolls, full pitch loops, orthonormality, six-axis thrust, walking limits and alignment. The multiplayer test also confirms that both clients receive the same authoritative roll basis. You do not need to start the game server before running tests.

## Deliberate limitations

- Prototype only; no account system, persistence, inventory, mining, crafting, ship construction or object/player collisions.
- Static planet definitions and deterministic decorative ore render the same in each browser; editable shared object state is not yet implemented.
- Simple finite constant-strength gravity fields, simplified spherical collisions, assisted flight cancels gravity.
- Max 32 simultaneous clients is a guardrail, not a tested capacity. Local/LAN prototype, not production-hardened. No client-side movement prediction beyond camera look; high-latency movement will feel delayed.
- The server runs in memory; restarting it resets the universe and player IDs.
- F3 may be intercepted by ChromeOS depending on function-key settings.
