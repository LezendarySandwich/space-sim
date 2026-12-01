import { G, type Body, type Kind, type PresetId, type Vec } from './model'

export const INNER_PLANETS = new Set(['mercury', 'venus', 'earth', 'mars'])

export const PRESETS: Record<PresetId, { name: string; title: string; extent: number }> = {
  three: { name: 'Three-body', title: 'Three-body system', extent: 3.35 },
  binary: { name: 'Two-body', title: 'Two-body orbit', extent: 1.55 },
  solar: { name: 'Solar System', title: 'Solar System', extent: 34 },
  blank: { name: 'Blank canvas', title: 'Blank canvas', extent: 3.35 },
}

function star(name: string, solar = false): Body {
  return { id: 'sun', name, kind: 'star', color: '#ffc36a', mass: 1, radius: solar ? 0.00465 : 0.23,
    displayRadius: solar ? 0.14 : 0.23, trailDays: 600, position: [0, 0, 0], velocity: [0, 0, 0] }
}

function planet(id: string, name: string, kind: Kind, color: string, mass: number, distance: number,
  phase: number, size: number, inclination = 0, actualRadius = size): Body {
  const cs = Math.cos(phase), sn = Math.sin(phase)
  const rise = Math.sin(inclination), flat = Math.cos(inclination)
  const speed = Math.sqrt(G * (1 + mass) / distance)
  const period = 2 * Math.PI * Math.sqrt(distance ** 3 / (G * (1 + mass)))
  return { id, name, kind, color, mass, radius: actualRadius, displayRadius: size, trailDays: period * 0.975,
    position: [distance * cs, distance * sn * rise, distance * sn * flat],
    velocity: [-speed * sn, speed * cs * rise, speed * cs * flat] }
}

function centerOnBarycenter(bodies: Body[]) {
  const mass = bodies.reduce((sum, b) => sum + b.mass, 0)
  for (const key of ['position', 'velocity'] as const) {
    for (let j = 0; j < 3; j++) {
      const center = bodies.reduce((sum, b) => sum + b.mass * b[key][j], 0) / mass
      for (const b of bodies) b[key][j] -= center
    }
  }
  return bodies
}

export function createPreset(id: PresetId): Body[] {
  if (id === 'blank') return []
  if (id === 'binary') return centerOnBarycenter([star('Sol'), planet('terra', 'Terra', 'ocean', '#62d3cc', 3.0035e-6, 1, 2.36, 0.086)])
  if (id === 'three') {
    const bodies = centerOnBarycenter([
    { ...star('Helios'), radius:.061, displayRadius:.061 },
    planet('pelagos', 'Pelagos', 'ocean', '#58d7c7', 0.0012, 1.54, 2.15, 0.122, 0.16),
    planet('ember', 'Ember', 'rock', '#ea9178', 0.00045, .78, 2.16, .064, -.30),
    ])
    // A shared tilt gives the opening orbits a readable separation from the reference grid.
    const tilt = 0.26
    for (const b of bodies) {
      for (const key of ['position', 'velocity'] as const) {
        const [x, y, z] = b[key]
        b[key] = [x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt), z]
      }
    }
    return bodies
  }
  const bodies = [star('Sun', true),
    planet('mercury', 'Mercury', 'rock', '#c2afa0', 1.66e-7, 0.387, 0.6, 0.018, 0.122, 1.63e-5),
    planet('venus', 'Venus', 'rock', '#efc58b', 2.45e-6, 0.723, 2.2, 0.03, 0.059, 4.05e-5),
    planet('earth', 'Earth', 'ocean', '#5ac5d0', 3.0035e-6, 1, 3.9, 0.031, 0, 4.26e-5),
    planet('mars', 'Mars', 'rock', '#df836c', 3.23e-7, 1.524, 5.8, 0.024, 0.032, 2.27e-5),
    planet('jupiter', 'Jupiter', 'gas', '#d8aa81', 0.0009546, 5.203, 2.45, 0.16, 0.023, 0.000478),
    planet('saturn', 'Saturn', 'gas', '#deca99', 0.0002858, 9.54, -0.55, 0.134, 0.043, 0.000403),
    planet('uranus', 'Uranus', 'ice', '#8cd3dd', 0.0000437, 19.19, 3.34, 0.09, 0.013, 0.000171),
    planet('neptune', 'Neptune', 'ice', '#7298f2', 0.0000515, 30.07, 0.48, 0.086, 0.031, 0.000166),
  ]
  bodies[6].ringed = true
  return centerOnBarycenter(bodies)
}

export const NEW_PLANET_RADIUS = 0.085

const additions = [
  ['Vega', 'ice', '#9ab9f5'], ['Aster', 'rock', '#ddb18a'], ['Lyra', 'ocean', '#7ad8b5'], ['Iris', 'gas', '#b59de2'],
] as const

export function makePlanet(serial: number, position: Vec, bodies: Body[]): Body {
  if (!bodies.length) return { ...star('Sol'), id: 'user-' + serial, position: [...position] }
  const [base, kind, color] = additions[(serial - 1) % additions.length]
  const name = serial > additions.length ? base + ' ' + Math.ceil(serial / additions.length) : base
  let primary: Body | undefined
  let strongest = 0
  for (const candidate of bodies) {
    const r = Math.hypot(...position.map((v, i) => v - candidate.position[i]))
    const force = candidate.mass / Math.max(r * r, 0.001)
    if (force > strongest) { strongest = force; primary = candidate }
  }
  const velocity: Vec = [0, 0, 0]
  let trailDays = 400
  if (primary) {
    const dx = position[0] - primary.position[0], dy = position[1] - primary.position[1], dz = position[2] - primary.position[2]
    const horizontal = Math.hypot(dx, dz)
    const separation = Math.hypot(horizontal, dy)
    const r = Math.max(0.02, separation)
    const speed = Math.sqrt(G * primary.mass / r)
    const tangentialSpeed = speed * (separation / r)
    // Directly above or below the attractor, any horizontal tangent is perpendicular to the radius.
    velocity[0] = primary.velocity[0] + tangentialSpeed * (horizontal ? -dz / horizontal : 1)
    velocity[1] = primary.velocity[1]
    velocity[2] = primary.velocity[2] + tangentialSpeed * (horizontal ? dx / horizontal : 0)
    trailDays = 2 * Math.PI * r / speed
  }
  return { id: 'user-' + serial, name, kind, color, mass: 0.0003, position, velocity,
    radius: NEW_PLANET_RADIUS, displayRadius: NEW_PLANET_RADIUS, trailDays }
}
