# Orbital — 3D gravity sandbox

Build an immediately playable Three.js sandbox. Open beside a planet in a running three-body system, with independent spacecraft translation and free-look. Give the scene depth through stellar lighting, orbital motion and camera parallax. Show smooth fading paths only while aiming or inspecting. Prioritize responsive controls and reproducible branching rewind. Keep touch, keyboard, and mouse controls usable.

## Commands

Use Node.js 22.12 or later and npm from the repository root.

- `npm ci` installs locked dependencies.
- `npm run dev` starts the Vite development server.
- `npm test` runs the deterministic physics and timeline checks.
- `npm run build` type-checks TypeScript and produces the static site in `dist/`.
- `npm run release:static` builds and verifies the distributable ZIP with Python 3.8 or later.
- `npm run preview` serves the production build locally.
- `npm run test:browser` tests the latest build on desktop and emulated touch Chromium. Run `npm run build` first. Set `CHROMIUM_PATH` to use an installed Chromium executable.

## Working conventions

- Keep authoritative simulation state, fixed-step integration, prediction, and rewind in a TypeScript Web Worker. Three.js renders snapshots on the main thread.
- Use astronomical units, days, and solar masses consistently. Change the number of fixed steps for playback speed.
- Preserve past states when rewinding. A new edit at a historical point starts a new future.
- Keep original or licensed assets local. Document asset provenance under `docs/`.
- Keep all documentation except this file under `docs/`. Record consequential choices and their reasons in `docs/decisions.md`. Keep `docs/checkpoint.md` brief and current with verified work and outstanding checks.
- Commit playable increments on a working branch. Run the applicable checks before pushing each milestone. Verify the final production build on desktop and touch.
