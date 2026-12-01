import { copyBody, DT, MAX_BODIES, type Body, type BodyPatch, type Collision, type Trails } from './model'
import { integrate, mergeContacts } from './physics'

interface Frame { tick: number; bodies: Body[]; collisions: Collision[] }

// Timeline indices identify actions as well as steps. Two different edits can share a day.
export class Timeline {
  readonly capacity: number
  private frames: (Frame | undefined)[]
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
    this.start = Math.max(this.start, this.end - this.capacity + 1)
    this.frames[this.cursor % this.capacity] = this.capture(collisions)
    return collisions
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
      const span = Math.min(Math.max(b.trailDays, 10), this.capacity * DT)
      const oldest = day - span
      const points = result[b.id] = (this.start === 0 && b.trailStart === undefined ? prelude[b.id] ?? [] : []).filter(p => p.day >= oldest)
      const stride = Math.max(1, Math.floor(span / (150 * DT)))
      // Align sampling to stable indices so a moving trail never shimmers.
      const begin = Math.max(this.start, b.trailStart ?? 0, this.cursor - Math.ceil(span / DT) - 8)
      for (let i = Math.ceil(begin / stride) * stride; i < this.cursor; i += stride) {
        const frame = this.frame(i)
        const sample = frame.bodies.find(other => other.id === b.id)
        if (sample && frame.tick * DT >= oldest) points.push({ day: frame.tick * DT, position: sample.position })
      }
      points.push({ day, position: b.position })
    }
    return result
  }
}

// Give loaded orbital presets a real past trajectory from the same reversible integrator.
export function warmTrails(initial: Body[]): Trails {
  const trails: Trails = {}
  if (initial.length < 2) return trails
  const bodies = initial.map(copyBody)
  const maxDays = Math.min(1800, Math.max(...bodies.map(b => b.trailDays)))
  for (const b of bodies) trails[b.id] = []
  for (let step = 1; step <= Math.ceil(maxDays / DT); step++) {
    integrate(bodies, -DT, false)
    for (const b of bodies) {
      const stride = Math.max(1, Math.floor(Math.min(b.trailDays, maxDays) / (160 * DT)))
      if (step % stride === 0 && step * DT <= b.trailDays) trails[b.id].push({ day: -step * DT, position: [...b.position] })
    }
  }
  for (const points of Object.values(trails)) points.reverse()
  return trails
}
