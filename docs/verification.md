# Release verification

Checked on 1 December 2026 with Node.js 24.22.3, Vite 7.3.8, Playwright 1.65.1, and Chromium 156.0.8078.79. Thirteen numerical placement, physics, history and reference-frame tests passed. All thirteen Chromium scenarios passed on the production build and again on the extracted ZIP served from a plain static server under `/space-sim/`.

## Orbital accuracy

The two-body preset starts in a circular barycentric orbit with a separation of 1 AU and masses of 1 and 0.0000030035 solar masses. For separation `r`, the analytical period is `2π√(r³ / (G(M + m)))`. The test used the production integrator's 0.25-day step and a final fractional step to compare positions at exactly one period.

| Measurement | Result |
| --- | ---: |
| Analytical period | 365.256349803 days |
| Largest separation error during one orbit | 0.00000924723 AU |
| Relative-position error at one full period | 0.0000387350 AU |
| Peak relative specific-energy error over 20 orbits | 8.55 × 10⁻¹¹ |

The numerical suite also checked collision mass and linear momentum, a fast body crossing another in one tick, trajectory prediction against the real integration path, ring-buffer rollover, exact replay, alternate futures, same-day edits, and trail restoration after a position change.

Neptune’s earliest displayed position is 58,720 simulated days before the opening frame. Its trail covers 348.99° measured by unwrapping successive orbital angles. A sampled Neptune position exactly matched a separate backward integration of the same initial bodies. A second test compared a short rolling history against a much longer buffer through repeated evictions, edits, seeking and branching. The displayed trails agreed exactly, including the trail break after moving a body.

For the moving-frame check, both bodies received the same three-dimensional velocity boost. The predicted endpoint relative to the moving star matched direct integration within 10⁻¹³ AU per axis. A separate test checked historical interpolation, duplicate timestamps, missing reference history and preservation of the source samples.

## Browser results

| Player action | Observed result |
| --- | --- |
| Open a fresh profile | The running preset displayed three labeled bodies and their existing paths. The day counter advanced. Clicking the star opened its inspector. |
| Aim a body | Dragging Pelagos's handle showed a dashed worker-predicted path and speed in AU/day. Releasing changed its velocity and continued playback. |
| Add during playback | Pressing in the viewport, dragging, and releasing created a fourth body. The running indicator stayed active. |
| Place near the horizon | With the desktop camera 12.8° above the orbital plane, the old upper-screen drag missed completely. A nearby tap landed 24.53 AU from the system center. The new drag showed a height guide and forecast, then launched a fourth planet 2.20 AU from the center. The same tap landed 1.69 AU away. At phone width the camera starts farther back to fit the system. A touch drag and tap landed 5.01 and 3.36 AU from the center. |
| Change time | With time paused to isolate the operation, 0.25×, 4×, and 16× preserved every velocity component exactly. Single-step advanced 0.25 days. At 16×, the worker acknowledged Pause in 52 ms on the production build and 56 ms on the extracted archive. |
| Review time | The live day display showed integers with the ruler hidden. The measured 1× rate stayed within 1.35–2.65 simulated days per second around the two-day target. Opening History paused, kept the endpoints fixed and exposed quarter-day keyboard scrubbing. |
| Move the camera | Selecting Pelagos as the reference kept it centered while Ember was edited. Close-up filled over 28% of the shorter viewport dimension with the selected planet. Dragging in Pan released the reference, zoom controls changed magnification and Home restored 1× at the system center. Rewinding before the tracked fourth body existed restored the system-center reference. |
| Aim at maximum zoom | On Earth in the Solar System, zooming beyond 1,600× kept the velocity handle inside the viewport. The edge indicator stayed draggable, displayed a worker forecast and applied the edited velocity. Home returned to 1×. |
| Aim from another frame | While tracking Pelagos, dragging to aim Ember produced a worker preview relative to Pelagos. Cancelling preserved every body’s state. The reference menu switched between body-relative and world-space trails while paused. |
| Rewind and branch | Scrubbing back removed the fourth body. Scrubbing forward restored the exact original bodies and velocities. Returning to the start and setting Pelagos's X velocity to 0.029125 AU/day replaced the future and produced a different trajectory. |
| Build from scratch and collide | A blank canvas accepted a star, exact mass and 3D component edits, and a planet at the same location. The merger combined their mass, flashed, displayed their names, and emitted one collision event. Rewind restored the pre-impact mass. |
| Inspect the other presets | Two-body loaded two bodies. Solar System loaded the Sun and eight planets. Following Neptune brought its selection ring within three CSS pixels of the center of the viewport, including when its label moved to the opposite side. Labels, trails, zoom, fit, and the top-down view responded. |
| Explore the inner Solar System | A tap framed the Sun, Mercury, Venus, Earth and Mars. All five labels passed pointer hit-testing on desktop and phone. Earth's label opened its inspector and Close-up showed the Blue Marble surface. Whole system restored the barycenter and 1×. Flying between regions while paused preserved every body, the date and the history length. |
| Use audio | The context opened on the first gesture. Placement, launch, and collision created distinct one-shots. Muted placement was silent. Advancing frames at 16× produced no extra tones. Touch-set volume and mute survived reload. |

## First-use and touch checks

The first-use walkthrough ran in fresh browser profiles. On desktop, the viewport hint, body labels, and visible Add body control led into editing and placement. On a phone, the visible Add body button and “Tap a body to edit” hint exposed the same controls. The phone also showed how to pinch to zoom and identified Orbit, Pan and Home directly on the camera dock. The Guide explained aiming and branching.

At 390 × 844 CSS pixels with a 2× pixel ratio, Chromium touch emulation completed a handle drag, a drag-launch, changing camera reference, touch zoom buttons, one-finger camera rotation, two-finger pinch zoom, opening History, timeline scrubbing, rewind, alternate placement, and audio adjustment. Additional layout checks kept transport, speed, and audio controls on screen at 320 × 568, 768 × 1024, and 844 × 390. The evidence covers automated walkthroughs and emulated touch.

[Desktop opening scene](media/desktop.png) · [Touch opening scene](media/touch.png) · [Pelagos close-up](media/closeup.webp) · [Velocity aiming](media/aiming.png) · [Paused history](media/history.webp)

In the earlier Solar System overview, only five labels were readable on desktop and three on a 390-pixel-wide phone. With the new framing, the full overview shows the planets’ fading outer paths, and Inner planets brings the four rocky worlds into tapping range. Neptune’s overview label also fits fully inside the phone screen. The opening fictional three-body system makes no request for the Earth texture. [Whole Solar System](media/solar-whole.webp) · [Inner planets](media/solar-inner.webp) · [Phone view](media/solar-touch.webp) · [Earth close-up](media/earth.webp)

For the near-horizon placement check, the mouse and touch gestures started 10% down from the top of the viewport. Both kept the elevation readout on screen, showed a worker forecast, and released at positive elevation. The orbital-speed check also covered placements directly above and below a moving attractor. [Desktop placement](media/placement.webp) · [Touch placement](media/placement-touch.webp)

## Hosted verification

Version 6 publishes working-branch commit `1889595`. Authenticated requests returned all 21 release files byte for byte, totaling 3,087,142 bytes. Site access lists one owner, zero groups and zero external visitors.

A fresh desktop Chromium session aimed Pelagos, launched a fourth planet during playback, selected 16×, opened History, rewound, and set a new X velocity of 0.02614 AU/day. The old future ended at day zero, and single-step advanced to day 0.25. In the Solar System, Inner planets exposed all five terrestrial-region labels. Earth’s label opened its inspector and its image loaded. At greater than 1,600×, the velocity handle still accepted a drag. Home returned to 1×.

A second hosted session used touch emulation at 390 × 844. Neptune’s overview label fit entirely on the screen. Tapping Inner planets exposed the Sun, Mercury, Venus, Earth and Mars, and tapping the moving Earth label opened its inspector. Whole system restored 1×. The phone also exercised zoom, Home and mute. Two more fresh sessions tilted the camera nearly level and launched a body through the upper sky. The hosted desktop launch landed 2.202 AU from the center at +1.887 AU elevation. The hosted phone launch landed 5.006 AU away at +4.793 AU elevation. All four sessions completed without application errors and loaded thirteen distinct same-origin resources. [Play the hosted sandbox](https://orbital-space-sim-71f74d9.patientpearl4.chatgpt.site)

## Release contents

The archive contains 21 files and is 2,508,841 bytes. Each extracted file matched the production directory byte for byte. The browser checks observed one simulation worker on startup, zero application errors, and zero third-party HTTP requests.

`SHA-256  70a939b8c6f38d3733e043372e40a0f296427d874c218fb4ff46923f8ec83e83`

[Deployment instructions](deployment.md) · [Sound measurements](audio.md)
