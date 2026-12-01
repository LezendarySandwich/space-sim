import test from 'node:test'
import assert from 'node:assert/strict'
import { createPreset } from '../src/presets'
import { copyBody, DT, G } from '../src/model'
import { integrate, mergeContacts, predict } from '../src/physics'
import { Timeline } from '../src/timeline'

test('a circular two-body orbit returns after its analytical period', () => {
  const bodies = createPreset('binary')
  const total = bodies[0].mass + bodies[1].mass
  const period = 2 * Math.PI / Math.sqrt(G * total)
  const relative = () => bodies[1].position.map((v, i) => v - bodies[0].position[i])
  const start = relative()
  let maxRadiusError = 0
  const steps = Math.floor(period / DT)
  for (let i = 0; i < steps; i++) {
    integrate(bodies)
    maxRadiusError = Math.max(maxRadiusError, Math.abs(Math.hypot(...relative()) - 1))
  }
  integrate(bodies, period - steps * DT)
  const closure = Math.hypot(...relative().map((v, i) => v - start[i]))
  console.log({ periodDays: period, maxRadiusErrorAU: maxRadiusError, closureAU: closure })
  assert.ok(maxRadiusError < 0.00002 && closure < 0.0001)
})

test('a merge conserves mass and linear momentum and fires once', () => {
  const bodies = createPreset('binary')
  bodies[1].position = [...bodies[0].position]
  const mass = bodies.reduce((sum, b) => sum + b.mass, 0)
  const momentum = bodies[0].velocity.map((_, k) => bodies.reduce((sum, b) => sum + b.mass * b.velocity[k], 0))
  assert.equal(mergeContacts(bodies).length, 1)
  assert.equal(bodies[0].mass, mass)
  assert.deepEqual(bodies[0].velocity.map(v => v * mass), momentum)
  assert.equal(integrate(bodies).length, 0)
})

test('rewind replays identical states and edits replace only the future', () => {
  const t = new Timeline(createPreset('three'), 30)
  for (let i = 0; i < 40; i++) t.step()
  const future = t.bodies.map(copyBody)
  assert.equal(t.start, 11)
  t.seek(32)
  for (let i = 0; i < 8; i++) t.step()
  assert.deepEqual(t.bodies, future)
  t.seek(32)
  t.edit('pelagos', { velocity: [0.04, null, null] })
  assert.equal(t.end, 33)
  for (let i = 0; i < 8; i++) t.step()
  assert.notDeepEqual(t.bodies[1].position, future[1].position)
})

test('a prediction leaves live state intact and predicts the actual integrator', () => {
  const bodies = createPreset('three'), before = bodies.map(copyBody)
  const path = predict(bodies, bodies[1])
  assert.deepEqual(bodies, before)
  assert.ok(path.length > 10)
  const steps = Math.max(40, Math.min(600, Math.round(bodies[1].trailDays * 0.15 / DT)))
  for (let i = 0; i < steps; i++) integrate(bodies)
  assert.deepEqual(path.at(-1), bodies[1].position)
})
