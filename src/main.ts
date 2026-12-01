import './style.css'
import { SandboxAudio } from './audio'
import { copyBody, MAX_BODIES, type Body, type BodyPatch, type Command, type PresetId, type State, type Vec, type WorkerMessage } from './model'
import { makePlanet, PRESETS } from './presets'
import { SpaceView } from './space'
import { buildUI, icon, iconButton } from './ui'

buildUI()
function el<T extends HTMLElement = HTMLElement>(id: string): T { return document.getElementById(id) as T }
const audio = new SandboxAudio()
const worker = new Worker(new URL('./gravity.worker.ts', import.meta.url), { type: 'module' })
const send = (cmd: Command) => worker.postMessage(cmd)
const stage = el('stage')
let state: State | undefined
let selected = ''
let awaitingBody = ''
let preset: PresetId = 'three'
let serial = 0
let mode: 'none' | 'add' | 'aim' = 'none'
let listSignature = ''
let inspectId = ''
let toastTimer = 0
let sequence = 0
let predictionSent = 0
let scrubActive = false
let pendingSeek: number | undefined
let seekingIndex: number | undefined
let seekFrame = 0
let tap: { id: number; x: number; y: number } | undefined
interface Drag { id: number; x: number; y: number; body: Body; place: boolean; moved: boolean; start: Vec; original: Vec; handle: boolean; scale: number }
let drag: Drag | undefined
let view: SpaceView
try {
  view = new SpaceView(stage, id => { if (mode === 'none') selectBody(id) })
} catch (error) {
  const notice = document.createElement('div')
  notice.className = 'empty-scene'
  notice.innerHTML = '<h2>3D view unavailable</h2><p>Open Orbital in a browser with WebGL 2 enabled.</p>'
  stage.append(notice)
  throw error
}

function notify(message: string) {
  const toast = el('toast')
  toast.textContent = message
  toast.classList.add('show')
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2350)
}

function toggleDrawer(open: boolean) {
  const workspace = document.querySelector('.workspace')!
  workspace.classList.toggle('drawer-open', open)
  document.querySelector<HTMLElement>('.drawer-shade')!.hidden = !open
  el('open-system').setAttribute('aria-expanded', String(open))
}
el('open-system').onclick = () => toggleDrawer(!document.querySelector('.drawer-open'))
document.querySelector<HTMLButtonElement>('.drawer-shade')!.onclick = () => toggleDrawer(false)

function selectBody(id: string, inspect = true) {
  selected = id; view.select(id)
  if (view.following && view.following !== id) view.setFollow('')
  toggleDrawer(false)
  if (inspect && id) openInspector()
  else { inspectId = ''; el('inspector').hidden = true }
  updateBodyList()
}

const kindNames: Record<Body['kind'],string> = { star:'Star', ocean:'Ocean world', rock:'Rocky planet', gas:'Gas giant', ice:'Ice world' }
function updateBodyList() {
  if (!state) return
  const signature = state.bodies.map(b => b.id + b.name + b.kind + b.color).join('|') + ':' + selected
  if (signature === listSignature) return
  listSignature = signature
  el('body-count').textContent = String(state.bodies.length)
  const list = el('body-list')
  list.replaceChildren()
  for (const b of state.bodies) {
    const button = document.createElement('button')
    button.type = 'button'; button.className = 'body-row'; button.dataset.body = b.id
    button.setAttribute('aria-pressed', String(selected === b.id))
    button.style.setProperty('--body-color',b.color)
    const ball = document.createElement('i'); ball.className = 'body-ball ' + b.kind
    const meta = document.createElement('span'); meta.className = 'body-meta'
    const name = document.createElement('span'); name.className = 'body-name'; name.textContent = b.name
    const kind = document.createElement('span'); kind.className = 'body-kind'; kind.textContent = kindNames[b.kind]
    meta.append(name,kind)
    const dot = document.createElement('i'); dot.className = 'body-dot'
    button.append(ball,meta,dot); button.onclick = () => { endMode(); selectBody(b.id) }
    list.append(button)
  }
  el<HTMLButtonElement>('add-body').disabled = state.bodies.length >= MAX_BODIES
  el<HTMLButtonElement>('mobile-add').disabled = state.bodies.length >= MAX_BODIES
}

function fields(group: 'position' | 'velocity') {
  return '<div class="vector-fields">' + ['X','Y','Z'].map((axis,i) =>
    '<label><span>' + axis + '</span><input type="number" step="any" required inputmode="decimal" aria-label="' + group + ' ' + axis + '" data-group="' + group + '" data-axis="' + i + '"></label>').join('') + '</div>'
}
function openInspector() {
  const b = state?.bodies.find(body => body.id === selected)
  if (!b) return
  const inspector = el('inspector')
  inspector.hidden = false
  if (inspectId === b.id) { refreshInspector(); return }
  inspectId = b.id
  inspector.innerHTML = `<div class="inspect-head"><div class="inspect-title"><i class="inspect-ball ${b.kind}" style="--body-color:${b.color}"></i><div><h2 id="inspector-name"></h2><p>${kindNames[b.kind]}</p></div></div>${iconButton('inspector-close','close','Close inspector')}</div>
    <div class="inspect-actions"><button class="dark-button" id="aim-button">${icon('vector',14)}Aim velocity</button><button class="dark-button" id="follow-button" aria-pressed="false">${icon('focus',14)}<span>Follow</span></button></div>
    <form id="exact-form"><label class="form-label" for="body-mass">Mass <small>M☉</small></label><input id="body-mass" type="number" min="0.000000000001" max="10000" step="any" required data-group="mass">
      <div class="form-label">Position <small>AU</small></div>${fields('position')}
      <div class="form-label">Velocity <small>AU/day</small></div>${fields('velocity')}
      <button class="primary inspect-apply" id="apply-changes" type="submit" disabled>Apply changes</button><p role="status" id="form-error"></p></form>`
  el('inspector-name').textContent = b.name
  el('inspector-close').onclick = () => { inspector.hidden = true; inspectId = '' }
  el('follow-button').onclick = () => { view.setFollow(view.following === selected ? '' : selected); refreshInspector() }
  el('aim-button').onclick = () => beginMode('aim')
  el('exact-form').oninput = event => {
    const input = event.target as HTMLInputElement
    input.dataset.dirty = 'true'
    el<HTMLButtonElement>('apply-changes').disabled = false
    el('form-error').textContent = ''
  }
  el<HTMLFormElement>('exact-form').onsubmit = event => {
    event.preventDefault()
    const patch: BodyPatch = {}
    for (const input of inspector.querySelectorAll<HTMLInputElement>('input[data-dirty]')) {
      const val = input.valueAsNumber
      if (!Number.isFinite(val)) { el('form-error').textContent = 'Enter a finite number in each changed field.'; return }
      const group = input.dataset.group!
      if (group === 'mass') patch.mass = val
      else {
        const key = group as 'position' | 'velocity'
        const arr = patch[key] ??= [null,null,null]
        arr[Number(input.dataset.axis)] = val
      }
    }
    send({type:'edit',id:selected,patch})
    if (patch.velocity) audio.play('launch')
    for (const input of inspector.querySelectorAll<HTMLInputElement>('input[data-dirty]')) delete input.dataset.dirty
    el<HTMLButtonElement>('apply-changes').disabled = true
    notify('Changes applied to ' + b.name)
  }
  refreshInspector()
}

function refreshInspector() {
  if (!inspectId || el('inspector').hidden) return
  const b = state?.bodies.find(body => body.id === inspectId)
  if (!b) { el('inspector').hidden = true; inspectId = ''; return }
  for (const input of el('inspector').querySelectorAll<HTMLInputElement>('input[data-group]')) {
    if (input.dataset.dirty || document.activeElement === input) continue
    const group = input.dataset.group!
    const v = group === 'mass' ? b.mass : b[group as 'position'|'velocity'][Number(input.dataset.axis)]
    input.value = String(Number(v.toPrecision(8)))
  }
  const following = view.following === b.id
  el('follow-button').setAttribute('aria-pressed', String(following))
  el('follow-button').querySelector('span')!.textContent = following ? 'Following' : 'Follow'
}

function endMode() {
  if (drag && !drag.place) send({type:'hold',held:false})
  if (drag && stage.hasPointerCapture(drag.id)) stage.releasePointerCapture(drag.id)
  drag = undefined; tap = undefined; mode = 'none'; sequence++
  view.aim()
  if (state) el('run-state').querySelector('span')!.textContent = state.playing ? 'RUNNING' : 'PAUSED'
  view.controls.enabled = true; stage.classList.remove('placing','adding')
  el('mode-banner').hidden = true
  el('empty-scene').hidden = state?.bodies.length !== 0
}
function beginMode(next: 'add' | 'aim') {
  if (!state || (next === 'add' && state.bodies.length >= MAX_BODIES)) return
  endMode()
  mode = next
  toggleDrawer(false)
  el('inspector').hidden = true; inspectId = ''
  if (next === 'add') { selectBody('', false); view.setFollow('') }
  el('empty-scene').hidden = true
  el('mode-help').textContent = next === 'add' ? (state.bodies.length ? 'Press to place · Drag to aim · Release to launch' : 'Place your star · Drag to set its velocity') : 'Drag the velocity handle or aim anywhere in space'
  el('mode-banner').hidden = false
  stage.classList.add('placing')
  stage.classList.toggle('adding', next === 'add')
  view.controls.enabled = false
}
for (const id of ['add-body','mobile-add','first-body']) el(id).onclick = () => beginMode('add')
el('cancel-mode').onclick = endMode

function queuePrediction(force = false) {
  if (!drag) return
  view.aim(drag.body, drag.place)
  const magnitude = Math.hypot(...drag.body.velocity)
  el('mode-help').textContent = magnitude.toPrecision(3) + ' AU/day · ' + (drag.place ? 'Release to launch' : 'Release to apply velocity')
  el('mode-banner').hidden = false
  if (!drag.place) el('run-state').querySelector('span')!.textContent = 'AIMING'
  const now = performance.now()
  if (force || now - predictionSent > 52) {
    predictionSent = now
    send({ type:'predict', body:drag.body, sequence })
  }
}
function applyPointer(x: number,y: number) {
  if (!drag) return
  const hit = view.planePoint(x,y,drag.body.position[1])
  if (!hit) return
  for (const k of [0,2]) {
    drag.body.velocity[k] = drag.handle ? drag.original[k] + (hit[k] - drag.start[k]) / drag.scale : (hit[k] - drag.body.position[k]) / drag.scale
  }
  queuePrediction()
}

stage.addEventListener('pointerdown', event => {
  const target = event.target as Element
  const handle = !!target.closest('.velocity-handle')
  if (target !== view.canvas && !handle) return
  if (!event.isPrimary) { tap = undefined; return }
  if (event.button !== 0) return
  if (!state || drag) return
  if (mode === 'none' && !handle) { tap = {id:event.pointerId,x:event.clientX,y:event.clientY}; return }
  const place = mode === 'add'
  const existing = state.bodies.find(b => b.id === selected)
  const hit = view.planePoint(event.clientX,event.clientY,place ? 0 : existing?.position[1] ?? 0)
  if (!hit || (!place && !existing)) return
  event.preventDefault(); event.stopPropagation()
  const body = place ? makePlanet(serial + 1,hit,state.bodies) : copyBody(existing!)
  drag = {id:event.pointerId,x:event.clientX,y:event.clientY,body,place,moved:false,start:hit,original:[...body.velocity],handle,scale:view.velocityScale}
  if (!place) send({type:'hold',held:true})
  view.controls.enabled = false
  stage.setPointerCapture(event.pointerId)
  if (place) audio.play('place')
  if (!handle && !place && mode === 'aim') applyPointer(event.clientX,event.clientY)
  queuePrediction(true)
}, {capture:true})
stage.addEventListener('pointermove', event => {
  if (tap && Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>5) tap = undefined
  if (!drag || event.pointerId !== drag.id) return
  if (!drag.moved && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<3) return
  drag.moved = true; applyPointer(event.clientX,event.clientY)
}, {capture:true})
stage.addEventListener('pointerup', event => {
  if (drag && event.pointerId === drag.id) {
    const finished = drag
    if (finished.moved) applyPointer(event.clientX,event.clientY)
    if (finished.place) {
      serial++
      awaitingBody = finished.body.id
      send({type:'add',body:finished.body})
      if (finished.moved) audio.play('launch')
      notify(finished.body.name + (finished.moved ? ' launched' : ' placed'))
    } else if (finished.moved || mode === 'aim') {
      send({type:'edit',id:finished.body.id,patch:{velocity:finished.body.velocity}})
      audio.play('launch'); notify('Velocity updated')
    }
    endMode(); event.preventDefault(); event.stopPropagation(); return
  }
  if (tap && tap.id === event.pointerId && event.target === view.canvas) {
    const id = view.pick(event.clientX,event.clientY)
    if (id) selectBody(id)
    else if (selected) selectBody('',false)
  }
  tap = undefined
}, {capture:true})
stage.addEventListener('pointercancel', event => { if (drag?.id === event.pointerId) endMode(); tap = undefined })
stage.addEventListener('lostpointercapture', event => { if (drag?.id === event.pointerId) endMode() })
view.velocityHandle.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openInspector(); el('exact-form')?.querySelector<HTMLInputElement>('[data-group="velocity"]')?.focus() } })

function loadPreset(id: PresetId) {
  endMode(); preset = id; serial = 0; awaitingBody = ''; seekingIndex = pendingSeek = undefined
  el('system-title').textContent = PRESETS[id].title
  selectBody('',false); view.fit(PRESETS[id].extent)
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-preset]')) b.setAttribute('aria-pressed',String(b.dataset.preset === id))
  send({type:'preset',preset:id})
}
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-preset]')) b.onclick = () => loadPreset(b.dataset.preset as PresetId)
function playPause() { if (state) send({type:'play',playing:!state.playing}) }
el('play').onclick = playPause
el('step').onclick = () => send({type:'step'})
el('rewind').onclick = () => { endMode(); send({type:'rewind'}) }
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-speed]')) b.onclick = () => send({type:'speed',speed:Number(b.dataset.speed)})
const scrubber = el<HTMLInputElement>('scrubber')
scrubber.onpointerdown = () => { endMode(); scrubActive = true; send({type:'play',playing:false}) }
function flushSeek() {
  seekFrame = 0
  if (pendingSeek === undefined) return
  send({type:'seek',index:pendingSeek}); pendingSeek = undefined
}
scrubber.oninput = () => {
  seekingIndex = pendingSeek = Number(scrubber.value)
  if (!seekFrame) seekFrame = requestAnimationFrame(flushSeek)
}
function finishScrub() { scrubActive = false; if (seekFrame) { cancelAnimationFrame(seekFrame); flushSeek() } }
scrubber.onchange = finishScrub
window.addEventListener('pointerup', () => { if (scrubActive) finishScrub() })
window.addEventListener('pointercancel', finishScrub)

for (const [id, callback] of [
  ['trails-switch',(v:boolean) => { view.showTrails = v }],
  ['labels-switch',(v:boolean) => { view.showLabels = v }],
  ['grid-switch',(v:boolean) => view.setGrid(v)],
] as const) el(id).onclick = () => {
  const value = el(id).getAttribute('aria-checked') !== 'true'
  el(id).setAttribute('aria-checked',String(value)); callback(value)
}

function panel(id: string, button: string, open: boolean) { el(id).hidden = !open; el(button).setAttribute('aria-expanded',String(open)) }
el('view-toggle').onclick = () => panel('view-panel','view-toggle',el('view-panel').hidden)
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-view]')) b.onclick = () => {
  const value = b.dataset.view as 'perspective' | 'top'
  view.setView(value); el('view-name').textContent = value === 'perspective' ? '3D view' : 'Top-down'; panel('view-panel','view-toggle',false)
}
el('zoom-in').onclick = () => view.zoom(0.79)
el('zoom-out').onclick = () => view.zoom(1.27)
el('fit').onclick = () => { view.fitSystem(); refreshInspector() }
for (const name of ['pointerdown','pointerup','keydown'] as const) window.addEventListener(name, () => audio.unlock(), {capture:true})
function audioUI() {
  const muted = audio.muted || audio.volume === 0
  el('audio-toggle').innerHTML = icon(muted ? 'muted' : 'sound') + '<span>' + (muted ? 'Muted' : 'Sound') + '</span>' + icon('down',13)
  el('audio-toggle').setAttribute('aria-label','Sound settings')
  el('mute-button').setAttribute('aria-checked',String(audio.muted))
  el<HTMLInputElement>('volume').value = String(Math.round(audio.volume * 100))
  el('volume-value').textContent = Math.round(audio.volume * 100) + '%'
}
el('audio-toggle').onclick = () => panel('audio-panel','audio-toggle',el('audio-panel').hidden)
el('mute-button').onclick = () => { audio.setMuted(!audio.muted); audioUI() }
el<HTMLInputElement>('volume').oninput = e => { audio.setVolume(Number((e.target as HTMLInputElement).value)/100); audioUI() }
audioUI()
document.addEventListener('pointerdown', e => {
  const t = e.target as Element
  if (!t.closest('#audio-panel, #audio-toggle')) panel('audio-panel','audio-toggle',false)
  if (!t.closest('#view-panel, #view-toggle')) panel('view-panel','view-toggle',false)
})
const guide = el<HTMLDialogElement>('guide')
el('guide-open').setAttribute('aria-label','Open sandbox guide')
el('guide-open').onclick = () => guide.showModal()
el('guide-close').onclick = el('guide-done').onclick = () => guide.close()
guide.onclick = event => { if (event.target === guide && (event.clientX < guide.getBoundingClientRect().left || event.clientX > guide.getBoundingClientRect().right || event.clientY < guide.getBoundingClientRect().top || event.clientY > guide.getBoundingClientRect().bottom)) guide.close() }
document.addEventListener('keydown', event => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || guide.open) return
  if (event.key === 'Escape') { endMode(); toggleDrawer(false); el('inspector').hidden = true; inspectId = ''; panel('audio-panel','audio-toggle',false); panel('view-panel','view-toggle',false); return }
  if ((event.target as Element).closest('input,textarea,select,[contenteditable=true]')) return
  if (event.code === 'Space' && !(event.target as Element).closest('button')) { event.preventDefault(); playPause() }
  if (event.key.toLowerCase() === 'a') beginMode('add')
  if (event.key === '.') send({type:'step'})
  if (event.key === '?') guide.showModal()
})
document.addEventListener('visibilitychange', () => { if (document.hidden) endMode(); send({type:'visibility',visible:!document.hidden}) })

let lastPlay: boolean | undefined
let lastSpeed = 0
let lastInspectorRefresh = 0
function paintState(next: State) {
  state = next
  view.update(next)
  if (awaitingBody && next.bodies.some(b => b.id === awaitingBody)) {
    selectBody(awaitingBody,false)
    awaitingBody = ''
  } else if (awaitingBody && next.collisions.length) {
    selectBody(next.collisions.at(-1)!.id,false)
    awaitingBody = ''
  }
  if (selected && !next.bodies.some(b => b.id === selected)) selectBody('',false)
  updateBodyList()
  if (lastPlay !== next.playing) {
    lastPlay = next.playing
    el('run-state').classList.toggle('paused',!next.playing)
    el('run-state').querySelector('span')!.textContent = next.playing ? 'RUNNING' : 'PAUSED'
    const action = next.playing ? 'Pause' : 'Play'
    el('play').setAttribute('aria-label',action + ' simulation')
    el('play').innerHTML = icon(next.playing ? 'pause' : 'play',16) + '<span>' + action + '</span>'
  }
  if (lastSpeed !== next.speed) {
    lastSpeed = next.speed
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-speed]')) b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === next.speed))
  }
  el('day-output').textContent = next.day.toFixed(2)
  el('range-start').textContent = Math.floor(next.startDay) + ' d'
  el('range-end').textContent = Number(next.endDay.toFixed(2)) + ' d'
  if (seekingIndex !== undefined && !next.playing && next.cursor === Math.max(next.start,Math.min(next.end,seekingIndex))) seekingIndex = undefined
  if (!scrubActive && seekingIndex === undefined && pendingSeek === undefined) {
    scrubber.min = String(next.start); scrubber.max = String(Math.max(next.start+1,next.end)); scrubber.value = String(next.cursor)
  }
  const pct = (Number(scrubber.value)-Number(scrubber.min)) / Math.max(1,Number(scrubber.max)-Number(scrubber.min))
  scrubber.style.setProperty('--progress',Math.round(pct*100) + '%')
  scrubber.setAttribute('aria-valuetext','Day ' + next.day.toFixed(2))
  el('empty-scene').hidden = next.bodies.length !== 0 || mode !== 'none'
  if (next.collisions.length) {
    const hit = next.collisions.at(-1)!
    notify(hit.names.join(' + ') + ' merged'); audio.play('collision')
  }
  if (performance.now() - lastInspectorRefresh > 120 || !next.playing) { refreshInspector(); lastInspectorRefresh = performance.now() }
}
worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
  if (event.data.type === 'state') paintState(event.data.state)
  else if (event.data.sequence === sequence && drag) view.preview(event.data.path)
}
worker.onerror = () => notify('Simulation interrupted. Reload to restart the worker.')
loadPreset(preset)
