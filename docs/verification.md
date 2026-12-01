# Release verification

Checked on 1 December 2026 with Node.js 24.22.3, Vite 7.3.8, Playwright 1.65.1, and Chromium 156.0.8078.79. Sixteen numerical placement, physics, history and reference-frame tests passed. All 24 Chromium scenarios passed on the production build and again on a fresh ZIP extraction served under `/space-sim/`. They include both surface destinations, matched flight through rewind, reduced-motion overlooks and the edit, launch, speed, rewind and branch loop on desktop and emulated touch.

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
| Change time | With time paused to isolate the operation, 0.25×, 4×, and 16× preserved every velocity component exactly. Single-step advanced 0.25 days. At 16×, the worker acknowledged Pause in 51 ms on the production build and 51 ms on the extracted archive. |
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

Fresh desktop and phone profiles opened next to Pelagos, with sunlit cloud edges, a dark ocean hemisphere, distant Ember in partial shadow and Helios above it. The two depths are measurable. With physics paused and the heading fixed, 500 ms of sideways input displaced the label on Pelagos by 138 CSS pixels and Helios by 34 on the production build. The extracted archive measured 58 and 14 pixels. The camera moved while every simulated body retained its state. A six-second recording of the running production build shows a strafe, a forward approach and a heading change. [Watch the flight](media/flight.webp)

The browser counted WebGL instanced line draws. None ran during cruise. Selecting Pelagos opened its inspector and started drawing the active body’s arc. Closing the inspector cleared the arc and the draw counter stopped. Dragging the scene then turned the heading, Home restored the system center and Fly returned to free navigation. [Opening scene](media/desktop.png) · [An inspected orbit](media/flight-inspection.webp) · [Aiming a velocity](media/aiming.png)

Fresh desktop profiles displayed the flight keys, the camera dock, Add body and the instruction to select a body to edit. The phone displayed its thrust pad, drag-to-look and pinch hints, Add body and Home. A separate touch scenario held the pad until the near planet translated, added a second finger and changed the heading, then lifted both. The thumb control returned to neutral. [Phone opening](media/touch.png) · [Pelagos close-up](media/closeup.webp)

At 390 × 844 CSS pixels and 2× pixel density, Chromium touch emulation also completed a handle drag, launch during playback, reference change, zoom buttons, orbit, pinch zoom, history scrub, rewind, alternate placement, and audio adjustment. Layout checks kept transport, speed, and audio controls on screen at 320 × 568, 768 × 1024, and 844 × 390. The evidence comes from automated walkthroughs. Physical-device testing and independent first-time player observation remain open. [Paused history](media/history.webp)

In the Solar System, Inner planets put the Sun and four rocky worlds in tapping range. Earth loaded its own texture on demand. Neptune’s label fit the portrait viewport. [Whole Solar System](media/solar-whole.webp) · [Inner planets](media/solar-inner.webp) · [Phone view](media/solar-touch.webp) · [Earth close-up](media/earth.webp)

The near-horizon mouse and touch launches started 10% down from the top of the viewport. Both displayed the elevation readout and a worker forecast, then released the new body above the orbital plane. The numerical suite also covered a tap directly over each pole of a moving attractor. [Desktop placement](media/placement.webp) · [Phone placement](media/placement-touch.webp)

## Catching moving planet labels on touch

A 390 × 844 Chromium walkthrough tapped the first displayed position of Earth’s label as the camera moved from Whole system to Inner planets. On version 10, none of six taps opened Earth. The visible label measured 22.4 CSS pixels tall. An input trace showed a real touch reaching the canvas after Earth’s label had moved. The touch adjustment opened Earth on all six repeated trials. It keeps the displayed label compact and gives a tap a 44-pixel-high target at recently drawn positions. The same interaction passed in both production and archive browser runs, with every physics value and the history cursor unchanged. [Phone with Earth selected](media/touch-target-earth.webp)

A second browser engine, WebKit 27.2 on Linux, opened the direct rift link with the three-body system running. The blue planet was visible beyond the volcanic ridge. Desktop and emulated phone profiles matched Ember, paused, went Home, added a fourth body and compared either side of that addition using History. Both muted sound, reloaded and retained their preference. These runs use browser emulation. Physical-device and independent first-time-player observation remain open. [WebKit ridge view](media/rift-webkit.webp)

## Revisiting the last launch

On version 10, a 390 × 844 phone had 261 CSS pixels of usable slider width for 1,070 recorded intervals. That put four adjacent states under a single pixel. The updated History panel labels a few real simulation days and shows a single amber diamond at the most recent launch or placement. The named button jumps directly to the frame before it. A second press shows the frame after it, even when the actions share a timestamp. The transport stays compact during flight. [Desktop history](media/launch-history.webp) · [Phone history](media/launch-history-touch.webp)

On version 11, one press went back 316 recorded frames on desktop and 432 on the phone. Its extracted ZIP measured 286 and 434 frames respectively. Both profiles compared the two sides of Vega’s launch, returned to the preceding frame and placed Aster on the same day. The original future stayed available during comparison and was replaced on the new placement. Three numerical regressions covered same-day edits and placements, immediate mergers, alternate futures, buffer eviction and the actual frame indices of the day labels.

## Cinder Rift and matched flight

The desktop and phone reached the rift from the opening three-body preset. From the ridge, dark volcanic spires stood to the left of Pelagos and warm fault branches extended toward the ship. On arrival the approach released control with Ember still matched. A strafe moved the foreground ridgeline across the planet, and steering during a second approach took over before arrival. A reduced-motion phone reached the overlook directly. The WebGL observer recorded zero trajectory draws on the desktop approach. [Desktop ridge](media/rift-desktop.webp) · [Phone ridge](media/rift-touch.webp) · [Flight recording](media/rift-flight.webp)

At the ridge, the camera can see molten chips rise above the rock, cool to red and disappear behind the banks. The hot floor also shows moving patches of crust. A production WebGL check observed the simulation day supplied to these materials. Pausing held the phase, 16× while paused kept it steady, one step moved it by 0.25 days, and rewind restored phase zero. The reduced-motion profile held the steady surface while the simulation stepped.

On version 9 at 1280 × 800, switching from Ember’s close-up to Fly let its label drift 41 CSS pixels in a 1.65-second coast at 1×. Repeating that coast with matched flight measured zero pixels. At 16× the label again held its screen position while more than fourteen simulation days elapsed. Rewind held the framing, and strafe changed it. A pointer drag and a touch swipe each brought the off-screen bearing into view. Activating it turned the ship back toward Ember. The paused bodies, velocities and history matched before and after these maneuvers. Selecting the barycenter or a newly launched body kept the camera in Fly. Rewinding before the fourth body existed released that reference with the same heading. [Off-screen bearing](media/rendezvous-bearing.webp)

## Lantern Cape and rendering performance

On desktop the headland was reachable directly in the opening scene. Clicking it carried the camera down from orbit, across the seaward face of the arch and toward the receiver. Near stacks crossed the cliff face while Helios moved across a different part of the skyline. Thrust restored free flight. Opening the flyby through the inspector cleared its trajectory, and Home restored the barycenter. Paused bodies, velocities, simulation day and history cursor matched before and after the flight. The direct fragment link also opened a fresh running session at the coast. [Watch the 10.5-second flight](media/cape-flight.webp) · [Desktop](media/cape-desktop.webp) · [Visual references](visual-direction.md)

At 390 × 844 the flyby menu fit the viewport. With reduced motion and physics paused, the overlook kept the same heading over successive rendered frames. Zoom worked and a one-finger drag took over the ship. The blank preset hid the coastal destination. [Portrait overlook](media/cape-touch.webp)

The following are median intervals between animation frames in Chromium with the SwiftShader software WebGL renderer. Each sample contains 43 warmed frame intervals in the opening scene with time paused. The turning trial replayed the same small look gesture each frame. Versions 8 and 9 ran one at a time on the same executor. The phone profile uses touch emulation. Hardware frame rates remain unmeasured. To repeat the measurement, serve the production build and run `CHROMIUM_PATH=/usr/bin/chromium node scripts/measure-flight.mjs http://127.0.0.1:4173/` from the repository root.

| Viewport | Version 8, holding | Version 9, holding | Version 8, turning | Version 9, turning |
| --- | ---: | ---: | ---: | ---: |
| 1280 × 800, 1× density | 200 ms | 100 ms | 200 ms | 117 ms |
| 390 × 844, 2× density | 233 ms | 117 ms | 233 ms | 150 ms |

The version 10 opening with Cinder Rift measured 100 ms holding and 117 ms turning on desktop, and 117 ms holding and 150 ms turning on the phone profile. The same 43-frame protocol and software renderer were used.

## Final hosted verification

Private version 12 serves the production archive from product commit `c77ffef` on `feat/orbital-sandbox`. Authenticated requests to the canonical entry point and all 26 hosted files matched the ZIP byte for byte, totaling 2,986,097 bytes. The Site retained one allowed user with the owner role, zero groups and zero external visitors. An unauthenticated request received HTTP 403. [Play Orbital](https://orbital-space-sim-71f74d9.patientpearl4.chatgpt.site) · [Enter Cinder Rift](https://orbital-space-sim-71f74d9.patientpearl4.chatgpt.site/#cinder-rift)

A fresh phone profile displayed Add body and its tap-to-edit instruction. The guide exposed camera movement, orbit editing, placement and branching. The same profile tapped Earth’s initial label position during six successive camera approaches. All six opened Earth, and the paused day stayed at 2.5. The hosted desktop and phone both descended to Cinder Rift, saw Pelagos above the ridge, checked the surface phase on Pause and Step, turned toward an off-screen reference and returned Home. [Hosted desktop](media/rift-final-desktop.webp) · [Hosted phone](media/rift-final-touch.webp) · [Earth selected during the approach](media/touch-target-earth.webp)

The hosted phone jumped across 957 recorded states to the frame before Vega’s launch on day 43.5. Desktop jumped across 364 states to day 57.75. Both restored Vega with the after button, then replaced the original future with Aster on that same day. Expanding History, the transport, fast-forward and sound settings fit 320 × 568, 390 × 844, 768 × 1024, 844 × 390 and 1440 × 900 layouts. At each size the touch action button measured 42 CSS pixels high with a measured 10.9-to-1 text contrast. [Hosted phone history](media/history-final-touch.webp)

The final hosted loop edited Pelagos’s velocity, launched Vega during playback, ran at 16×, rewound, set another velocity and single-stepped the new branch. Near Pelagos, a strafe moved its label by 119 CSS pixels while Helios shifted 30. Touch pilots used thrust and look together, zoomed, returned Home and muted sound. On Pelagos, desktop and touch both selected the headland directly, glided past the coast during playback and took over with steering or thrust. A reduced-motion session reached the still overlook. [Fly past Lantern Cape](https://orbital-space-sim-71f74d9.patientpearl4.chatgpt.site/#lantern-cape) · [Hosted coast](media/cape-final.webp)

A 65-second run at 16× filled the entire 8,192-state history on the live Site. Vega’s launch at day 6.5 had passed out of the retained range by day 2,065.75. Its shortcut disappeared. Rewind reached the oldest retained state at day 18, where placing Aster created a fresh branch. Sound settings responded during fast-forward.

## Hosted verification from version 11

Owner-only version 11 served product commit `75cac30`. All 26 hosted files matched the ZIP across 2,985,181 bytes. Fresh sessions reached Cinder Rift, checked the material’s paused and single-step phases, used the off-screen bearing and returned Home. In the phone’s History panel, 100, 200 and 300 marked the ruler. One tap went back 1,064 recorded states to the frame before Vega’s launch on day 93.25. The next tap restored Vega. Rewinding once more and placing Aster created a different future. Desktop completed the same sequence across 419 recorded states. In software-rendered Chromium, the opening’s median frame intervals were 100 ms holding and 117 ms turning on desktop, and 117 ms holding and 150 ms turning on the phone profile.

## Hosted verification from version 10

Private version 10 serves product commit `2451cca`. The canonical entry point and all 26 deployed files matched the release ZIP across 2,975,631 bytes. The Site lists one owner, zero groups and zero external visitors. Direct desktop and 390 × 844 touch sessions approached Cinder Rift, saw Pelagos from the ridge and returned to manual flight matched to Ember. Both turned away, activated the edge bearing, released the reference and returned Home. Two fresh profiles launched a fourth planet from the ship and rewound to the original three. [Fly to Cinder Rift](https://orbital-space-sim-71f74d9.patientpearl4.chatgpt.site/#cinder-rift) · [Hosted desktop](media/rift-live-desktop.webp) · [Hosted phone](media/rift-live-touch.webp)

The complete hosted loop changed a velocity, launched during playback, selected 16×, rewound, branched and single-stepped. The phone used simultaneous thrust and look, sound and zoom. On the first phone run a coordinate sampled during the transition to the inner Solar System missed Earth’s moving label. After the view settled, a fresh touch run selected Earth, returned to the whole system and completed the rest of the walkthrough. The full repeat served 17 distinct same-origin resources and reported zero application errors.

## Hosted verification from version 9

Owner-only version 9 served product commit `ae0f9ed` from `feat/orbital-sandbox`. During rollout, the new JavaScript URL briefly served the previous HTML shell. A repeat authenticated comparison matched all 26 hosted files with the verified ZIP across 2,953,576 bytes before the hosted walkthrough began. The Site retained one owner, zero groups and zero external visitors. [Play Orbital](https://orbital-space-sim-71f74d9.patientpearl4.chatgpt.site)

The desktop and 390 × 844 touch sessions selected Lantern Cape directly on the globe. Both cameras glided with the simulation running, zoomed and returned to manual control on the next thrust or look input. Home restored the barycenter. A separate fresh load of the flyby link opened the running system at the reduced-motion overlook. [Enter the flyby](https://orbital-space-sim-71f74d9.patientpearl4.chatgpt.site/#lantern-cape) · [Hosted desktop](media/cape-live-desktop.webp) · [Hosted phone](media/cape-live-touch.webp)

The desktop strafe shifted nearby Pelagos by 122 CSS pixels and Helios by 33. Inspection revealed the active orbit and closing the inspector cleared it. Two fresh profiles launched a fourth body from the opening spacecraft and rewound to three. Desktop play also changed an existing velocity, launched during playback, selected 16×, rewound and branched to 0.02614 AU/day in the X direction. Single-step advanced the new future to day 0.25. The Solar System’s inner-region labels, Earth’s close-up and edge velocity handle worked. [Desktop launch](media/ship-drop.webp) · [Touch launch](media/ship-drop-touch.webp)

The hosted phone used simultaneous thrust and look, zoom, Home and mute. Both profiles launched from nearly level camera angles. The full walkthrough reported zero application errors and loaded 17 distinct same-origin resources.

## Release contents

The static ZIP contains 26 files totaling 2,986,097 bytes before compression and 2,134,050 bytes after compression. Every extracted file matched the corresponding production file byte for byte. Startup opened one simulation worker and the production browser checks reported zero application errors or third-party requests.

`SHA-256  323d7a8b075a1b8ba4b3f88158fec0e7d01a5386bab487fbc827174430503c17`

[Deployment instructions](deployment.md) · [Sound measurements](audio.md)
