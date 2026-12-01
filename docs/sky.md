# Stars and interstellar dust

Orbital’s sky is original three-dimensional geometry. The seeded star field contains 4,400 sources at different positions, depths, brightnesses and color temperatures. Translating the camera changes their projected positions. The closest stars begin 48 scene units away and the deepest extend beyond 1,100. These are illustrative stellar distances in the sandbox.

The nebula is a 64 × 64 × 64 density texture made from curved filaments, seeded noise and ellipsoidal cavities. The renderer integrates emission and absorption along 36 samples through each visible volume. Lighting varies with local density gradients, with teal and copper at different depths. The cloud mass stays fixed when the player turns or flies. The mesh depth test allows planets to occult the dust.

Each volume integrates into its own transparent target at 40% drawing-buffer resolution, capped at 600 pixels on the long edge. The full-resolution scene composites that light on the original volume bounds. A change in camera position, heading, projection, viewport or density texture refreshes the view. A stationary camera can reuse it. The planets, stars, atmospheric limbs and trajectories render at the canvas resolution.

The local 262,144-byte texture uses unsigned, single-channel voxels with X varying fastest, then Y and Z. All six boundaries vanish and 84.5% of the cells are empty. The renderer adds a finer three-dimensional density variation. The stars, volume and shaders are original work. No external sky imagery or attribution is required.

`SHA-256 009d7a2c253400cbba8ccc4d92e62bbc97d842d0c4b94cbd918ad85fd3f35811`
