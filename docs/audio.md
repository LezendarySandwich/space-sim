# Sound

Orbital synthesizes three original one-shot effects with the Web Audio API. The waveforms, envelopes, and seeded noise are defined in `src/audio.ts`. There are no third-party recordings or attribution obligations for these effects.

| Action | Sound | Duration |
| --- | --- | --- |
| Place a body | A glassy two-note pluck | 156 ms |
| Launch or commit a velocity vector | Two rising tones and a short rush of air | 220 ms |
| Merge colliding bodies | A low impact and a filtered crack | 280 ms |

The first player gesture unlocks browser audio. Sound starts at 55% volume. Mute and volume are independent and persist in this browser under `orbital.audio.v1`. If browser storage is unavailable, the controls still work for the current session.

The UI triggers cues on actions and new collisions. The mixer shares one small mono noise buffer and limits overlap to five effects. A 320 ms gap between collision sounds keeps a burst of mergers legible during fast-forward. Simulation speed has no effect on cue pitch or duration.

## Signal checks

At 48 kHz and the default volume, an offline Web Audio render measured peaks of 0.104, 0.132, and 0.204 full scale for placement, launch, and collision. For each effect, a burst of 100 simultaneous triggers produced the same samples as a single trigger. Halving volume halved peak amplitude, and mute produced silence. Preferences survived a fresh instance and fell back to session defaults when stored data was malformed or inaccessible.
