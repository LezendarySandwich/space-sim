import test from 'node:test'
import assert from 'node:assert/strict'
import { createPreset, makePlanet } from '../src/presets'
import { copyBody, DT, G, type TrailPoint, type Vec } from '../src/model'
import { relativeTrail } from '../src/relativeTrail'
import { integrate, mergeContacts, prediction } from '../src/physics'
import { Timeline, warmTrails } from '../src/timeline'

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

test('solar prehistory traces the outer orbits with the same Newtonian integrator', () => {
  const bodies = createPreset('solar')
  const unchanged = bodies.map(copyBody)
  const trails = warmTrails(bodies, Infinity)
  assert.deepEqual(bodies,unchanged)
  for (const b of bodies) {
    const path = trails[b.id]
    assert.ok(path[0].day < -0.97 * b.trailDays, b.name)
    assert.ok(path.length >= 150 && path.length <= 200, b.name)
  }
  const neptune = trails.neptune
  let sweep = 0
  for (let i = 1; i < neptune.length; i++) {
    const [x,,z] = neptune[i-1].position, [nx,,nz] = neptune[i].position
    sweep += Math.atan2(x*nz - z*nx,x*nx + z*nz)
  }
  assert.ok(sweep > 5.8 && sweep < 6.5)
  const latest = neptune.at(-1)!
  for (let tick = 0; tick < -latest.day / DT; tick++) integrate(bodies,-DT,false)
  assert.deepEqual(latest.position,bodies.at(-1)!.position)
  console.log({neptuneSeedDays:-neptune[0].day, neptuneArcDegrees:sweep * 180 / Math.PI})
})

test('tap placement gives inclined and polar positions a perpendicular circular speed', () => {
  const star = createPreset('binary')[0]
  star.position = [2, 3, -1]
  star.velocity = [0.013, -0.002, 0.019]
  assert.deepEqual(makePlanet(1, star.position, [star]).velocity, star.velocity)
  const offsets: Vec[] = [[3,4,0], [0,5,0], [0,-5,0], [-1,0,0]]
  for (const offset of offsets) {
    const position = star.position.map((v,i) => v + offset[i]) as Vec
    const body = makePlanet(1, position, [star])
    const v = body.velocity.map((n,i) => n - star.velocity[i])
    const radial = v.reduce((sum,n,i) => sum + n * offset[i], 0)
    assert.ok(Math.abs(radial) < 1e-14)
    assert.ok(Math.abs(Math.hypot(...v) - Math.sqrt(G * star.mass / Math.hypot(...offset))) < 1e-14)
  }
})

test('long drawing trails survive rewind-buffer rollover, same-day edits and branches', () => {
  const body = createPreset('binary')[1]
  body.trailDays = 100
  const rolling = new Timeline([body],11), wide = new Timeline([body],800)
  const seed = {terra:[{day:-1,position:[0,0,1] as Vec}]}
  for (let step = 0; step < 73; step++) {
    if (step % 4 === 0) {
      rolling.edit('terra',{velocity:[step / 100,null,null]})
      wide.edit('terra',{velocity:[step / 100,null,null]})
    }
    rolling.step(); wide.step()
    assert.deepEqual(rolling.trails(seed),wide.trails(seed))
  }
  assert.ok(rolling.start > 0)
  assert.ok(rolling.trails(seed).terra.some(p => p.day < rolling.frame(rolling.start).tick * DT))
  rolling.seek(rolling.start); wide.seek(rolling.cursor)
  assert.deepEqual(rolling.trails(seed),wide.trails(seed))
  rolling.edit('terra',{position:[8,null,null]}); wide.edit('terra',{position:[8,null,null]})
  assert.equal(rolling.trails(seed).terra.length,1)
  for (let i=0; i<38; i++) { rolling.step(); wide.step() }
  assert.deepEqual(rolling.trails(seed),wide.trails(seed))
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
  const work = prediction(bodies, bodies[1])
  let result = work.next()
  while (!result.done) result = work.next()
  const path = result.value
  assert.deepEqual(bodies, before)
  assert.ok(path.length > 10)
  const steps = Math.max(40, Math.min(600, Math.round(bodies[1].trailDays * 0.15 / DT)))
  for (let i = 0; i < steps; i++) integrate(bodies)
  assert.deepEqual(path.at(-1), bodies[1].position)
})

test('moving-frame trails interpolate common dates and clip missing reference history', () => {
  const points: TrailPoint[] = [-1,0,1,1.5,2,3].map(day => ({day,position:[day * 2 + 1, day * 3 - 2, -day + 3]}))
  const anchor: TrailPoint[] = [{day:0,position:[0,0,0]}, {day:2,position:[4,6,-2]}]
  const before = structuredClone(points)
  assert.deepEqual(relativeTrail(points,anchor), [0,1,1.5,2].map(day => ({day,position:[1,-2,3]})))
  assert.deepEqual(relativeTrail(points,[]), [])
  assert.deepEqual(relativeTrail(points,[{day:2,position:[0,0,0]},anchor[1]]), [{day:2,position:[1,-2,3]}])
  assert.deepEqual(points,before)
})

test('a launch forecast in a moving reference follows the integrated separation', () => {
  const bodies = createPreset('binary')
  const boost: Vec = [0.015,0.002,-0.008]
  for (const b of bodies) for (let k = 0; k < 3; k++) b.velocity[k] += boost[k]
  const original = bodies.map(copyBody)
  const work = prediction(bodies,bodies[1],bodies[0].id)
  let result = work.next()
  while (!result.done) result = work.next()
  assert.deepEqual(bodies,original)
  assert.deepEqual(result.value[0],original[1].position)
  const steps = Math.max(40, Math.min(600, Math.round(bodies[1].trailDays * 0.15 / DT)))
  for (let i = 0; i < steps; i++) integrate(bodies)
  const end = result.value.at(-1)!
  for (let k = 0; k < 3; k++) {
    const expected = bodies[1].position[k] - (bodies[0].position[k] - original[0].position[k])
    assert.ok(Math.abs(end[k] - expected) < 1e-13)
  }
})

test('swept contacts catch an entire crossing within one step', () => {
  const bodies = createPreset('binary')
  bodies[0].position = [0,0,0]; bodies[0].velocity = [0,0,0]
  bodies[1].position = [-1,0,0]; bodies[1].velocity = [8,0,0]
  const miss = bodies.map(copyBody)
  miss[1].position[1] = 0.5
  assert.equal(integrate(bodies).length,1)
  assert.equal(bodies.length,1)
  assert.equal(integrate(miss).length,0)
})

test('single-step replays same-day edits and advances one physics tick', () => {
  const t = new Timeline(createPreset('binary'))
  t.edit('terra',{velocity:[0.012,null,null]})
  t.edit('terra',{mass:0.00001})
  t.step()
  const expected = t.bodies.map(copyBody)
  t.seek(0)
  t.step()
  assert.equal(t.tick,1)
  assert.deepEqual(t.bodies,expected)
})

test('teleporting starts a fresh trail and rewinding restores the old one', () => {
  const t = new Timeline(createPreset('binary'))
  const seeds = {terra:[{day:-1,position:[0,0,1] as [number,number,number]}]}
  t.edit('terra',{position:[3,null,null]})
  assert.equal(t.trails(seeds).terra.length,1)
  t.seek(0)
  assert.equal(t.trails(seeds).terra.length,2)
})

test('the circular orbit remains bound over twenty orbital periods', () => {
  const bodies = createPreset('binary')
  const mu = G * (bodies[0].mass + bodies[1].mass)
  const energy = () => {
    const r = Math.hypot(...bodies[1].position.map((v,k) => v - bodies[0].position[k]))
    const speed = Math.hypot(...bodies[1].velocity.map((v,k) => v - bodies[0].velocity[k]))
    return 0.5 * speed * speed - mu / r
  }
  const initial = energy()
  let peakRelativeError = 0
  const steps = Math.ceil(20 * 2 * Math.PI / Math.sqrt(mu) / DT)
  for (let i=0; i<steps; i++) {
    integrate(bodies)
    peakRelativeError = Math.max(peakRelativeError,Math.abs((energy()-initial)/initial))
  }
  console.log({ twentyOrbitEnergyError:peakRelativeError })
  assert.equal(bodies.length,2)
  assert.ok(peakRelativeError < 1e-8)
})


test('launch marks preserve exact same-day before and after states through replay and branching', () => {
  const timeline = new Timeline(createPreset('binary'))
  timeline.step()
  const before = timeline.bodies.map(copyBody)
  const first = makePlanet(1,[3,1,0],timeline.bodies)
  timeline.add(first,'launch')
  const launch = {name:first.name, kind:'launch', day:DT, index:2}
  assert.deepEqual(timeline.lastPlacement,launch)
  const after = timeline.bodies.map(copyBody)
  const second = makePlanet(2,[5,0,1],timeline.bodies)
  timeline.add(second)
  const placement = {name:second.name, kind:'placement', day:DT, index:3}
  for (let i=0;i<40;i++) timeline.step()
  timeline.seek(placement.index-1)
  assert.deepEqual(timeline.lastPlacement,placement)
  assert.deepEqual(timeline.bodies,after)
  timeline.seek(launch.index-1)
  assert.deepEqual(timeline.bodies,before)
  timeline.seek(launch.index)
  timeline.edit(first.id,{velocity:[0,.012,.004]})
  assert.deepEqual(timeline.lastPlacement,launch)
  timeline.seek(launch.index-1)
  timeline.edit(before[0].id,{mass:.997})
  assert.equal(timeline.lastPlacement,undefined)
})

test('launch marks expire when the preceding frame rolls out, including immediate mergers', () => {
  const star = createPreset('binary')[0]
  const timeline = new Timeline([star],5)
  timeline.step()
  const incoming = makePlanet(1,[...star.position],timeline.bodies)
  const before = timeline.bodies.map(copyBody)
  assert.equal(timeline.add(incoming,'launch').length,1)
  const mark = timeline.lastPlacement!
  assert.equal(mark.name,incoming.name)
  const merged = timeline.bodies.map(copyBody)
  timeline.seek(mark.index-1)
  assert.deepEqual(timeline.bodies,before)
  timeline.seek(mark.index)
  assert.deepEqual(timeline.bodies,merged)
  for (let i=0;i<3;i++) timeline.step()
  assert.deepEqual(timeline.lastPlacement,mark)
  timeline.step()
  assert.equal(timeline.start,mark.index)
  assert.equal(timeline.lastPlacement,undefined)
})

test('day graduations correspond to exact recorded indices through same-day edits and seeking', () => {
  const system = new Timeline(createPreset('binary'),40)
  for (let i=0;i<30;i++) {
    system.step()
    if (i===12) for (let edit=0;edit<9;edit++) system.edit(system.bodies[1].id,{mass:.00001})
  }
  const marks=system.dayMarks()
  assert.deepEqual(marks.map(mark=>mark.day),[2,4,6])
  assert.deepEqual(marks.map(mark=>mark.index),[8,25,33])
  system.seek(0)
  assert.deepEqual(system.dayMarks(),marks)
  system.seek(system.end)
  for (let i=0;i<18;i++) system.step()
  for (const mark of system.dayMarks()) {
    assert.equal(system.frame(mark.index).tick*DT,mark.day)
    assert.ok(system.frame(mark.index-1).tick*DT<mark.day)
  }
})
