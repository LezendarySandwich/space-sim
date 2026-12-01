# Release checkpoint

**Working branch** — `feat/orbital-sandbox`. The first playable commit is `f6914d4`. The sky, camera and timeline redesign landed in `f1e798e`. Moving reference frames landed in `5d79433`. Hosted version 4 serves the high-zoom control fix from `8f75210`.

**Working now** — A 360° photographic Milky Way frames the running three-body preset. The camera can orbit, pan, zoom, fly to a sunlit close-up or return Home. Following a body shows neighboring trails and launch previews relative to it. The reference menu also offers world-space trails. At maximum Solar System magnification, the velocity handle pins to the viewport edge. Normal playback advances two days per second. History pauses and opens a stationary ruler for scrubbing and branching.

**Verified** — Ten numerical and history tests and nine Chromium scenarios passed. The authenticated hosted build also completed the desktop edit, launch, fast-forward and branch loop. Touch emulation on the live site covered zoom, Home and audio controls. [Results and screenshots](verification.md)

**Next** — Inspect overlapping inner planets in the Solar System and placement near edge-on viewpoints. Check the foreground brightness and trail contrast in the busiest part of the Milky Way. Recheck touch, rewind and the release ZIP after each publication. [Hosted sandbox](https://orbital-space-sim-71f74d9.patientpearl4.chatgpt.site) · [Static ZIP](../release/orbital-static.zip) · [Deployment](deployment.md)
