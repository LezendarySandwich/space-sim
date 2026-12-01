type Cue = 'place' | 'launch' | 'collision'

interface Preferences {
  muted: boolean
  volume: number
}

const preferencesKey = 'orbital.audio.v1'
const cooldown: Record<Cue, number> = { place: 0.055, launch: 0.09, collision: 0.32 }
const duration: Record<Cue, number> = { place: 0.16, launch: 0.23, collision: 0.28 }

function clampVolume(value: number) {
  return Math.max(0, Math.min(1, value))
}

function readPreferences(): Preferences {
  const defaults = { muted: false, volume: 0.55 }
  try {
    const saved = JSON.parse(localStorage.getItem(preferencesKey) ?? 'null')
    return {
      muted: typeof saved?.muted === 'boolean' ? saved.muted : defaults.muted,
      volume: Number.isFinite(saved?.volume) ? clampVolume(saved.volume) : defaults.volume,
    }
  } catch {
    return defaults
  }
}

function makeNoise(context: AudioContext) {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * 0.3), context.sampleRate)
  const channel = buffer.getChannelData(0)
  let seed = 15719
  for (let i = 0; i < channel.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    channel[i] = seed / 0x80000000 - 1
  }
  return buffer
}

// A brief attack and a final ramp to silence keep each one-shot click-free.
function envelope(context: AudioContext, output: AudioNode, start: number, length: number, peak: number, attack: number) {
  const gain = context.createGain()
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(peak, start + attack)
  gain.gain.exponentialRampToValueAtTime(0.00015, start + length - 0.006)
  gain.gain.linearRampToValueAtTime(0, start + length)
  gain.connect(output)
  return gain
}

function tone(context: AudioContext, output: AudioNode, start: number, length: number, waveform: OscillatorType,
  fromHz: number, toHz: number, peak: number, attack: number) {
  const gain = envelope(context, output, start, length, peak, attack)
  const oscillator = context.createOscillator()
  oscillator.type = waveform
  oscillator.frequency.setValueAtTime(fromHz, start)
  oscillator.frequency.exponentialRampToValueAtTime(toHz, start + length * 0.85)
  oscillator.connect(gain)
  oscillator.onended = () => {
    oscillator.disconnect()
    gain.disconnect()
  }
  oscillator.start(start)
  oscillator.stop(start + length)
}

function air(context: AudioContext, output: AudioNode, noise: AudioBuffer, start: number, length: number,
  fromHz: number, toHz: number, peak: number, attack: number) {
  const gain = envelope(context, output, start, length, peak, attack)
  const filter = context.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = 0.77
  filter.frequency.setValueAtTime(fromHz, start)
  filter.frequency.exponentialRampToValueAtTime(toHz, start + length)
  const source = context.createBufferSource()
  source.buffer = noise
  source.connect(filter)
  filter.connect(gain)
  source.onended = () => {
    source.disconnect()
    filter.disconnect()
    gain.disconnect()
  }
  source.start(start)
  source.stop(start + length)
}

export class SandboxAudio {
  private preferences = readPreferences()
  private context?: AudioContext
  private output?: GainNode
  private noise?: AudioBuffer
  private resuming = false
  private pending?: { cue: Cue, at: number }
  private busyUntil: number[] = []
  private last: Record<Cue, number> = { place: -Infinity, launch: -Infinity, collision: -Infinity }

  get muted() { return this.preferences.muted }
  get volume() { return this.preferences.volume }

  // Called by the UI during pointer and keyboard gestures, including later visits
  // after the browser has suspended audio in a background tab.
  unlock(): void {
    if (typeof window === 'undefined' || this.context?.state === 'running' || this.resuming) return
    if (navigator.userActivation && !navigator.userActivation.isActive) return
    try {
      if (!this.context) {
        const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!Audio) return
        const context = new Audio({ latencyHint: 'interactive' })
        this.output = context.createGain()
        this.output.gain.value = this.muted ? 0 : this.volume
        this.output.connect(context.destination)
        this.noise = makeNoise(context)
        this.context = context
      }
      if (this.context.state === 'running') return
      this.resuming = true
      this.context.resume().then(() => {
        const pending = this.pending
        this.pending = undefined
        if (pending && performance.now() - pending.at < 250) this.play(pending.cue)
      }).catch(() => { this.pending = undefined }).finally(() => { this.resuming = false })
    } catch {
      // The simulation remains interactive when the device has no audio output.
    }
  }

  setMuted(value: boolean): void {
    this.preferences.muted = value
    this.applyPreferences()
  }

  setVolume(value: number): void {
    if (!Number.isFinite(value)) return
    this.preferences.volume = clampVolume(value)
    this.applyPreferences()
  }

  private applyPreferences() {
    if (this.context && this.output) {
      const now = this.context.currentTime
      this.output.gain.cancelScheduledValues(now)
      this.output.gain.setTargetAtTime(this.muted ? 0 : this.volume, now, 0.008)
    }
    try {
      localStorage.setItem(preferencesKey, JSON.stringify(this.preferences))
    } catch {
      // Preferences still work in memory when storage is unavailable.
    }
  }

  play(cue: Cue): void {
    const context = this.context
    const output = this.output
    if (!context || !output || !this.noise || this.muted || this.volume === 0) return
    if (context.state !== 'running') {
      if (this.resuming) this.pending = { cue, at: performance.now() }
      return
    }
    const now = context.currentTime
    if (now - this.last[cue] < cooldown[cue]) return
    this.busyUntil = this.busyUntil.filter(end => end > now)
    if (this.busyUntil.length >= 5) return
    this.busyUntil.push(now + duration[cue])
    this.last[cue] = now

    switch (cue) {
      case 'place':
        // A short tuned, glassy pluck.
        tone(context, output, now, 0.13, 'triangle', 596, 536, 0.175, 0.004)
        tone(context, output, now + 0.006, 0.15, 'sine', 926, 813, 0.105, 0.006)
        break
      case 'launch':
        // A rising fifth with a soft band of air that follows the sweep.
        tone(context, output, now, 0.22, 'sine', 238, 632, 0.23, 0.036)
        tone(context, output, now + 0.028, 0.19, 'sine', 357, 948, 0.10, 0.032)
        air(context, output, this.noise, now, 0.17, 555, 2110, 0.11, 0.03)
        break
      case 'collision':
        // A falling low note and a dry, filtered crack.
        tone(context, output, now, 0.28, 'sine', 194, 52, 0.29, 0.005)
        air(context, output, this.noise, now, 0.16, 2100, 295, 0.28, 0.003)
        break
    }
  }
}
