import { DAYS_PER_SECOND, DT, SPEEDS, type Collision, type Command, type State, type Trails, type WorkerMessage } from './model'
import { prediction } from './physics'
import { createPreset } from './presets'
import { Timeline, warmTrails } from './timeline'

declare const __SOLAR_PRESET_TRAILS__: Trails

let timeline = new Timeline([])
let prelude = {}
let playing = false
let held = false
let visible = true
let speed = 1
let elapsedDays = 0
let previous = performance.now()
let lastEmit = 0
let lastTrails = 0
let revision = 0
let reset = 0
let pendingCollisions: Collision[] = []
let pendingPrediction: Extract<Command, { type: 'predict' }> | undefined
let activePrediction: { sequence: number; reference?: string; work: ReturnType<typeof prediction> } | undefined
const send = (message: WorkerMessage) => self.postMessage(message)

function publish(withTrails = false) {
  const now = performance.now()
  const state: State = {
    bodies: timeline.bodies, day: timeline.tick * DT, playing, speed,
    start: timeline.start, cursor: timeline.cursor, end: timeline.end,
    startDay: timeline.frame(timeline.start).tick * DT, endDay: timeline.frame(timeline.end).tick * DT,
    revision, reset, lastPlacement: timeline.lastPlacement, collisions: pendingCollisions.splice(0),
  }
  if (!playing) state.dayMarks = timeline.dayMarks()
  if (withTrails || now - lastTrails >= 100) {
    state.trails = timeline.trails(prelude)
    lastTrails = now
  }
  lastEmit = now
  send({ type: 'state', state })
}

function rebaseClock() { elapsedDays = 0; previous = performance.now() }

self.onmessage = (event: MessageEvent<Command>) => {
  const cmd = event.data
  switch (cmd.type) {
    case 'preset': {
      timeline = new Timeline(createPreset(cmd.preset))
      prelude = cmd.preset === 'solar' ? __SOLAR_PRESET_TRAILS__ : warmTrails(timeline.bodies)
      pendingPrediction = activePrediction = undefined
      pendingCollisions = []
      reset++; revision++
      speed = 1; playing = cmd.preset !== 'blank'; held = false
      rebaseClock()
      break
    }
    case 'play': playing = cmd.playing; rebaseClock(); break
    case 'hold': held = cmd.held; rebaseClock(); break
    case 'visibility': visible = cmd.visible; rebaseClock(); return
    case 'speed': if (SPEEDS.some(s => s === cmd.speed)) speed = cmd.speed; rebaseClock(); break
    case 'step': playing = false; rebaseClock(); pendingCollisions.push(...timeline.step()); revision++; break
    case 'seek': case 'rewind':
      playing = false; held = false; rebaseClock()
      timeline.seek(cmd.type === 'rewind' ? timeline.start : cmd.index)
      revision++
      break
    case 'add': pendingCollisions.push(...timeline.add(cmd.body, cmd.kind)); revision++; break
    case 'edit': pendingCollisions.push(...timeline.edit(cmd.id, cmd.patch)); revision++; break
    case 'predict': pendingPrediction = cmd; return
  }
  publish(true)
}

setInterval(() => {
  const now = performance.now()
  const delta = Math.min((now - previous) / 1000, 0.1)
  previous = now
  if (visible && playing && !held && (timeline.bodies.length > 0 || timeline.cursor < timeline.end)) {
    elapsedDays = Math.min(elapsedDays + delta * speed * DAYS_PER_SECOND, DT * 32)
    // Yield regularly even for dense systems and a throttled tab.
    let moved = false
    const deadline = performance.now() + 6
    while (elapsedDays >= DT && performance.now() < deadline) {
      pendingCollisions.push(...timeline.step())
      elapsedDays -= DT
      moved = true
    }
    if ((moved && now - lastEmit >= 28) || pendingCollisions.length) publish()
  }
  if (pendingPrediction && activePrediction?.sequence !== pendingPrediction.sequence) activePrediction = undefined
  if (pendingPrediction && !activePrediction) {
    const { body, sequence, reference } = pendingPrediction
    pendingPrediction = undefined
    activePrediction = { sequence, reference, work: prediction(timeline.bodies, body, reference) }
  }
  if (activePrediction) {
    const deadline = performance.now() + 2
    do {
      const result = activePrediction.work.next()
      if (result.done) {
        send({ type: 'preview', sequence: activePrediction.sequence, reference: activePrediction.reference, path: result.value })
        activePrediction = undefined
        break
      }
    } while (performance.now() < deadline)
  }
}, 8)
