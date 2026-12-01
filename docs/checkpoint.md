# Release checkpoint

**Working branch** — `feat/orbital-sandbox`. The first playable commit is `f6914d4`. The sky, camera and timeline redesign landed in `f1e798e`.

**Working now** — A 360° photographic Milky Way frames the running three-body preset. The camera can orbit, pan, zoom, fly to a sunlit close-up or return Home. Following a body shows neighboring trails and launch previews relative to it. The reference menu also offers world-space trails. Normal playback advances two days per second. History pauses and opens a stationary ruler for scrubbing and branching.

**Verified** — Ten numerical and history tests cover integration, conservation, replay, aligned body-relative trails and moving-reference forecasts. Eight Chromium scenarios cover the full desktop and emulated-touch loop, camera references, selecting and aiming another body, gesture audio, responsive controls and the stationary timeline. [Results and screenshots](verification.md)

**Next** — Inspect overlapping inner planets in the Solar System, then test aim handles at extreme camera zoom and near edge-on viewpoints. Check the foreground brightness and trail contrast in the busiest part of the Milky Way. Recheck touch, rewind and the release ZIP after each publication. [Hosted sandbox](https://orbital-space-sim-71f74d9.patientpearl4.chatgpt.site) · [Static ZIP](../release/orbital-static.zip) · [Deployment](deployment.md)
