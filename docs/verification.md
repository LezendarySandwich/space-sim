# Release verification

Checked on 1 December 2026 with Node.js 24.22.3, Vite 7.3.8, Playwright 1.65.1, and Chromium 156.0.8078.79. The clean-install run passed eight physics and history tests. All six browser scenarios passed twice on the production build. All six passed again after extracting the release ZIP and serving it with Python's static HTTP server at `/space-sim/`.

## Orbital accuracy

The two-body preset starts in a circular barycentric orbit with a separation of 1 AU and masses of 1 and 0.0000030035 solar masses. For separation `r`, the analytical period is `2π√(r³ / (G(M + m)))`. The test used the production integrator's 0.25-day step and a final fractional step to compare positions at exactly one period.

| Measurement | Result |
| --- | ---: |
| Analytical period | 365.256349803 days |
| Largest separation error during one orbit | 0.00000924723 AU |
| Relative-position error at one full period | 0.0000387350 AU |
| Peak relative specific-energy error over 20 orbits | 8.55 × 10⁻¹¹ |

The numerical suite also checked collision mass and linear momentum, a fast body crossing another in one tick, trajectory prediction against the real integration path, ring-buffer rollover, exact replay, alternate futures, same-day edits, and trail restoration after a position change.

## Browser results

| Player action | Observed result |
| --- | --- |
| Open a fresh profile | The running preset displayed three labeled bodies and their existing paths. The day counter advanced. Clicking the star opened its inspector. |
| Aim a body | Dragging Pelagos's handle showed a dashed worker-predicted path and speed in AU/day. Releasing changed its velocity and continued playback. |
| Add during playback | Pressing in the viewport, dragging, and releasing created a fourth body. The running indicator stayed active. |
| Change time | With time paused to isolate the operation, 0.25×, 4×, and 16× preserved every velocity component exactly. Single-step advanced 0.25 days. At 16×, pause took 31 and 36 ms from the click to the worker acknowledgement in the repeated clean-build runs. The extracted archive measured 31 ms. |
| Rewind and branch | Scrubbing back removed the fourth body. Scrubbing forward restored the exact original bodies and velocities. Returning to the start and setting Pelagos's X velocity to 0.029125 AU/day replaced the future and produced a different trajectory. |
| Build from scratch and collide | A blank canvas accepted a star, exact mass and 3D component edits, and a planet at the same location. The merger combined their mass, flashed, displayed their names, and emitted one collision event. Rewind restored the pre-impact mass. |
| Inspect the other presets | Two-body loaded two bodies. Solar System loaded the Sun and eight planets. Camera follow converged on Neptune. Labels, trails, zoom, fit, and the top-down view responded. |
| Use audio | The context opened on the first gesture. Placement, launch, and collision created distinct one-shots. Muted placement was silent. Advancing frames at 16× produced no extra tones. Touch-set volume and mute survived reload. |

## First-use and touch checks

The first-use walkthrough ran in fresh browser profiles. On desktop, the viewport hint, body labels, and visible Add body control led into editing and placement. On a phone, the visible Add body button and “Tap a body to edit” hint exposed the same controls. The Guide explained velocity aiming and how to branch the timeline.

At 390 × 844 CSS pixels with a 2× pixel ratio, Chromium touch emulation completed a handle drag, a drag-launch, one-finger camera rotation, two-finger pinch zoom, timeline scrubbing, rewind, alternate placement, and audio adjustment. Additional layout checks kept transport, speed, and audio controls on screen at 320 × 568, 768 × 1024, and 844 × 390. The evidence covers automated walkthroughs and emulated touch.

[Desktop opening scene](media/desktop.png) · [Velocity aiming](media/aiming.png) · [Touch opening scene](media/touch.png)

## Release contents

The archive contains 14 files and is 286,886 bytes. Each extracted file matched the tested production directory byte for byte. The browser checks observed one simulation worker on startup, zero application errors, and no third-party HTTP requests.

`SHA-256  5e3be481f99b537b185e9c869163e4e8fa52683739f2472c93899b5ef606b7b4`

[Deployment instructions](deployment.md) · [Sound measurements](audio.md)
