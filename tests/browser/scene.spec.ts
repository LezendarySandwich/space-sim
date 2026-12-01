import { test, expect, type Page, type TestInfo } from '@playwright/test'
import { resolve } from 'node:path'
import type { State, WorkerMessage } from '../../src/model'

// Observe the public worker boundary without changing application state.
declare global {
  interface Window {
    testOrbit: { state?: State; previews: number; lastPreview: number; previewFrame: string; hits: number; oscillators: number; contexts: AudioContext[]; acks: number[]; pauseRequested: number; pathDraws:number }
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
    const seen = window.testOrbit = { state: undefined as State | undefined, previews:0, lastPreview:0, previewFrame:'', hits:0, oscillators:0, contexts:[] as AudioContext[], acks:[] as number[], pauseRequested:0, pathDraws:0 }
    const paths=WebGL2RenderingContext.prototype.drawElementsInstanced
    WebGL2RenderingContext.prototype.drawElementsInstanced=function(...args) { seen.pathDraws++; return paths.apply(this,args) }
    const RealWorker = window.Worker
    window.Worker = class extends RealWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url,options)
        this.addEventListener('message', (event: MessageEvent<WorkerMessage>) => {
          if (event.data.type === 'state') {
            seen.state = event.data.state
            seen.hits += seen.state.collisions.length
            if (seen.pauseRequested && !seen.state.playing) { seen.acks.push(performance.now()-seen.pauseRequested); seen.pauseRequested = 0 }
          } else { seen.previews++; seen.lastPreview = event.data.path.length; seen.previewFrame = event.data.reference ?? 'system' }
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
  await expect(page.getByRole('button',{name:'Fly spacecraft'})).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('.desktop-hint')).toContainText('WASD to fly')
  const pelagos = await pointOnStage(page,.30,.63)
  await page.mouse.click(pelagos.x,pelagos.y)
  await expect(page.locator('#inspector-name')).toHaveText('Pelagos')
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

async function clickableLabels(page: Page) {
  return page.locator('.body-label').evaluateAll(nodes => nodes.filter(node => {
    const r = node.getBoundingClientRect()
    return r.width > 0 && document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.body-label') === node
  }).map(node => node.textContent))
}

async function selectedFrame(page: Page) {
  return page.locator('.selection-ring').evaluate(node => {
    const ring = node.getBoundingClientRect(), stage = document.getElementById('stage')!.getBoundingClientRect()
    return { offset:Math.hypot(ring.x+ring.width/2-stage.x-stage.width/2, ring.y+ring.height/2-stage.y-stage.height/2),
      fraction:ring.width/Math.min(stage.width,stage.height) }
  })
}

test('spacecraft thrust produces parallax while inspection alone exposes the continuous orbit', async ({page},info) => {
  await page.setViewportSize({width:1440,height:900})
  const errors=await openSandbox(page)
  await page.getByRole('button',{name:'Pause simulation'}).click()
  await expect(page.locator('#run-state')).toHaveText('PAUSED')
  const before=await current(page)
  const canvas=page.locator('#space-canvas')
  await expect(canvas).toHaveAttribute('aria-description','Select a body to see its orbit')
  expect(await page.evaluate(()=>window.testOrbit.pathDraws)).toBe(0)
  const positions=()=>page.evaluate(()=>Object.fromEntries(['pelagos','sun'].map(id=>{
    const r=document.querySelector<HTMLElement>('.body-label[data-body="'+id+'"]')!.getBoundingClientRect()
    return [id,r.x+r.width/2]
  })))
  const initial=await positions()
  const heading=await page.locator('#axis-x path').getAttribute('d')
  await page.keyboard.down('d'); await page.waitForTimeout(500); await page.keyboard.up('d')
  await expect.poll(async()=>Math.abs((await positions()).pelagos-initial.pelagos)).toBeGreaterThan(45)
  const moved=await positions()
  expect(Math.abs(moved.pelagos-initial.pelagos)).toBeGreaterThan(1.8*Math.abs(moved.sun-initial.sun))
  expect(await page.locator('#axis-x path').getAttribute('d')).toBe(heading)
  expect((await current(page)).bodies).toEqual(before.bodies)
  console.log('Flight strafe (CSS pixels) nearby planet',Math.round(Math.abs(moved.pelagos-initial.pelagos)),'distant star',Math.round(Math.abs(moved.sun-initial.sun)))
  await page.getByRole('button',{name:'Inspect Pelagos',exact:true}).click()
  await expect(canvas).toHaveAttribute('aria-description','Showing the orbit of Pelagos')
  await expect.poll(()=>page.evaluate(()=>window.testOrbit.pathDraws)).toBeGreaterThan(0)
  await saveView(page,info,'flight-inspection')
  await page.getByRole('button',{name:'Close inspector'}).click()
  await expect(canvas).toHaveAttribute('aria-description','Select a body to see its orbit')
  const draws=await page.evaluate(()=>window.testOrbit.pathDraws); await page.waitForTimeout(230)
  expect(await page.evaluate(()=>window.testOrbit.pathDraws)).toBe(draws)
  const look=await pointOnStage(page,.57,.46)
  await page.mouse.move(look.x,look.y); await page.mouse.down(); await page.mouse.move(look.x+92,look.y-38,{steps:5}); await page.mouse.up()
  await expect.poll(()=>page.locator('#axis-x path').getAttribute('d')).not.toBe(heading)
  await page.locator('#fit').click(); await expect(page.locator('#reference-toggle')).toHaveAccessibleName('Camera reference, System center')
  await expect(page.getByRole('button',{name:'Orbit camera'})).toHaveAttribute('aria-pressed','true')
  await page.getByRole('button',{name:'Fly spacecraft'}).click(); await expect(page.locator('#reference-toggle')).toHaveAccessibleName('Camera reference, Free camera')
  await page.keyboard.press('n'); await expect(page.locator('#mode-banner')).toBeVisible()
  await page.keyboard.press('Escape'); expect(errors).toEqual([])
})

test('launch and rewind directly from the opening spacecraft on desktop and touch', async ({browser,baseURL}) => {
  for (const phone of [false,true]) {
    const context = await browser.newContext({
      baseURL,
      viewport: phone ? {width:390,height:844} : {width:1280,height:800},
      hasTouch:phone, isMobile:phone,
    })
    try {
      const page = await context.newPage()
      const errors = await openSandbox(page)
      await expect(page.getByRole('button',{name:'Fly spacecraft'})).toHaveAttribute('aria-pressed','true')
      await page.getByRole('button',{name:'Add body',exact:true}).click()
      const from = await pointOnStage(page,.70,.57)
      const to = {x:from.x+24,y:from.y-16}
      const touch = phone ? await context.newCDPSession(page) : undefined
      if (touch) {
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[from]})
        await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[to]})
      } else {
        await page.mouse.move(from.x,from.y)
        await page.mouse.down()
        await page.mouse.move(to.x,to.y,{steps:3})
      }
      await expect(page.locator('#mode-help')).toContainText('AU/day')
      await expect.poll(()=>page.evaluate(()=>window.testOrbit.lastPreview)).toBeGreaterThan(3)
      if (touch) await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      else await page.mouse.up()
      await expect(page.locator('.body-row')).toHaveCount(4)
      await expect(page.locator('#run-state')).toHaveText('RUNNING')
      await expect(page.locator('#space-canvas')).toHaveAttribute('aria-description','Select a body to see its orbit')
      await page.getByRole('button',{name:'Rewind to start'}).click()
      await expect(page.locator('.body-row')).toHaveCount(3)
      await expect(page.getByRole('button',{name:'Fly spacecraft'})).toHaveAttribute('aria-pressed','true')
      expect(errors).toEqual([])
    } finally {
      await context.close()
    }
  }
})

test('Solar System framing reveals the rocky planets and geographic Earth without changing time', async ({page},info) => {
  await page.setViewportSize({width:1440,height:900})
  const errors = await openSandbox(page)
  await page.locator('#open-system').click()
  const inner = page.getByRole('button',{name:'Inner planets',exact:true})
  await expect(inner).toBeHidden()
  expect(await page.evaluate(() => performance.getEntriesByType('resource').some(r => r.name.includes('earth-day-')))).toBe(false)
  await page.getByRole('button',{name:'Solar System',exact:true}).click()
  await expect(page.locator('.body-row')).toHaveCount(9)
  await page.waitForFunction(() => (window.testOrbit.state?.trails?.neptune?.[0]?.day ?? 0) < -55000)
  await expect(page.getByRole('button',{name:'Whole system'})).toHaveAttribute('aria-pressed','true')
  await saveView(page,info,'solar-whole')
  await inner.click()
  await expect(page.locator('#run-state')).toHaveText('RUNNING')
  await expect(page.locator('#reference-toggle')).toHaveAccessibleName('Camera reference, Sun')
  await page.getByRole('button',{name:'Pause simulation'}).click()
  await expect(page.locator('#run-state')).toHaveText('PAUSED')
  const before = await current(page)
  await expect.poll(() => clickableLabels(page)).toEqual(expect.arrayContaining(['Sun','Mercury','Venus','Earth','Mars']))
  await expect(inner).toHaveAttribute('aria-pressed','true')
  await saveView(page,info,'solar-inner')
  await page.getByRole('button',{name:'Inspect Earth',exact:true}).click()
  await expect(page.locator('#inspector-name')).toHaveText('Earth')
  await page.getByRole('button',{name:'Close-up',exact:true}).click()
  await expect.poll(() => page.locator('#zoom-level').evaluate(n => parseFloat(n.textContent!))).toBeGreaterThan(150)
  await expect(inner).toHaveAttribute('aria-pressed','false')
  await page.waitForFunction(() => performance.getEntriesByType('resource').some(r => r.name.includes('earth-day-')))
  await expect.poll(async () => (await selectedFrame(page)).offset).toBeLessThan(3)
  await expect.poll(async () => (await selectedFrame(page)).fraction).toBeGreaterThan(.28)
  await saveView(page,info,'earth')
  await page.getByRole('button',{name:'Whole system'}).click()
  await expect(page.locator('#zoom-level')).toHaveText('1.0×')
  await expect(page.locator('#reference-toggle')).toHaveAccessibleName('Camera reference, System center')
  const after = await current(page)
  expect(after.bodies).toEqual(before.bodies)
  expect(after.day).toBe(before.day)
  expect(after.end).toBe(before.end)
  await page.getByRole('button',{name:'Two-body',exact:true}).click()
  await expect(inner).toBeHidden()
  expect(errors).toEqual([])
})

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
  await page.locator('#open-system').click()
  await page.getByRole('button',{name:'Pause simulation'}).click()
  const reference = page.locator('#reference-toggle')
  await reference.click()
  await page.locator('#reference-list').getByRole('button',{name:'Pelagos'}).click()
  const priorToAiming = await current(page)
  await page.locator('.body-row[data-body="ember"]').click()
  await expect(page.locator('#inspector-name')).toHaveText('Ember')
  await expect(reference).toHaveAccessibleName('Camera reference, Pelagos')
  await page.getByRole('button',{name:'Aim velocity',exact:true}).click()
  const aim = await pointOnStage(page,.37,.61)
  await page.mouse.move(aim.x,aim.y); await page.mouse.down()
  await page.waitForFunction(() => window.testOrbit.previewFrame === 'pelagos' && window.testOrbit.lastPreview > 3)
  await page.keyboard.press('Escape'); await page.mouse.up()
  expect((await current(page)).bodies).toEqual(priorToAiming.bodies)
  await reference.click()
  const relative = page.getByRole('switch',{name:'Body-relative trails'})
  await expect(relative).toHaveAttribute('aria-checked','true')
  await relative.click()
  await expect(relative).toHaveAttribute('aria-checked','false')
  await relative.click()
  await page.getByRole('button',{name:'View close-up'}).click()
  const zoom = () => page.locator('#zoom-level').evaluate(node => Number.parseFloat(node.textContent!))
  await expect.poll(zoom).toBeGreaterThan(3)
  await expect.poll(async () => (await selectedFrame(page)).offset).toBeLessThan(3)
  await expect.poll(async () => (await selectedFrame(page)).fraction).toBeGreaterThan(0.28)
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

for (const mobile of [false,true]) test.describe(mobile ? 'phone horizon' : 'desktop horizon', () => {
  test.use({viewport:mobile ? {width:390,height:844} : {width:1280,height:800}, deviceScaleFactor:mobile ? 2 : 1,
    hasTouch:mobile, isMobile:mobile, reducedMotion:'reduce'})
  test('launching above the horizon keeps the planet in reach', async ({page},info) => {
    const errors = await openSandbox(page)
    if (!mobile) await page.locator('#open-system').click()
    await page.locator('#fit').click()
    await expect(page.locator('#reference-toggle')).toHaveAccessibleName('Camera reference, System center')
    await expect(page.locator('#zoom-level')).toHaveText('1.0×')
    await page.getByRole('button',{name:'Pause simulation'}).click()
    await expect(page.locator('#run-state')).toHaveText('PAUSED')
    const touch = mobile ? await page.context().newCDPSession(page) : undefined
    async function press(x: number,y: number) {
      if (touch) await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
      else { await page.mouse.move(x,y); await page.mouse.down() }
    }
    async function move(x: number,y: number) {
      if (touch) await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]})
      else await page.mouse.move(x,y,{steps:4})
    }
    async function release() {
      if (touch) await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
      else await page.mouse.up()
    }
    // Read elevation from the drawn world-Y compass axis before placing through the shallow view.
    const elevation = () => page.locator('#axis-y path').evaluate(n => {
      const y = Number(n.getAttribute('d')!.split('L')[1].split(' ')[1])
      return Math.acos(Math.min(1,Math.abs(32-y)/20)) * 180 / Math.PI
    })
    const start = await pointOnStage(page,.67,.62)
    const finish = await pointOnStage(page,.67,mobile ? .495 : .56)
    await press(start.x,start.y); await move(finish.x,finish.y); await release()
    await expect.poll(elevation).toBeLessThan(16)
    expect(await elevation()).toBeGreaterThan(9)
    const add = page.locator(mobile ? '#mobile-add' : '#add-body')
    if (mobile) await add.tap(); else await add.click()
    const sky = await pointOnStage(page,.64,.10)
    await press(sky.x,sky.y); await move(sky.x+24,sky.y-12)
    await expect(page.locator('#mode-help')).toContainText('Elevation +')
    await expect(page.locator('#mode-banner')).toBeInViewport({ratio:1})
    await page.waitForFunction(() => window.testOrbit.lastPreview > 3)
    await saveView(page,info,mobile ? 'placement-touch' : 'placement')
    await release()
    await expect(page.locator('.body-row')).toHaveCount(4)
    const launched = (await current(page)).bodies.at(-1)!
    expect(launched.position[1]).toBeGreaterThan(0.2)
    expect(Math.hypot(...launched.position)).toBeLessThan(mobile ? 8 : 4)
    if (mobile) await add.tap(); else await add.click()
    const near = await pointOnStage(page,.65,.24)
    await press(near.x,near.y); await release()
    await expect(page.locator('.body-row')).toHaveCount(5)
    const tapped = (await current(page)).bodies.at(-1)!
    expect(Math.hypot(...tapped.position)).toBeLessThan(mobile ? 8 : 4)
    console.log('Near-horizon placement radius (AU)', mobile ? 'phone' : 'desktop', Math.hypot(...launched.position), Math.hypot(...tapped.position))
    expect(errors).toEqual([])
  })
})

test('the Earth velocity handle stays draggable at maximum solar-system magnification', async ({page}) => {
  await page.setViewportSize({width:1440,height:900})
  const errors = await openSandbox(page)
  await page.locator('#open-system').click()
  await page.getByRole('button',{name:'Solar System',exact:true}).click()
  await page.getByRole('button',{name:'Pause simulation'}).click()
  await page.locator('.body-row[data-body="earth"]').click()
  await page.getByRole('button',{name:'Close-up',exact:true}).click()
  for (let i=0; i<12; i++) await page.getByRole('button',{name:'Zoom in',exact:true}).click()
  await expect.poll(() => page.locator('#zoom-level').evaluate(n => parseFloat(n.textContent!))).toBeGreaterThan(1600)
  const handle = page.getByRole('button',{name:'Drag velocity handle'})
  await expect(handle).toHaveClass(/edge-handle/)
  await expect(handle).toBeInViewport({ratio:1})
  const h = (await handle.boundingBox())!
  await page.mouse.move(h.x+h.width/2,h.y+h.height/2); await page.mouse.down()
  await page.mouse.move(h.x+h.width/2-16,h.y+h.height/2+12,{steps:3})
  await page.waitForFunction(() => window.testOrbit.lastPreview > 3)
  await page.mouse.up()
  await expect(page.locator('#toast')).toHaveText('Velocity updated')
  await page.getByRole('button',{name:'Fit system to view'}).click()
  await expect(page.locator('#zoom-level')).toHaveText('1.0×')
  expect(errors).toEqual([])
})

test('aim, add during play, fast-forward, scrub, then take a different path', async ({page},info) => {
  await page.setViewportSize({width:1280,height:800})
  const errors = await openSandbox(page)
  await page.locator('#open-system').click()
  await page.locator('[data-preset="three"]').click()
  await expect(page.locator('#camera-fly')).toHaveAttribute('aria-pressed','true')
  await page.locator('#fit').click()
  await expect(page.locator('#zoom-level')).toHaveText('1.0×')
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
  await page.locator('#open-system').click()
  await page.getByRole('button',{name:'Two-body',exact:true}).click()
  await expect(page.locator('.body-row')).toHaveCount(2)
  await expect(page.getByRole('button',{name:'Inspect Sol',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Solar System',exact:true}).click()
  await expect(page.locator('.body-row')).toHaveCount(9)
  await expect(page.getByRole('button',{name:'Inspect Sun',exact:true})).toBeAttached()
  await page.locator('.body-row[data-body="neptune"]').click()
  await page.getByRole('button',{name:'Follow',exact:true}).click()
  await expect(page.getByRole('button',{name:'Following',exact:true})).toHaveAttribute('aria-pressed','true')
  await expect.poll(async () => (await selectedFrame(page)).offset).toBeLessThan(3)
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
  test('a thumb can thrust and look together in the opening flight',async({page})=>{
    const errors=await openSandbox(page)
    await page.getByRole('button',{name:'Pause simulation'}).tap()
    await expect(page.locator('#run-state')).toHaveText('PAUSED')
    const initial=await current(page), stick=page.getByRole('group',{name:'Flight thrust pad'})
    await expect(stick).toBeInViewport({ratio:1})
    const pad=(await stick.boundingBox())!, px=pad.x+pad.width/2, py=pad.y+pad.height/2
    const near=page.locator('.body-label[data-body="pelagos"]'), screenX=()=>near.evaluate(n=>n.getBoundingClientRect().x)
    const x=await screenX(), axis=page.locator('#axis-z path'), heading=await axis.getAttribute('d')
    const input=await page.context().newCDPSession(page), look=await pointOnStage(page,.63,.41)
    const thumb={x:px+pad.width*.33,y:py,id:0}
    await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb]})
    await expect.poll(async()=>Math.abs(await screenX()-x)).toBeGreaterThan(8)
    await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,{...look,id:1}]})
    await input.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[thumb,{x:look.x+34,y:look.y+18,id:1}]})
    await expect.poll(()=>axis.getAttribute('d')).not.toBe(heading)
    await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await expect.poll(()=>stick.evaluate(n=>n.style.getPropertyValue('--stick-x'))).toBe('')
    expect((await current(page)).bodies).toEqual(initial.bodies)
    await page.getByRole('button',{name:'Fit system to view'}).tap()
    await expect(stick).toBeHidden(); expect(errors).toEqual([])
  })
  test('the Solar System region buttons and planet labels are reachable by touch', async ({page},info) => {
    const errors = await openSandbox(page)
    await page.locator('#open-system').tap()
    await page.getByRole('button',{name:'Solar System',exact:true}).tap()
    await expect(page.locator('.body-row')).toHaveCount(9)
    await expect(page.getByRole('button',{name:'Inspect Neptune',exact:true})).toBeInViewport({ratio:1})
    await expect.poll(() => clickableLabels(page)).toEqual(expect.arrayContaining(['Sun','Neptune']))
    await page.getByRole('button',{name:'Inner planets',exact:true}).tap()
    await expect.poll(() => clickableLabels(page)).toEqual(expect.arrayContaining(['Sun','Mercury','Venus','Earth','Mars']))
    await saveView(page,info,'solar-touch')
    const earth = (await page.getByRole('button',{name:'Inspect Earth',exact:true}).boundingBox())!
    await page.touchscreen.tap(earth.x + earth.width / 2, earth.y + earth.height / 2)
    await expect(page.locator('#inspector-name')).toHaveText('Earth')
    await page.getByRole('button',{name:'Close inspector'}).tap()
    await page.locator('#view-toggle').tap()
    await page.getByRole('button',{name:'Top-down',exact:true}).tap()
    await expect(page.locator('#frame-inner')).toHaveAttribute('aria-pressed','true')
    await expect.poll(() => clickableLabels(page)).toEqual(expect.arrayContaining(['Sun','Mercury','Venus','Earth','Mars']))
    await page.getByRole('button',{name:'Fit system to view'}).tap()
    await expect(page.locator('#frame-all')).toHaveAttribute('aria-pressed','true')
    await expect(page.locator('#zoom-level')).toHaveText('1.0×')
    expect(errors).toEqual([])
  })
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
  await page.locator('#open-system').click()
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
