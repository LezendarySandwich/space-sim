# Release verification

Checked on 1 December 2026 with Node.js 24.22.3, Vite 7.3.8, Playwright 1.65.1, and Chromium 156.0.8078.79. Thirteen numerical placement, physics, history and reference-frame tests passed. All sixteen Chromium scenarios passed on the production build and again on the extracted ZIP served under `/space-sim/` on a plain static server. The suite includes a direct launch from the opening spacecraft using both desktop and touch controls. The executor restarted during the last archive scenario. That responsive-layout and sound-control check passed on a fresh extraction.

## Orbital accuracy

The two-body preset starts in a circular barycentric orbit with a separation of 1 AU and masses of 1 and 0.0000030035 solar masses. For separation `r`, the analytical period is `2π√(r³ / (G(M + m)))`. The test used the production integrator's 0.25-day step and a final fractional step to compare positions at exactly one period.

| Measurement | Result |
| --- | ---: |
| Analytical period | 365.256349803 days |
| Largest separation error during one orbit | 0.00000924723 AU |
| Relative-position error at one full period | 0.0000387350 AU |
| Peak relative specific-energy error over 20 orbits | 8.55 × 10⁻¹¹ |

The numerical suite also checked collision mass and linear momentum, a fast body crossing another in one tick, trajectory prediction against the real integration path, ring-buffer rollover, exact replay, alternate futures, same-day edits, and trail restoration after a position change.

Neptune’s earliest available trail sample is 58,720 simulated days before the opening frame. Its trail covers 348.99° measured by unwrapping successive orbital angles. A sampled Neptune position exactly matched a separate backward integration of the same initial bodies. A second test compared a short rolling history against a much longer buffer through repeated evictions, edits, seeking and branching. The displayed trails agreed exactly, including the trail break after moving a body.

For the moving-frame check, both bodies received the same three-dimensional velocity boost. The predicted endpoint relative to the moving star matched direct integration within 10⁻¹³ AU per axis. A separate test checked historical interpolation, duplicate timestamps, missing reference history and preservation of the source samples.

## Browser results

| Player action | Observed result |
| --- | --- |
| Open a fresh profile | The running preset opened in Fly with three labeled bodies at different depths. The day counter advanced and clicking the near planet’s surface opened its inspector. |
| Aim a body | Dragging Pelagos's handle showed a continuous fading worker-predicted arc and speed in AU/day. Releasing changed its velocity and continued playback. |
| Add during playback | Pressing in the viewport, dragging, and releasing created a fourth body. The running indicator stayed active. |
| Launch directly from the ship | In the opening flight, desktop and portrait touch input both chose Add body, dragged through empty sky and received a multi-point worker forecast. Releasing put four bodies into live playback, cleared the arc and kept Fly active. Rewind restored the original three. |
| Place near the horizon | With the desktop camera 12.8° above the orbital plane, the old upper-screen drag missed completely. A nearby tap landed 24.53 AU from the system center. The new drag showed a height guide and forecast, then launched a fourth planet 2.20 AU from the center. The same tap landed 1.69 AU away. At phone width the camera starts farther back to fit the system. A touch drag and tap landed 5.01 and 3.36 AU from the center. |
| Change time | With time paused to isolate the operation, 0.25×, 4×, and 16× preserved every velocity component exactly. Single-step advanced 0.25 days. At 16×, the worker acknowledged Pause in 67 ms on the production build and 24 ms on the extracted archive. |
| Review time | The live day display showed integers with the ruler hidden. The measured 1× rate stayed within 1.35–2.65 simulated days per second around the two-day target. Opening History paused, kept the endpoints fixed and exposed quarter-day keyboard scrubbing. |
| Move the camera | Selecting Pelagos as the reference kept it centered while Ember was edited. Close-up filled over 28% of the shorter viewport dimension with the selected planet. Dragging in Pan released the reference, zoom controls changed magnification and Home restored 1× at the system center. Rewinding before the tracked fourth body existed restored the system-center reference. |
| Aim at maximum zoom | On Earth in the Solar System, zooming beyond 1,600× kept the velocity handle inside the viewport. The edge indicator stayed draggable, displayed a worker forecast and applied the edited velocity. Home returned to 1×. |
| Aim from another frame | While tracking Pelagos, dragging to aim Ember produced a worker preview relative to Pelagos. Cancelling preserved every body’s state. The reference menu switched between body-relative and world-space trails while paused. |
| Rewind and branch | Scrubbing back removed the fourth body. Scrubbing forward restored the exact original bodies and velocities. Returning to the start and setting Pelagos's X velocity to 0.029125 AU/day replaced the future and produced a different trajectory. |
| Build from scratch and collide | A blank canvas accepted a star, exact mass and 3D component edits, and a planet at the same location. The merger combined their mass, flashed, displayed their names, and emitted one collision event. Rewind restored the pre-impact mass. |
| Inspect the other presets | Two-body loaded two bodies. Solar System loaded the Sun and eight planets. Following Neptune brought its selection ring within three CSS pixels of the center of the viewport, including when its label moved to the opposite side. Labels, trails, zoom, fit, and the top-down view responded. |
| Explore the inner Solar System | A tap framed the Sun, Mercury, Venus, Earth and Mars. All five labels passed pointer hit-testing on desktop and phone. Earth's label opened its inspector and Close-up showed the Blue Marble surface. Whole system restored the barycenter and 1×. Flying between regions while paused preserved every body, the date and the history length. |
| Use audio | The context opened on the first gesture. Placement, launch, and collision created distinct one-shots. Muted placement was silent. Advancing frames at 16× produced no extra tones. Touch-set volume and mute survived reload. |

## Flying and first-use checks

Fresh desktop and phone profiles opened next to Pelagos, with sunlit cloud edges, a dark ocean hemisphere, distant Ember in partial shadow and Helios above it. The two depths are measurable. With physics paused and the heading fixed, 500 ms of sideways input displaced the label on Pelagos by 56 CSS pixels and Helios by 14 on the production build. The extracted archive measured 58 and 14 pixels. The camera moved while every simulated body retained its state. A six-second recording of the running production build shows a strafe, a forward approach and a heading change. [Watch the flight](media/flight.webp)

The browser counted WebGL instanced line draws. None ran during cruise. Selecting Pelagos opened its inspector and started drawing the active body’s arc. Closing the inspector cleared the arc and the draw counter stopped. Dragging the scene then turned the heading, Home restored the system center and Fly returned to free navigation. [Opening scene](media/desktop.png) · [An inspected orbit](media/flight-inspection.webp) · [Aiming a velocity](media/aiming.png)

Fresh desktop profiles displayed the flight keys, the camera dock, Add body and the instruction to select a body to edit. The phone displayed its thrust pad, drag-to-look and pinch hints, Add body and Home. A separate touch scenario held the pad until the near planet translated, added a second finger and changed the heading, then lifted both. The thumb control returned to neutral. [Phone opening](media/touch.png) · [Pelagos close-up](media/closeup.webp)

At 390 × 844 CSS pixels and 2× pixel density, Chromium touch emulation also completed a handle drag, launch during playback, reference change, zoom buttons, orbit, pinch zoom, history scrub, rewind, alternate placement, and audio adjustment. Layout checks kept transport, speed, and audio controls on screen at 320 × 568, 768 × 1024, and 844 × 390. The evidence comes from automated walkthroughs. Physical-device testing and independent first-time player observation remain open. [Paused history](media/history.webp)

In the Solar System, Inner planets put the Sun and four rocky worlds in tapping range. Earth loaded its own texture on demand. Neptune’s label fit the portrait viewport. [Whole Solar System](media/solar-whole.webp) · [Inner planets](media/solar-inner.webp) · [Phone view](media/solar-touch.webp) · [Earth close-up](media/earth.webp)

The near-horizon mouse and touch launches started 10% down from the top of the viewport. Both displayed the elevation readout and a worker forecast, then released the new body above the orbital plane. The numerical suite also covered a tap directly over each pole of a moving attractor. [Desktop placement](media/placement.webp) · [Phone placement](media/placement-touch.webp)

## Hosted verification

Owner-only version 8 serves product commit `ee4bde8` on `feat/orbital-sandbox`. Authenticated requests compared every hosted file with the static ZIP. All 26 matched across 2,927,990 bytes. Site access lists one owner, zero groups and zero external visitors.

In a fresh hosted desktop session, a strafe shifted Pelagos by 86 CSS pixels and Helios by 21. Opening and closing Pelagos’s inspector revealed and cleared its path. A separate session on each screen size launched directly from Fly into empty sky. Both showed a live velocity readout and smooth forecast, accepted the fourth body, and rewound to three with the spacecraft camera still active. [Desktop flight launch](media/ship-drop.webp) · [Portrait flight launch](media/ship-drop-touch.webp)

The hosted desktop session also changed an existing velocity with the arrow, launched during play, selected 16×, opened History, rewound, and branched by setting Pelagos’s X velocity to 0.02614 AU/day. The old future ended at day zero and single-step advanced to 0.25 days. The Solar System’s inner-region labels, Earth’s close-up and draggable far-edge velocity handle, and Home all responded.

The 390 × 844 touch session held thrust with one finger and turned with another, released to neutral, then used zoom, Home, mute and the Solar System controls. Two further sessions placed planets through a nearly level view. The desktop launch landed 2.202 AU from the center with +1.887 AU elevation, and the phone launch landed 5.006 AU away with +4.793 AU elevation. The full hosted walkthrough loaded 17 distinct same-origin resources and reported zero application errors. [Play the private sandbox](https://orbital-space-sim-71f74d9.patientpearl4.chatgpt.site)

## Release contents

The static ZIP contains 26 files totaling 2,927,990 bytes before compression and 2,113,647 bytes after compression. Every extracted file matched the corresponding production file byte for byte. Startup opened one simulation worker and the production browser checks reported zero application errors or third-party requests.

`SHA-256  e3606cc8cbc49dcc83e1565eb8d801ff06c693b870f177f3ff65cf3c0160c193`

[Deployment instructions](deployment.md) · [Sound measurements](audio.md)
