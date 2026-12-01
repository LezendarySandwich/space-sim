# Deploy Orbital

The working branch has an owner-only hosted copy. Open it while signed into the account that owns the project. Future publications use the same address. [Play the hosted sandbox](https://orbital-space-sim-71f74d9.patientpearl4.chatgpt.site)

## Use the release archive

1. Download and extract the [static production build](../release/orbital-static.zip).
2. Upload the extracted contents to your static host's publish directory. Put `index.html` at the entry point and preserve `assets/`, `orbital.svg`, and `docs/licenses/`.
3. Open the directory URL over HTTPS. A path such as `/space-sim/` works because all bundle and worker URLs are relative. Serve JavaScript with a JavaScript MIME type so the browser can load the module worker.
4. Open the running three-body system. Hold D to fly sideways, or slide the phone thrust pad, and drag the scene to look. Pelagos should cross the view faster than Helios. Select Pelagos to reveal its fading orbit and close the inspector to clear the view. Try zoom and Home. Open History and single-step. The day counter should advance by 0.25.
5. Open System and load Solar System. Select Neptune to see its long computed orbit. Choose Inner planets, tap Earth and select Close-up to see the geographic surface. Whole system should return to 1×.
6. In the three-body view, press Home and orbit nearly level with the planets. Choose Add body and hold in the upper sky. A thin height guide and elevation should appear. Drag and release to launch.
7. Tap the lit headland on Pelagos or choose **3D view → Fly past Lantern Cape**. The near sea stacks should cross the arch as the camera moves. Drag to steer or use thrust to take over. Try the flyby with time paused and with reduced motion enabled.
8. Choose **3D view → Approach Cinder Rift**. After the descent, the ship should be in Fly with Ember as its reference. Strafe above the fissure and look toward Pelagos. Turn far enough away for the Ember bearing to appear, then tap it to face the planet. Choose Free camera in the reference menu to release its motion.
9. Launch a fourth body, let it run at 16× and open History. The ruler should show a few numbered days and a small amber launch marker. Press **Before Vega launched** to return to the original three bodies. Press **After Vega launched** to recover the recorded launch, or return to the preceding frame and place a different body.
10. On a phone, switch from Whole system to Inner planets and tap Earth as its name first appears. Its inspector should open during the camera movement. A drag across the sky should continue to steer the camera.

Append `#lantern-cape` to the deployed directory URL for a direct flight to the coast. The unadorned URL opens the running three-body sandbox with free spacecraft control. [Enter the hosted flyby](https://orbital-space-sim-71f74d9.patientpearl4.chatgpt.site/#lantern-cape)

Append `#cinder-rift` for a direct approach to Ember. Both destinations support reduced motion. [Fly to Cinder Rift](https://orbital-space-sim-71f74d9.patientpearl4.chatgpt.site/#cinder-rift)

A static web server is sufficient. The browser runs rendering, simulation, and sound locally. Revalidate `index.html` on updates. The hashed files in `assets/` can use long-lived immutable caching. After switching a deployment, request the entry point and each newly named asset from the live origin. Check the MIME types and compare the served bytes with the ZIP. On the owner-only Site, allow the edge to finish switching if a new asset URL briefly serves the previous HTML shell, then repeat the comparison.

## Build from the working branch

Use Node.js 22.12 or later.

```sh
git clone --branch feat/orbital-sandbox https://github.com/LezendarySandwich/space-sim.git
cd space-sim
npm ci
npm test
npm run build
npm run preview
```

The production directory is `dist/`. For a Git-connected static host, select `feat/orbital-sandbox`, use `npm ci && npm run build` as the build command, and publish `dist`. For a local generic server, run `python3 -m http.server 4173 --directory dist` and open `http://localhost:4173/`.

To regenerate the downloadable ZIP, run `npm run release:static` with Python 3.8 or later available as `python3`. It builds `dist/`, gives archive entries stable names, permissions and timestamps, verifies every archived byte against `dist/`, and prints the SHA-256 digest before the release is published.

## Repeat the browser checks

Build first. The suite starts and stops its own server, mounts the production files under `/space-sim/`, and exercises desktop and touch in Chromium.

```sh
npx playwright install chromium
npm run test:browser
```

With Chromium already installed, set `CHROMIUM_PATH` to its executable. The verification run used `CHROMIUM_PATH=/usr/bin/chromium npm run test:browser`. Screenshots from each run appear under `test-results/`.

See the [verification results](verification.md) and [asset credits](credits.md).
