import { copyBody, DT, MAX_BODIES, type Body, type BodyPatch, type Collision, type TrailPoint, type Trails } from './model'
import { integrate, mergeContacts } from './physics'

interface Frame { tick: number; bodies: Body[]; collisions: Collision[] }
interface ArchivedPoint extends TrailPoint { index: number }
const trailStride = (b: Body) => Math.max(1, Math.floor(Math.max(b.trailDays, 10) / (150 * DT)))

// Timeline indices identify actions as well as steps. Two different edits can share a day.
export class Timeline {
  readonly capacity: number
  private frames: (Frame | undefined)[]
  private archivedTrails = new Map<string, ArchivedPoint[]>()
  bodies: Body[]
  tick = 0
  start = 0
  cursor = 0
  end = 0

  constructor(initial: Body[], capacity = 8192) {
    this.capacity = capacity
    this.frames = new Array(capacity)
    this.bodies = initial.map(copyBody)
    this.frames[0] = this.capture([])
  }

  frame(index: number): Frame { return this.frames[index % this.capacity]! }

  private capture(collisions: Collision[]): Frame {
    return { tick: this.tick, bodies: this.bodies.map(copyBody), collisions }
  }

  private record(collisions: Collision[]) {
    this.end = ++this.cursor
    for (const event of collisions) {
      const survivor = this.bodies.find(b => b.id === event.id)
      if (survivor) survivor.trailStart = this.cursor
    }
    if (this.end - this.start >= this.capacity) {
      this.archiveFrame(this.start)
      this.start++
    }
    this.frames[this.cursor % this.capacity] = this.capture(collisions)
    return collisions
  }

  private archiveFrame(index: number) {
    const frame = this.frame(index)
    const nextTick = index + 1 === this.cursor ? this.tick : this.frame(index + 1).tick
    if (nextTick === frame.tick) return
    const day = frame.tick * DT
    for (const id of this.archivedTrails.keys()) {
      if (!frame.bodies.some(b => b.id === id)) this.archivedTrails.delete(id)
    }
    for (const b of frame.bodies) {
      if (frame.tick % trailStride(b) !== 0) continue
      const points = this.archivedTrails.get(b.id) ?? []
      const oldest = day - Math.max(10, b.trailDays)
      while (points.length && points[0].day < oldest) points.shift()
      points.push({index, day, position:b.position})
      this.archivedTrails.set(b.id, points)
    }
  }

  // Choose the last action at this tick. Timeline indices advance on edits as well as steps.
  private frameAtTick(tick: number, first: number) {
    let low = first + tick - this.frame(first).tick
    let high = this.cursor
    while (low < high && this.frame(low + 1).tick <= tick) {
      const middle = Math.ceil((low + high) / 2)
      if (this.frame(middle).tick <= tick) low = middle
      else high = middle - 1
    }
    return this.frame(low)
  }

  seek(index: number) {
    this.cursor = Math.max(this.start, Math.min(this.end, Math.round(index)))
    const frame = this.frame(this.cursor)
    this.tick = frame.tick
    this.bodies = frame.bodies.map(copyBody)
  }

  step(): Collision[] {
    const previousTick = this.tick
    const replayed: Collision[] = []
    while (this.cursor < this.end && this.tick === previousTick) {
      this.seek(this.cursor + 1)
      replayed.push(...this.frame(this.cursor).collisions)
    }
    if (this.tick !== previousTick) return replayed
    const collisions = integrate(this.bodies)
    this.tick++
    this.record(collisions)
    return replayed.length ? replayed.concat(collisions) : collisions
  }

  add(body: Body) {
    if (this.bodies.length >= MAX_BODIES || this.bodies.some(b => b.id === body.id)) return []
    this.bodies.push(copyBody(body))
    return this.record(mergeContacts(this.bodies))
  }

  edit(id: string, patch: BodyPatch) {
    const body = this.bodies.find(b => b.id === id)
    if (!body) return []
    if (patch.mass !== undefined && Number.isFinite(patch.mass) && patch.mass > 0) body.mass = patch.mass
    for (const field of ['position', 'velocity'] as const) {
      for (let k = 0; k < 3; k++) {
        const v = patch[field]?.[k]
        if (typeof v === 'number' && Number.isFinite(v)) {
          if (field === 'position' && body[field][k] !== v) body.trailStart = this.cursor + 1
          body[field][k] = v
        }
      }
    }
    return this.record(mergeContacts(this.bodies))
  }

  trails(prelude: Trails): Trails {
    const result: Trails = {}
    const day = this.tick * DT
    for (const b of this.bodies) {
      const span = Math.max(b.trailDays, 10)
      const oldest = day - span
      const points = result[b.id] = (b.trailStart === undefined ? prelude[b.id] ?? [] : []).filter(p => p.day >= oldest)
      const segment = b.trailStart ?? 0
      for (const p of this.archivedTrails.get(b.id) ?? []) {
        if (p.day >= oldest && p.index >= segment) points.push({day:p.day, position:p.position})
      }
      const stride = trailStride(b)
      const first = Math.max(this.start, segment)
      const firstTick = Math.max(this.frame(first).tick, Math.ceil(oldest / DT))
      for (let tick = Math.ceil(firstTick / stride) * stride; tick < this.tick; tick += stride) {
        const frame = this.frameAtTick(tick, first)
        const sample = frame.bodies.find(other => other.id === b.id)
        if (sample) points.push({ day: tick * DT, position: sample.position })
      }
      points.push({ day, position: b.position })
    }
    return result
  }
}

// Give loaded orbital presets a real past trajectory from the same reversible integrator.
export function warmTrails(initial: Body[], historyDays = 1800): Trails {
  const trails: Trails = {}
  if (initial.length < 2) return trails
  const bodies = initial.map(copyBody)
  const maxDays = Math.min(historyDays, Math.max(...bodies.map(b => b.trailDays)))
  const strides = bodies.map(b => Math.max(1, Math.floor(Math.min(b.trailDays, maxDays) / (160 * DT))))
  for (const b of bodies) trails[b.id] = []
  for (let step = 1; step <= Math.ceil(maxDays / DT); step++) {
    integrate(bodies, -DT, false)
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]
      if (step % strides[i] === 0 && step * DT <= b.trailDays) trails[b.id].push({ day: -step * DT, position: [...b.position] })
    }
  }
  for (const points of Object.values(trails)) points.reverse()
  return trails
}
