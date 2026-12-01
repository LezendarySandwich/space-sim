import { test, expect, type Page, type TestInfo } from '@playwright/test'
import { resolve } from 'node:path'
import type { State, WorkerMessage } from '../../src/model'

// Observe the public worker boundary without changing application state.
declare global {
  interface Window {
    testOrbit: { state?: State; previews: number; lastPreview: number; hits: number; oscillators: number; contexts: AudioContext[]; acks: number[]; pauseRequested: number }
  }
}

async function openSandbox(page: Page) {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const url = new URL(request.url())
    if (url.protocol.startsWith('http') && url.hostname !== '127.0.0.1') errors.push('External request to ' + url.origin)
  })
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  await page.addInitScript(() => {
    const seen = window.testOrbit = { state: undefined as State | undefined, previews:0, lastPreview:0, hits:0, oscillators:0, contexts:[] as AudioContext[], acks:[] as number[], pauseRequested:0 }
    const RealWorker = window.Worker
    window.Worker = class extends RealWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url,options)
        this.addEventListener('message', (event: MessageEvent<WorkerMessage>) => {
          if (event.data.type === 'state') {
            seen.state = event.data.state
            seen.hits += seen.state.collisions.length
            if (seen.pauseRequested && !seen.state.playing) { seen.acks.push(performance.now()-seen.pauseRequested); seen.pauseRequested = 0 }
          } else { seen.previews++; seen.lastPreview = event.data.path.length }
        })
      }
    }
    window.AudioContext = class extends AudioContext {
      constructor(options?: AudioContextOptions) { super(options); seen.contexts.push(this) }
      createOscillator() { seen.oscillators++; return super.createOscillator() }
    }
    document.addEventListener('click', e => {
      if ((e.target as Element).closest('#play') && seen.state?.playing) seen.pauseRequested = performance.now()
    }, {capture:true})
  })
  await page.goto('./')
  await expect(page.locator('#run-state')).toHaveText('RUNNING')
  await expect(page.locator('#body-list .body-row')).toHaveCount(3)
  await page.waitForFunction(() => (window.testOrbit.state?.day ?? 0) >= 0.5)
  return errors
}

async function saveView(page: Page, info: TestInfo, name: string) {
  const path = process.env.ORBITAL_CAPTURES ? resolve(process.env.ORBITAL_CAPTURES, name + '.png') : info.outputPath(name + '.png')
  await page.screenshot({path,animations:'disabled'})
  await info.attach(name, {path,contentType:'image/png'})
}

test('desktop opens directly into the running, editable three-body preset', async ({page},info) => {
  await page.setViewportSize({width:1440,height:900})
  const errors = await openSandbox(page)
  await expect(page.getByRole('heading',{name:'Three-body system'})).toBeVisible()
  await expect(page.getByRole('button',{name:'Add body',exact:false}).first()).toBeVisible()
  await expect(page.locator('.desktop-hint')).toContainText('Select a body to edit')
  await expect(page.locator('.body-label:visible')).toHaveCount(3)
  await saveView(page, info, 'desktop')
  await expect(page.locator('#space-canvas')).toBeVisible()
  expect(page.workers()).toHaveLength(1)
  const center = await pointOnStage(page,0.5,0.5)
  await page.mouse.click(center.x,center.y)
  await expect(page.locator('#inspector-name')).toHaveText('Helios')
  expect(errors).toEqual([])
})

async function current(page: Page) {
  return page.evaluate(() => {
    const s = window.testOrbit.state!
    return { bodies:s.bodies, day:s.day, start:s.start, end:s.end, cursor:s.cursor, playing:s.playing, speed:s.speed, revision:s.revision }
  })
}

async function pointOnStage(page:Page, fx:number, fy:number) {
  const rect = (await page.locator('#stage').boundingBox())!
  return { x:rect.x + rect.width*fx, y:rect.y + rect.height*fy }
}

test('live playback stays calm and opening history freezes the ruler', async ({page}, info) => {
  const errors = await openSandbox(page)
  const history = page.getByRole('button',{name:'History',exact:true})
  const ruler = page.getByRole('slider',{name:'Rewind history'})
  await expect(ruler).toBeHidden()
  await expect(page.locator('#day-output')).toHaveText(/^\d+$/)
  const pace = await page.evaluate(async () => {
    const start = window.testOrbit.state!.day, began = performance.now()
    await new Promise(resolve => setTimeout(resolve, 1550))
    return (window.testOrbit.state!.day - start) * 1000 / (performance.now() - began)
  })
  expect(pace).toBeGreaterThan(1.35)
  expect(pace).toBeLessThan(2.65)
  await history.click()
  await expect(page.locator('#run-state')).toHaveText('PAUSED')
  await expect(ruler).toBeVisible()
  const paused = await current(page)
  const max = await ruler.getAttribute('max')
  await page.waitForTimeout(420)
  expect((await current(page)).day).toBe(paused.day)
  await expect(ruler).toHaveAttribute('max',max!)
  await saveView(page,info,'history')
  await ruler.focus()
  await page.keyboard.press('ArrowLeft')
  await expect.poll(async () => (await current(page)).day).toBe(paused.day - 0.25)
  await page.getByRole('button',{name:'Play simulation'}).click()
  await expect(ruler).toBeHidden()
  await expect.poll(async () => (await current(page)).day).toBeGreaterThan(paused.day)
  expect(errors).toEqual([])
})

test('camera references, close-up, pan, zoom and Home work independently of editing', async ({page}, info) => {
  await page.setViewportSize({width:1440,height:900})
  const errors = await openSandbox(page)
  await page.getByRole('button',{name:'Pause simulation'}).click()
  const reference = page.locator('#reference-toggle')
  await reference.click()
  await page.locator('#reference-list').getByRole('button',{name:'Pelagos'}).click()
  await page.locator('.body-row[data-body="ember"]').click()
  await expect(page.locator('#inspector-name')).toHaveText('Ember')
  await expect(reference).toHaveAccessibleName('Camera reference, Pelagos')
  await page.getByRole('button',{name:'Close inspector'}).click()
  await reference.click()
  await page.getByRole('button',{name:'View close-up'}).click()
  const zoom = () => page.locator('#zoom-level').evaluate(node => Number.parseFloat(node.textContent!))
  await expect.poll(zoom).toBeGreaterThan(3)
  const centered = () => page.locator('.selection-ring').evaluate(node => {
    const ring = node.getBoundingClientRect(), stage = document.getElementById('stage')!.getBoundingClientRect()
    return { offset:Math.hypot(ring.x+ring.width/2-stage.x-stage.width/2, ring.y+ring.height/2-stage.y-stage.height/2),
      fraction:ring.width/Math.min(stage.width,stage.height) }
  })
  await expect.poll(async () => (await centered()).offset).toBeLessThan(3)
  await expect.poll(async () => (await centered()).fraction).toBeGreaterThan(0.28)
  await saveView(page,info,'closeup')
  await reference.click()
  await page.locator('#reference-list').getByRole('button',{name:'Free camera'}).click()
  await reference.click()
  await page.locator('#reference-list').getByRole('button',{name:'Pelagos'}).click()
  await page.getByRole('button',{name:'Pan camera'}).click()
  const start = await pointOnStage(page,.38,.65)
  await page.mouse.move(start.x,start.y); await page.mouse.down()
  await page.mouse.move(start.x+68,start.y-38,{steps:5}); await page.mouse.up()
  await expect(reference).toHaveAccessibleName('Camera reference, Free camera')
  await page.getByRole('button',{name:'Fit system to view'}).click()
  await expect(reference).toHaveAccessibleName('Camera reference, System center')
  await expect.poll(zoom).toBe(1)
  await page.getByRole('button',{name:'Zoom in',exact:true}).click()
  await expect.poll(zoom).toBeGreaterThan(1.3)
  await page.keyboard.press('-')
  await expect.poll(zoom).toBe(1)
  await page.getByRole('button',{name:'3D view'}).click()
  await page.getByRole('button',{name:'Top-down',exact:true}).click()
  await expect(page.locator('#view-name')).toHaveText('Top-down')
  await page.getByRole('button',{name:'Orbit camera'}).click()
  await expect(page.getByRole('button',{name:'Orbit camera'})).toHaveAttribute('aria-pressed','true')
  expect(errors).toEqual([])
})

test('aim, add during play, fast-forward, scrub, then take a different path', async ({page},info) => {
  await page.setViewportSize({width:1280,height:800})
  const errors = await openSandbox(page)
  await page.locator('[data-preset="three"]').click()
  await page.locator('.body-row[data-body="pelagos"]').click()
  const first = await current(page)
  await page.getByRole('button',{name:'Aim velocity',exact:true}).click()
  const handle = page.getByRole('button',{name:'Drag velocity handle'})
  const tip = (await handle.boundingBox())!
  const x = tip.x + tip.width/2, y = tip.y + tip.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x-40,y+24,{steps:4})
  await page.waitForFunction(() => window.testOrbit.lastPreview > 3)
  await expect(page.locator('#mode-banner')).toContainText('velocity')
  await saveView(page,info,'aiming')
  await page.mouse.up()
  await expect(page.locator('#toast')).toHaveText('Velocity updated')
  await expect.poll(async () => (await current(page)).revision).toBeGreaterThan(first.revision)
  const aimed = await current(page)
  expect(aimed.playing).toBe(true)
  expect(Math.abs(aimed.bodies[1].velocity[0]-first.bodies[1].velocity[0])).toBeGreaterThan(0.002)

  await page.locator('#add-body').click()
  const drop = await pointOnStage(page,0.32,0.68)
  await page.mouse.move(drop.x,drop.y)
  await page.mouse.down()
  await page.mouse.move(drop.x+68,drop.y-31,{steps:5})
  await page.mouse.up()
  await expect(page.locator('#body-list .body-row')).toHaveCount(4)
  await expect(page.locator('#run-state')).toHaveText('RUNNING')
  await page.getByRole('button',{name:'Pause simulation'}).click()
  await expect(page.locator('#run-state')).toHaveText('PAUSED')
  const paused = await current(page)
  await page.locator('#reference-toggle').click()
  await page.locator('#reference-list').getByRole('button',{name:'Vega'}).click()
  for (const speed of [0.25,4,16]) {
    await page.getByRole('button',{name:speed+' times speed',exact:true}).click()
    await expect.poll(async () => (await current(page)).speed).toBe(speed)
    const changed = await current(page)
    expect(changed.bodies.map(b => b.velocity)).toEqual(paused.bodies.map(b => b.velocity))
    expect(changed.day).toBe(paused.day)
  }
  await page.getByRole('button',{name:'Single step'}).click()
  await expect.poll(async () => (await current(page)).day).toBe(paused.day+0.25)
  await page.getByRole('button',{name:'Play simulation'}).click()
  await page.waitForFunction(start => window.testOrbit.state!.day > start + 18,paused.day)
  await page.getByRole('button',{name:'Pause simulation'}).click()
  await expect(page.locator('#run-state')).toHaveText('PAUSED')
  const future = await current(page)
  const ack = await page.evaluate(() => window.testOrbit.acks.at(-1)!)
  console.log('16× pause acknowledgement (ms):',Math.round(ack))
  expect(ack).toBeLessThan(600)

  await page.getByRole('button',{name:'History',exact:true}).click()
  const timeline = page.getByRole('slider',{name:'Rewind history'})
  await timeline.focus()
  await page.keyboard.press('Home')
  await expect.poll(async () => (await current(page)).day).toBe(0)
  await expect(page.locator('#body-list .body-row')).toHaveCount(3)
  await expect(page.locator('#reference-toggle')).toHaveAccessibleName('Camera reference, System center')
  await page.keyboard.press('End')
  await expect.poll(async () => (await current(page)).cursor).toBe(future.cursor)
  expect((await current(page)).bodies).toEqual(future.bodies)
  await page.getByRole('button',{name:'Rewind to start'}).click()
  await expect(page.locator('#body-list .body-row')).toHaveCount(3)
  await page.locator('.body-row[data-body="pelagos"]').click()
  await page.getByRole('spinbutton',{name:'velocity X',exact:true}).fill('0.029125')
  await page.getByRole('button',{name:'Apply changes'}).click()
  await expect.poll(async () => (await current(page)).bodies[1].velocity[0]).toBe(0.029125)
  const branched = await current(page)
  expect(branched.end).toBeLessThan(future.end)
  expect(branched.bodies[1].velocity[0]).toBe(0.029125)
  await page.getByRole('button',{name:'Single step'}).click()
  await expect.poll(async () => (await current(page)).day).toBe(0.25)
  expect((await current(page)).bodies[1].position[0]).toBeGreaterThan(branched.bodies[1].position[0])
  expect(errors).toEqual([])
})

test('presets, display, follow, accurate edits, and one collision with rewind', async ({page}) => {
  await page.setViewportSize({width:1160,height:768})
  const errors = await openSandbox(page)
  await page.getByRole('button',{name:'Two-body',exact:true}).click()
  await expect(page.locator('.body-row')).toHaveCount(2)
  await expect(page.getByRole('button',{name:'Inspect Sol',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Solar System',exact:true}).click()
  await expect(page.locator('.body-row')).toHaveCount(9)
  await expect(page.getByRole('button',{name:'Inspect Sun',exact:true})).toBeAttached()
  await page.locator('.body-row[data-body="neptune"]').click()
  await page.getByRole('button',{name:'Follow',exact:true}).click()
  await expect(page.getByRole('button',{name:'Following',exact:true})).toHaveAttribute('aria-pressed','true')
  const centerOffset = () => page.locator('.body-label[data-body="neptune"]').evaluate(label => {
    const r = label.getBoundingClientRect(), s = document.getElementById('stage')!.getBoundingClientRect()
    return Math.abs(r.left - (s.left+s.width/2))
  })
  await expect.poll(centerOffset).toBeLessThan(55)
  await page.getByRole('button',{name:'Close inspector'}).click()
  await page.getByRole('switch',{name:'Body labels'}).click()
  await expect(page.locator('.body-label:visible')).toHaveCount(0)
  await page.getByRole('switch',{name:'Body labels'}).click()
  await page.getByRole('switch',{name:'Orbit trails'}).click()
  await expect(page.getByRole('switch',{name:'Orbit trails'})).toHaveAttribute('aria-checked','false')
  await page.getByRole('switch',{name:'Orbit trails'}).click()
  await page.getByRole('button',{name:'3D view'}).click()
  await page.getByRole('button',{name:'Top-down',exact:true}).click()
  await page.getByRole('button',{name:'Zoom in'}).click()
  await page.getByRole('button',{name:'Fit system to view'}).click()

  await page.getByRole('button',{name:'Blank canvas',exact:true}).click()
  await expect(page.locator('.body-row')).toHaveCount(0)
  await expect(page.getByRole('heading',{name:'Create a system'})).toBeVisible()
  const p = await pointOnStage(page,0.43,0.49)
  await page.locator('#first-body').click()
  await page.mouse.click(p.x,p.y)
  await expect(page.locator('.body-row')).toHaveCount(1)
  await page.locator('.body-row').click()
  await page.getByLabel('Mass',{exact:false}).fill('1.25')
  await page.getByRole('spinbutton',{name:'position Y',exact:true}).fill('0.004')
  await page.getByRole('spinbutton',{name:'velocity Y',exact:true}).fill('0.000153')
  await page.getByRole('button',{name:'Apply changes'}).click()
  await expect.poll(async () => (await current(page)).bodies[0].mass).toBe(1.25)
  const edited = await current(page)
  expect(edited.bodies[0].mass).toBe(1.25)
  expect(edited.bodies[0].position[1]).toBe(0.004)
  expect(edited.bodies[0].velocity[1]).toBe(0.000153)

  await page.locator('#add-body').click()
  await page.mouse.click(p.x,p.y)
  await expect(page.locator('#toast')).toContainText('merged')
  await expect(page.locator('.body-row')).toHaveCount(1)
  const merged = await current(page)
  expect(merged.bodies[0].mass).toBeCloseTo(1.2503,8)
  expect(await page.evaluate(() => window.testOrbit.hits)).toBe(1)
  await page.getByRole('button',{name:'Single step'}).click()
  await expect.poll(async () => (await current(page)).cursor).toBe(merged.cursor+1)
  expect(await page.evaluate(() => window.testOrbit.hits)).toBe(1)
  await page.getByRole('button',{name:'History',exact:true}).click()
  const scrub = page.getByRole('slider',{name:'Rewind history'})
  await scrub.focus()
  await page.keyboard.press('ArrowLeft')
  await expect.poll(async () => (await current(page)).cursor).toBe(merged.cursor)
  await page.keyboard.press('ArrowLeft')
  await expect.poll(async () => (await current(page)).bodies[0]?.mass).toBe(1.25)
  expect(errors).toEqual([])
})

test.describe('touch controls', () => {
  test.use({ viewport:{width:390,height:844}, deviceScaleFactor:2, isMobile:true, hasTouch:true })
  test('touch placement, camera, guide, branching, and persistent sound settings', async ({page},info) => {
    const errors = await openSandbox(page)
    await expect(page.getByRole('button',{name:'System',exact:true})).toBeVisible()
    await expect(page.getByRole('button',{name:'Add body',exact:true})).toBeVisible()
    await expect(page.locator('.touch-hint')).toContainText('Tap a body to edit')
    await expect(page.locator('.touch-hint')).toContainText('Pinch to zoom')
    await expect(page.locator('#mobile-add')).toHaveText('Add body')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await saveView(page,info,'touch')
    await page.locator('#reference-toggle').tap()
    await page.locator('#reference-list').getByRole('button',{name:'Ember'}).tap()
    await expect(page.locator('#reference-toggle')).toHaveAccessibleName('Camera reference, Ember')
    await page.getByRole('button',{name:'Zoom in',exact:true}).tap()
    await expect.poll(() => page.locator('#zoom-level').evaluate(node => Number.parseFloat(node.textContent!))).toBeGreaterThan(1.2)
    await page.getByRole('button',{name:'Fit system to view'}).tap()
    await expect(page.locator('#reference-toggle')).toHaveAccessibleName('Camera reference, System center')
    await page.getByRole('button',{name:'Open sandbox guide'}).tap()
    await expect(page.getByRole('dialog')).toContainText('Drag its velocity handle')
    await page.getByRole('button',{name:'Back to sandbox'}).tap()
    await page.getByRole('button',{name:'System',exact:true}).tap()
    await page.locator('.body-row[data-body="pelagos"]').tap()
    await expect(page.locator('#inspector')).toBeVisible()
    await page.getByRole('button',{name:'Aim velocity',exact:true}).tap()
    const session = await page.context().newCDPSession(page)
    async function swipe(x:number,y:number,dx:number,dy:number) {
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
      for (let i=1;i<=5;i++) await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/5,y:y+dy*i/5}]})
      await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    }
    const h = (await page.getByRole('button',{name:'Drag velocity handle'}).boundingBox())!
    await swipe(h.x+h.width/2,h.y+h.height/2,21,-26)
    await expect(page.locator('#toast')).toHaveText('Velocity updated')
    await page.getByRole('button',{name:'Add body',exact:true}).tap()
    const drop = await pointOnStage(page,0.28,0.62)
    await swipe(drop.x,drop.y,43,-20)
    await expect(page.locator('.body-row')).toHaveCount(4)
    await expect(page.locator('#run-state')).toHaveText('RUNNING')
    await page.getByRole('button',{name:'16 times speed'}).tap()
    await expect.poll(async () => (await current(page)).speed).toBe(16)
    await page.waitForFunction(() => window.testOrbit.state!.day > 30)
    await page.getByRole('button',{name:'History',exact:true}).tap()
    const bar = (await page.getByRole('slider',{name:'Rewind history'}).boundingBox())!
    await page.touchscreen.tap(bar.x+bar.width*0.35,bar.y+bar.height/2)
    await expect(page.locator('#run-state')).toHaveText('PAUSED')
    await expect.poll(async () => { const s=await current(page); return s.cursor > s.start && s.cursor < s.end }).toBe(true)
    await page.getByRole('button',{name:'Rewind to start'}).tap()
    await expect.poll(async () => (await current(page)).day).toBe(0)
    await expect(page.locator('.body-row')).toHaveCount(3)
    const axis = page.locator('#axis-x path')
    const before = await axis.getAttribute('d')
    await swipe(drop.x,drop.y,59,27)
    await expect.poll(() => axis.getAttribute('d')).not.toBe(before)
    const labelDistance = () => page.evaluate(() => {
      const a = document.querySelector('.body-label[data-body="sun"]')!.getBoundingClientRect()
      const b = document.querySelector('.body-label[data-body="pelagos"]')!.getBoundingClientRect()
      return Math.hypot(a.x-b.x,a.y-b.y)
    })
    const previousDistance = await labelDistance()
    const pinch = await pointOnStage(page,0.46,0.4)
    const fingers = (spread:number) => [{x:pinch.x-spread,y:pinch.y,id:0},{x:pinch.x+spread,y:pinch.y,id:1}]
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:fingers(22)})
    for (const spread of [28,35,43,52]) await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:fingers(spread)})
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await expect.poll(labelDistance).toBeGreaterThan(previousDistance*1.25)
    await page.getByRole('button',{name:'Fit system to view'}).tap()
    await page.getByRole('button',{name:'Add body',exact:true}).tap()
    await page.touchscreen.tap(drop.x+10,drop.y-22)
    await expect(page.locator('.body-row')).toHaveCount(4)
    await page.getByRole('button',{name:'Sound settings'}).tap()
    await expect(page.locator('#audio-panel')).toBeVisible()
    const volume = (await page.getByRole('slider',{name:'Sound volume'}).boundingBox())!
    await page.touchscreen.tap(volume.x+volume.width*0.29,volume.y+volume.height/2)
    const storedVolume = await page.locator('#volume').inputValue()
    expect(Number(storedVolume)).toBeGreaterThan(0)
    expect(Number(storedVolume)).toBeLessThan(50)
    await page.getByRole('switch',{name:'Mute effects'}).tap()
    await expect(page.getByRole('switch',{name:'Mute effects'})).toHaveAttribute('aria-checked','true')
    expect(await page.evaluate(() => window.testOrbit.contexts.some(c => c.state === 'running'))).toBe(true)
    await page.reload()
    await page.getByRole('button',{name:'Sound settings'}).tap()
    await expect(page.getByRole('switch',{name:'Mute effects'})).toHaveAttribute('aria-checked','true')
    await expect(page.locator('#volume')).toHaveValue(storedVolume)
    expect(errors).toEqual([])
  })
})

test('desktop sound unlocks on a gesture and only discrete actions synthesize effects', async ({page}) => {
  const errors = await openSandbox(page)
  const tones = () => page.evaluate(() => window.testOrbit.oscillators)
  expect(await page.evaluate(() => window.testOrbit.contexts.length)).toBe(0)
  await page.getByRole('button',{name:'Sound settings'}).click()
  await expect.poll(() => page.evaluate(() => window.testOrbit.contexts[0]?.state)).toBe('running')
  await expect(page.getByRole('slider',{name:'Sound volume'})).toHaveValue('55')
  await page.getByRole('slider',{name:'Sound volume'}).focus()
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('#volume-value')).toHaveText('54%')
  await page.getByRole('switch',{name:'Mute effects'}).click()
  await page.getByRole('button',{name:'Blank canvas',exact:true}).click()
  await page.locator('#first-body').click()
  const star = await pointOnStage(page,0.42,0.56)
  await page.mouse.click(star.x,star.y)
  await expect(page.locator('.body-row')).toHaveCount(1)
  expect(await tones()).toBe(0)
  await page.getByRole('button',{name:'Sound settings'}).click()
  await page.getByRole('switch',{name:'Mute effects'}).click()
  await page.locator('#add-body').click()
  const p = await pointOnStage(page,0.28,0.42)
  await page.mouse.move(p.x,p.y); await page.mouse.down()
  const onPlace = await tones()
  expect(onPlace).toBeGreaterThan(0)
  await page.mouse.move(p.x+42,p.y-26,{steps:4}); await page.mouse.up()
  await expect(page.locator('.body-row')).toHaveCount(2)
  const onLaunch = await tones()
  expect(onLaunch).toBeGreaterThan(onPlace)
  await page.locator('#add-body').click()
  await page.mouse.move(star.x,star.y); await page.mouse.down()
  const beforeMerge = await tones()
  await page.mouse.up()
  await expect(page.locator('#toast')).toContainText('merged')
  const onCollision = await tones()
  expect(onCollision).toBeGreaterThan(beforeMerge)
  await page.getByRole('button',{name:'16 times speed'}).click()
  await page.getByRole('button',{name:'Play simulation'}).click()
  await page.waitForFunction(() => window.testOrbit.state!.day >= 4)
  await page.getByRole('button',{name:'Pause simulation'}).click()
  await expect(page.locator('#run-state')).toHaveText('PAUSED')
  expect(await tones()).toBe(onCollision)
  expect(errors).toEqual([])
})

test('timeline and sound controls fit small phones, tablets, and landscape', async ({page}) => {
  const errors = await openSandbox(page)
  for (const [width,height] of [[320,568],[768,1024],[844,390]]) {
    await page.setViewportSize({width,height})
    for (const selector of ['#play','#rewind','#step','#history-toggle','[data-speed="0.25"]','[data-speed="16"]',
      '#audio-toggle','#zoom-in','#zoom-out','#fit','#camera-pan','#reference-toggle']) {
      const box = (await page.locator(selector).boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.y).toBeGreaterThanOrEqual(0)
      expect(box.x+box.width).toBeLessThanOrEqual(width+1)
      expect(box.y+box.height).toBeLessThanOrEqual(height+1)
    }
    await page.getByRole('button',{name:'Sound settings'}).click()
    await expect(page.locator('#volume')).toBeInViewport({ratio:1})
    await page.getByRole('button',{name:'Sound settings'}).click()
  }
  expect(errors).toEqual([])
})
