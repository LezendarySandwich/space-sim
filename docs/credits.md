# Asset credits

| Asset | Origin | Distribution notice |
| --- | --- | --- |
| Placement, launch, and collision cues | Original Web Audio synthesis in `src/audio.ts` | The application synthesizes each cue. No external recordings are used. |
| Planet surfaces, stellar corona, rings, starfield, preset diagrams, and interface icons | Original procedural art and vector geometry in this repository | Generated or drawn locally |
| Three.js and OrbitControls | The three.js authors | MIT license in the release at `docs/licenses/dependencies.md` |
| DM Sans | The DM Sans Project Authors, distributed by Fontsource | SIL Open Font License 1.1 in the release at `docs/licenses/dm-sans.txt` |
| IBM Plex Mono | IBM Corp., distributed by Fontsource | SIL Open Font License 1.1 in the release at `docs/licenses/ibm-plex-mono.txt` |

The build copies the font packages' original notices and emits the bundled JavaScript dependency license. Keep these files with a deployed copy. The audio notes cover the waveforms, envelopes, mixer, and signal measurements. [Sound design](audio.md)
