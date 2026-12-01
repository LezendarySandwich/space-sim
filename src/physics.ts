import { copyBody, DT, G, type Body, type Collision, type Vec } from './model'

function accelerate(bodies: Body[]): Vec[] {
  const acceleration = bodies.map((): Vec => [0, 0, 0])
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j]
      const x = b.position[0] - a.position[0], y = b.position[1] - a.position[1], z = b.position[2] - a.position[2]
      const r2 = Math.max(x * x + y * y + z * z, 1e-16)
      const gravity = G / (r2 * Math.sqrt(r2))
      const fa = gravity * b.mass, fb = gravity * a.mass
      acceleration[i][0] += x * fa; acceleration[i][1] += y * fa; acceleration[i][2] += z * fa
      acceleration[j][0] -= x * fb; acceleration[j][1] -= y * fb; acceleration[j][2] -= z * fb
    }
  }
  return acceleration
}

function mergePair(bodies: Body[], first: number, second: number): Collision {
  const a = bodies[first], b = bodies[second]
  const merged = copyBody(a.mass >= b.mass ? a : b)
  merged.mass = a.mass + b.mass
  for (let k = 0; k < 3; k++) {
    merged.position[k] = (a.mass * a.position[k] + b.mass * b.position[k]) / merged.mass
    merged.velocity[k] = (a.mass * a.velocity[k] + b.mass * b.velocity[k]) / merged.mass
  }
  merged.radius = Math.cbrt(a.radius ** 3 + b.radius ** 3)
  merged.displayRadius = Math.cbrt(a.displayRadius ** 3 + b.displayRadius ** 3)
  bodies[first] = merged
  bodies.splice(second, 1)
  return { id:merged.id, position:[...merged.position], color:merged.color, names:[a.name,b.name] }
}

export function mergeContacts(bodies: Body[]): Collision[] {
  const events: Collision[] = []
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j]
      const x = a.position[0]-b.position[0], y = a.position[1]-b.position[1], z = a.position[2]-b.position[2]
      if (x*x + y*y + z*z > (a.radius + b.radius)**2) continue
      events.push(mergePair(bodies,i,j))
      i = -1 // The larger merged body may now touch one already visited.
      break
    }
  }
  return events
}

function kick(bodies: Body[], halfStep: number) {
  const acceleration = accelerate(bodies)
  for (let i = 0; i < bodies.length; i++) {
    for (let k = 0; k < 3; k++) bodies[i].velocity[k] += acceleration[i][k] * halfStep
  }
}

function drift(bodies: Body[], days: number) {
  for (const body of bodies) {
    for (let k = 0; k < 3; k++) body.position[k] += days * body.velocity[k]
  }
}

// The Verlet drift has constant velocities. Solve sphere contact along that segment
// so a fast body cannot jump straight through another between two sampled positions.
function firstContact(bodies: Body[], remaining: number) {
  let earliest: { first:number; second:number; time:number } | undefined
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j]
      const x = b.position[0] - a.position[0], y = b.position[1] - a.position[1], z = b.position[2] - a.position[2]
      const vx = b.velocity[0] - a.velocity[0], vy = b.velocity[1] - a.velocity[1], vz = b.velocity[2] - a.velocity[2]
      const gap = x * x + y * y + z * z - (a.radius + b.radius) ** 2
      if (gap <= 0) return {first:i,second:j,time:0}
      const dot = x * vx + y * vy + z * vz
      if (dot >= 0) continue
      const discriminant = dot * dot - (vx * vx + vy * vy + vz * vz) * gap
      if (discriminant < 0) continue
      const time = gap / (-dot + Math.sqrt(discriminant))
      if (time <= remaining && (!earliest || time < earliest.time)) earliest = {first:i,second:j,time}
    }
  }
  return earliest
}

export function integrate(bodies: Body[], dt = DT, collisions = true): Collision[] {
  const events = collisions ? mergeContacts(bodies) : []
  kick(bodies, dt * 0.5)
  let remaining = dt
  if (collisions) {
    let contact
    while ((contact = firstContact(bodies, remaining))) {
      drift(bodies,contact.time)
      events.push(mergePair(bodies,contact.first,contact.second))
      remaining -= contact.time
    }
  }
  drift(bodies,remaining)
  kick(bodies, dt * 0.5)
  return events
}

export function* prediction(bodies: Body[], candidate: Body, reference?: string): Generator<void, Vec[]> {
  const others = bodies.filter(b => b.id !== candidate.id).map(copyBody)
  const anchor = others.find(b => b.id === reference)
  const initialAnchor: Vec | undefined = anchor ? [...anchor.position] : undefined
  const target = copyBody(candidate)
  others.push(target)
  const path: Vec[] = [[...target.position]]
  const steps = Math.max(40, Math.min(600, Math.round(candidate.trailDays * 0.15 / DT)))
  const stride = Math.ceil(steps / 65)
  for (let i = 1; i <= steps; i++) {
    integrate(others)
    if (!others.includes(target) || (anchor && !others.includes(anchor))) break
    if (i % stride === 0 || i === steps) {
      const point: Vec = [...target.position]
      if (anchor && initialAnchor) {
        for (let k = 0; k < 3; k++) point[k] -= anchor.position[k] - initialAnchor[k]
      }
      path.push(point)
    }
    if (i % 8 === 0) yield
  }
  return path
}
