# Release verification

Checked on 1 December 2026 with Node.js 24.22.3, Vite 7.3.8, Playwright 1.65.1, and Chromium 156.0.8078.79. Ten physics, history and reference-frame tests passed. The camera and timeline update has nine Chromium scenarios. The release was checked on the production build and on the extracted ZIP served from a plain static server under `/space-sim/`.

## Orbital accuracy

The two-body preset starts in a circular barycentric orbit with a separation of 1 AU and masses of 1 and 0.0000030035 solar masses. For separation `r`, the analytical period is `2π√(r³ / (G(M + m)))`. The test used the production integrator's 0.25-day step and a final fractional step to compare positions at exactly one period.

| Measurement | Result |
| --- | ---: |
| Analytical period | 365.256349803 days |
| Largest separation error during one orbit | 0.00000924723 AU |
| Relative-position error at one full period | 0.0000387350 AU |
| Peak relative specific-energy error over 20 orbits | 8.55 × 10⁻¹¹ |

The numerical suite also checked collision mass and linear momentum, a fast body crossing another in one tick, trajectory prediction against the real integration path, ring-buffer rollover, exact replay, alternate futures, same-day edits, and trail restoration after a position change.

For the moving-frame check, both bodies received the same three-dimensional velocity boost. The predicted endpoint relative to the moving star matched direct integration within 10⁻¹³ AU per axis. A separate test checked historical interpolation, duplicate timestamps, missing reference history and preservation of the source samples.

## Browser results

| Player action | Observed result |
| --- | --- |
| Open a fresh profile | The running preset displayed three labeled bodies and their existing paths. The day counter advanced. Clicking the star opened its inspector. |
| Aim a body | Dragging Pelagos's handle showed a dashed worker-predicted path and speed in AU/day. Releasing changed its velocity and continued playback. |
| Add during playback | Pressing in the viewport, dragging, and releasing created a fourth body. The running indicator stayed active. |
| Change time | With time paused to isolate the operation, 0.25×, 4×, and 16× preserved every velocity component exactly. Single-step advanced 0.25 days. At 16×, the worker acknowledged Pause in 53 ms on the production build and 50 ms on the extracted archive. |
| Review time | The live day display showed integers with the ruler hidden. The measured 1× rate stayed within 1.35–2.65 simulated days per second around the two-day target. Opening History paused, kept the endpoints fixed and exposed quarter-day keyboard scrubbing. |
| Move the camera | Selecting Pelagos as the reference kept it centered while Ember was edited. Close-up filled over 28% of the shorter viewport dimension with the selected planet. Dragging in Pan released the reference, zoom controls changed magnification and Home restored 1× at the system center. Rewinding before the tracked fourth body existed restored the system-center reference. |
| Aim at maximum zoom | On Earth in the Solar System, zooming beyond 1,600× kept the velocity handle inside the viewport. The edge indicator stayed draggable, displayed a worker forecast and applied the edited velocity. Home returned to 1×. |
| Aim from another frame | While tracking Pelagos, dragging to aim Ember produced a worker preview relative to Pelagos. Cancelling preserved every body’s state. The reference menu switched between body-relative and world-space trails while paused. |
| Rewind and branch | Scrubbing back removed the fourth body. Scrubbing forward restored the exact original bodies and velocities. Returning to the start and setting Pelagos's X velocity to 0.029125 AU/day replaced the future and produced a different trajectory. |
| Build from scratch and collide | A blank canvas accepted a star, exact mass and 3D component edits, and a planet at the same location. The merger combined their mass, flashed, displayed their names, and emitted one collision event. Rewind restored the pre-impact mass. |
| Inspect the other presets | Two-body loaded two bodies. Solar System loaded the Sun and eight planets. Camera follow converged on Neptune. Labels, trails, zoom, fit, and the top-down view responded. |
| Use audio | The context opened on the first gesture. Placement, launch, and collision created distinct one-shots. Muted placement was silent. Advancing frames at 16× produced no extra tones. Touch-set volume and mute survived reload. |

## First-use and touch checks

The first-use walkthrough ran in fresh browser profiles. On desktop, the viewport hint, body labels, and visible Add body control led into editing and placement. On a phone, the visible Add body button and “Tap a body to edit” hint exposed the same controls. The phone also showed how to pinch to zoom and identified Orbit, Pan and Home directly on the camera dock. The Guide explained aiming and branching.

At 390 × 844 CSS pixels with a 2× pixel ratio, Chromium touch emulation completed a handle drag, a drag-launch, changing camera reference, touch zoom buttons, one-finger camera rotation, two-finger pinch zoom, opening History, timeline scrubbing, rewind, alternate placement, and audio adjustment. Additional layout checks kept transport, speed, and audio controls on screen at 320 × 568, 768 × 1024, and 844 × 390. The evidence covers automated walkthroughs and emulated touch.

[Desktop opening scene](media/desktop.png) · [Touch opening scene](media/touch.png) · [Pelagos close-up](media/closeup.webp) · [Velocity aiming](media/aiming.png) · [Paused history](media/history.webp)

## Hosted verification

Version 4 publishes working-branch commit `8f75210`. Authenticated HTTP requests returned the exact tested entry page, main JavaScript, worker, stylesheet, sky photograph and sky credit. Those six files totaled 2,309,224 bytes.

A fresh desktop Chromium session used the hosted files to aim Pelagos, launch a fourth planet during playback, select 16×, open History, rewind to the start and set a different X velocity of 0.02614 AU/day. The old future ended at day zero after the edit. Single-step advanced to day 0.25. Choosing Pelagos as the new reference and opening Close-up also passed. In the hosted Solar System, Earth’s handle remained visible and draggable past 1,600× zoom, and Home restored 1×. At 390 × 844 CSS pixels, a second session with touch emulation exercised the zoom buttons, Home and mute. The two sessions fetched twelve distinct same-origin resources. [Play the hosted sandbox](https://orbital-space-sim-71f74d9.patientpearl4.chatgpt.site)

## Release contents

The archive contains 19 files and is 1,958,099 bytes. Each extracted file matched the tested production directory byte for byte. The browser checks observed one simulation worker on startup, zero application errors, and no third-party HTTP requests.

`SHA-256  b94b586c7e3793efe611ea1182fb49f6a478de485c4e4a5516a42fa8aa95dc93`

[Deployment instructions](deployment.md) · [Sound measurements](audio.md)
