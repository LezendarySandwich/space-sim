# Release checkpoint

**Working branch** — `feat/orbital-sandbox`. The first playable commit is `f6914d4`. The camera and timeline redesign landed in `f1e798e`, moving reference frames in `5d79433`, and the high-zoom velocity handle in `8f75210`. Owner-only hosted version 5 serves the Solar System update from `7a4a276`.

**Working now** — The sandbox opens on a running three-body system against the Milky Way. History pauses on a stationary ruler and supports branching. The Solar System opens with long computed orbit trails. Inner planets follows the Sun and fits the four rocky worlds, whose labels move into free screen space. Earth’s close-up shows NASA’s Blue Marble surface. Whole system and Home return to the barycenter. Near the horizon, a launch follows the screen and a dashed guide shows the new body’s elevation.

**Verified** — Thirteen numerical tests cover orbital accuracy, three-dimensional tap placement, history and reference frames. Desktop and emulated-touch scenarios cover placement near the horizon, fast-forward and branching rewind. Inner planets exposed all five labels at 1440 × 900 and 390 × 844. The hosted site passed the same navigation and branch checks. All 21 served files matched the release ZIP. [Results and screenshots](verification.md)

**Next** — Check how clearly a launch forecast reads across the brightest region of the Milky Way, and how accurately a phone user can scrub a long history to a recent move. Recheck the full loop and release ZIP after each publication. [Hosted sandbox](https://orbital-space-sim-71f74d9.patientpearl4.chatgpt.site) · [Static ZIP](../release/orbital-static.zip) · [Deployment](deployment.md)
