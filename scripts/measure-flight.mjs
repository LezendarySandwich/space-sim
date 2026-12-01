import { chromium, expect } from '@playwright/test'

// Serve the release first. Measure each profile by itself on the same idle machine.
const url = process.argv[2] ?? 'http://127.0.0.1:4173/'
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--use-gl=angle','--use-angle=swiftshader']})

async function measure(page, start, turning) {
  return page.evaluate(async ({start,turning}) => {
    const canvas = document.querySelector('#space-canvas')
    const durations = []
    let previous = 0
    for (let frame=0; frame<48; frame++) {
      if (turning) {
        canvas.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,buttons:1,pointerType:'mouse',
          pointerId:1,isPrimary:true,clientX:start.x+45*Math.sin(frame*.11),clientY:start.y+15*Math.sin(frame*.074)}))
      }
      const time = await new Promise(resolve => requestAnimationFrame(resolve))
      if (frame>=5) durations.push(time-previous)
      previous=time
    }
    durations.sort((a,b) => a-b)
    const at = fraction => Number(durations[Math.floor(fraction*durations.length)].toFixed(1))
    return {frames:durations.length,medianMs:at(.5),p90Ms:at(.9)}
  },{start,turning})
}

try {
  for (const phone of [false,true]) {
    const viewport = phone ? {width:390,height:844} : {width:1280,height:800}
    const context = await browser.newContext({viewport,deviceScaleFactor:phone?2:1,isMobile:phone,hasTouch:phone})
    const page = await context.newPage(), errors = []
    page.on('pageerror',error => errors.push(error.message))
    page.on('console',message => {if (message.type()==='error') errors.push(message.text())})
    await page.goto(url,{waitUntil:'networkidle'})
    await expect(page.locator('#camera-fly')).toHaveAttribute('aria-pressed','true')
    await page.getByRole('button',{name:'Pause simulation'}).click()
    await expect(page.locator('#run-state')).toHaveText('PAUSED')
    await page.waitForTimeout(420)
    const stage = await page.locator('#stage').boundingBox()
    const start = {x:stage.x+.58*stage.width,y:stage.y+.38*stage.height}
    const holding = await measure(page,start,false)
    await page.mouse.move(start.x,start.y)
    await page.mouse.down()
    const turning = await measure(page,start,true)
    await page.mouse.up()
    expect(errors).toEqual([])
    console.log(JSON.stringify({viewport,deviceScaleFactor:phone?2:1,holding,turning}))
    await context.close()
  }
} finally {
  await browser.close()
}
