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

export function mergeContacts(bodies: Body[]): Collision[] {
  const events: Collision[] = []
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j]
      const r = Math.hypot(...a.position.map((v, k) => v - b.position[k]))
      if (r > a.radius + b.radius) continue
      const survivor = a.mass >= b.mass ? a : b
      const merged = copyBody(survivor)
      merged.mass = a.mass + b.mass
      for (let k = 0; k < 3; k++) {
        merged.position[k] = (a.mass * a.position[k] + b.mass * b.position[k]) / merged.mass
        merged.velocity[k] = (a.mass * a.velocity[k] + b.mass * b.velocity[k]) / merged.mass
      }
      merged.radius = Math.cbrt(a.radius ** 3 + b.radius ** 3)
      merged.displayRadius = Math.cbrt(a.displayRadius ** 3 + b.displayRadius ** 3)
      bodies[i] = merged
      bodies.splice(j, 1)
      events.push({ id: merged.id, position: [...merged.position], color: merged.color, names: [a.name, b.name] })
      i = -1 // A larger merged body may touch one already visited.
      break
    }
  }
  return events
}

// Kick–drift–kick (velocity Verlet). Forces always use a common set of positions.
export function integrate(bodies: Body[], dt = DT, collisions = true): Collision[] {
  const events = collisions ? mergeContacts(bodies) : []
  const before = accelerate(bodies)
  for (let i = 0; i < bodies.length; i++) {
    for (let k = 0; k < 3; k++) {
      bodies[i].velocity[k] += before[i][k] * dt * 0.5
      bodies[i].position[k] += bodies[i].velocity[k] * dt
    }
  }
  if (collisions) events.push(...mergeContacts(bodies))
  const after = accelerate(bodies)
  for (let i = 0; i < bodies.length; i++) {
    for (let k = 0; k < 3; k++) bodies[i].velocity[k] += after[i][k] * dt * 0.5
  }
  return events
}

export function predict(bodies: Body[], candidate: Body): Vec[] {
  const others = bodies.filter(b => b.id !== candidate.id).map(copyBody)
  const target = copyBody(candidate)
  others.push(target)
  const path: Vec[] = [[...target.position]]
  const steps = Math.max(40, Math.min(600, Math.round(candidate.trailDays * 0.15 / DT)))
  const stride = Math.ceil(steps / 65)
  for (let i = 1; i <= steps; i++) {
    const events = integrate(others)
    if (!others.includes(target) || events.some(e => e.id === target.id)) break
    if (i % stride === 0 || i === steps) path.push([...target.position])
  }
  return path
}
