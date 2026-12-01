# Release checkpoint

**Working branch** — `feat/orbital-sandbox`. The first playable commit is `f6914d4`. The desktop and touch verification milestone is `26b1d90`.

**Working now** — The sandbox opens on three moving bodies. Players can load all four presets, build a system from scratch, aim with a trajectory preview, add bodies during playback, edit exact values, follow a body, hear impacts, and branch from recorded history.

**Verified** — A clean install, TypeScript check, static build, and eight numerical and history tests passed. All six browser scenarios passed twice on the build and again on the extracted archive. Touch checks used Chromium device emulation. [Results and screenshots](verification.md)

**Next** — Publish the contents of the verified ZIP to the chosen static host. [Production ZIP](../release/orbital-static.zip) · [Deployment steps](deployment.md)
