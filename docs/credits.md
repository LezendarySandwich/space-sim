# Asset credits

| Asset | Origin | Distribution notice |
| --- | --- | --- |
| Placement, launch, and collision cues | Original Web Audio synthesis in `src/audio.ts` | The application synthesizes each cue. No external recordings are used. |
| Stars and interstellar dust | Original seeded geometry, density field and volumetric shaders | Bundled locally. [Generation and rendering](sky.md) |
| Lantern Cape | Original modeled basalt, station, receiver, light and coastal water created for Orbital | Local mesh construction and shaders. [Visual references and design](visual-direction.md) |
| Cinder Rift | Original volcanic chambers, obsidian spires, rockfall and terrain lighting created for Orbital | Generated from local geometry and shaders. [Surface artwork](planetary.md) |
| Ember relief and Pelagos clouds | NASA’s Scientific Visualization Studio, LRO WAC and LOLA teams, and NASA Goddard / Reto Stöckli | Guide credit and bundled source notes in `docs/licenses/planetary.md`. [Specific sources, authors and adaptations](planetary.md) |
| Earth’s daytime surface and clouds | NASA Goddard Space Flight Center / Reto Stöckli and Robert Simmon | Blue Marble 2002 mosaic. Credit appears in the Guide and the release includes `docs/licenses/earth.md`. [Source and reuse terms](earth.md) |
| Other planetary surfaces, stellar corona, rings, atmospheric rims, and interface icons | Original procedural art and vector geometry in this repository | Generated or drawn locally |
| Preset thumbnails | Original illustrations created for Orbital with OpenAI ImageGen | Four local WebP images. [Artwork details](preset-art.md) |
| Three.js and OrbitControls | The three.js authors | MIT license in the release at `docs/licenses/dependencies.md` |
| DM Sans | The DM Sans Project Authors, distributed by Fontsource | SIL Open Font License 1.1 in the release at `docs/licenses/dm-sans.txt` |
| IBM Plex Mono | IBM Corp., distributed by Fontsource | SIL Open Font License 1.1 in the release at `docs/licenses/ibm-plex-mono.txt` |

The build includes the sky and planetary source notices, the font packages’ original notices and the bundled JavaScript dependency license. Keep these files with a deployed copy. The audio notes cover the waveforms, envelopes, mixer and signal measurements. [Sound design](audio.md)
