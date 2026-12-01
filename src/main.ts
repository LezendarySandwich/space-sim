import './style.css'
import { SandboxAudio } from './audio'
import { copyBody, MAX_BODIES, type Body, type BodyPatch, type Command, type PresetId, type State, type Vec, type WorkerMessage } from './model'
import { INNER_PLANETS, makePlanet, PRESETS } from './presets'
import { SpaceView } from './space'
import { LANDMARKS, landmarkOf, linkedLandmark, type Landmark } from './landmarkFrames'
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
let entrance = linkedLandmark()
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
let tap: { id: number; x: number; y: number; label: string } | undefined
interface Drag {
  id: number; x: number; y: number; body: Body; place: boolean; moved: boolean
  start: Vec; original: Vec; hiddenVelocity: Vec; handle: boolean; scale: number; referenceHeight?: number
}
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
el('open-system').onclick = () => {
  if (matchMedia('(min-width:761px)').matches) document.querySelector('.workspace')!.classList.remove('rail-hidden')
  else toggleDrawer(!document.querySelector('.drawer-open'))
}
el('hide-system').onclick = () => {
  if (matchMedia('(min-width:761px)').matches) document.querySelector('.workspace')!.classList.add('rail-hidden')
  else toggleDrawer(false)
}
document.querySelector<HTMLButtonElement>('.drawer-shade')!.onclick = () => toggleDrawer(false)

function closeInspector() {
  el('inspector').hidden=true; inspectId=''; view.inspect('')
}

function selectBody(id: string, inspect = true) {
  if (inspect && id && view.navigation.destination) view.navigation.setDragMode('fly')
  selected = id; view.select(id)
  toggleDrawer(false)
  if (inspect && id) openInspector()
  else closeInspector()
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
  view.inspect(selected)
  inspector.hidden = false
  if (inspectId === b.id) { refreshInspector(); return }
  inspectId = b.id
  const landmark=landmarkOf(b.id)
  inspector.innerHTML = `<div class="inspect-head"><div class="inspect-title"><i class="inspect-ball ${b.kind}" style="--body-color:${b.color}"></i><div><h2 id="inspector-name"></h2><p>${kindNames[b.kind]}</p></div></div>${iconButton('inspector-close','close','Close inspector')}</div>
    <div class="inspect-actions"><button class="dark-button" id="aim-button">${icon('vector',14)}Aim velocity</button><button class="dark-button" id="follow-button" aria-pressed="false">${icon('focus',14)}<span>Follow</span></button><button class="dark-button" id="body-closeup" title="View close-up (F)">${icon('lens',14)}Close-up</button></div>
    ${landmark ? '<button class="inspect-landmark dark-button" id="inspect-'+landmark+'">'+icon('flight',15)+LANDMARKS[landmark].action+'</button>' : ''}
    <form id="exact-form"><label class="form-label" for="body-mass">Mass <small>M☉</small></label><input id="body-mass" type="number" min="0.000000000001" max="10000" step="any" required data-group="mass">
      <div class="form-label">Position <small>AU</small></div>${fields('position')}
      <div class="form-label">Velocity <small>AU/day</small></div>${fields('velocity')}
      <button class="primary inspect-apply" id="apply-changes" type="submit" disabled>Apply changes</button><p role="status" id="form-error"></p></form>`
  el('inspector-name').textContent = b.name
  el('inspector-close').onclick = closeInspector
  el('follow-button').onclick = () => {
    if (view.navigation.dragMode==='fly') { matchReference(view.following===selected ? 'free' : selected); closeInspector() }
    else { view.setFollow(view.following === selected ? '' : selected); refreshInspector() }
  }
  el('aim-button').onclick = () => beginMode('aim')
  el('body-closeup').onclick = () => flyTo(selected)
  if (landmark) el('inspect-'+landmark).onclick=()=>visit(landmark)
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
  if (!b) { closeInspector(); return }
  for (const input of el('inspector').querySelectorAll<HTMLInputElement>('input[data-group]')) {
    if (input.dataset.dirty || document.activeElement === input) continue
    const group = input.dataset.group!
    const v = group === 'mass' ? b.mass : b[group as 'position'|'velocity'][Number(input.dataset.axis)]
    input.value = String(Number(v.toPrecision(8)))
  }
  const following = view.following === b.id
  el('follow-button').setAttribute('aria-pressed', String(following))
  el('follow-button').querySelector('span')!.textContent = view.navigation.dragMode==='fly'
    ? (following ? 'Release motion' : 'Match motion') : (following ? 'Following' : 'Follow')
}

function endMode() {
  if (drag && !drag.place) send({type:'hold',held:false})
  if (drag && stage.hasPointerCapture(drag.id)) stage.releasePointerCapture(drag.id)
  drag = undefined; tap = undefined; mode = 'none'; sequence++
  view.aim()
  view.inspect(inspectId)
  if (state) el('run-state').querySelector('span')!.textContent = state.playing ? 'RUNNING' : 'PAUSED'
  view.navigation.release(); stage.classList.remove('placing','adding')
  el('mode-banner').hidden = true
  el('empty-scene').hidden = state?.bodies.length !== 0
}
function beginMode(next: 'add' | 'aim') {
  if (!state || (next === 'add' && state.bodies.length >= MAX_BODIES)) return
  endMode()
  mode = next
  toggleDrawer(false)
  closeInspector()
  if (next === 'add') selectBody('', false)
  el('empty-scene').hidden = true
  el('mode-help').textContent = next === 'add' ? (state.bodies.length ? 'Press to place · Drag to aim · Release to launch' : 'Place your star · Drag to set its velocity') : 'Drag the velocity handle or aim anywhere in space'
  el('mode-banner').hidden = false
  stage.classList.add('placing')
  stage.classList.toggle('adding', next === 'add')
  view.navigation.hold()
  if (next === 'aim') view.inspect(selected)
}
for (const id of ['add-body','mobile-add','first-body']) el(id).onclick = () => beginMode('add')
el('cancel-mode').onclick = endMode

function queuePrediction(force = false) {
  if (!drag) return
  view.aim(drag.body, drag.place, drag.referenceHeight)
  const magnitude = Math.hypot(...drag.body.velocity)
  let plane = ''
  if (drag.referenceHeight !== undefined) {
    const elevation = drag.body.position[1] - drag.referenceHeight
    plane = drag.place ? 'Elevation ' + (elevation > 0 ? '+' : '') + Number(elevation.toPrecision(3)) + ' AU · ' : 'View plane · '
  }
  el('mode-help').textContent = plane + magnitude.toPrecision(3) + ' AU/day · ' + (drag.place ? 'Release to launch' : 'Release to apply velocity')
  el('mode-banner').hidden = false
  if (!drag.place) el('run-state').querySelector('span')!.textContent = 'AIMING'
  const now = performance.now()
  if (force || now - predictionSent > 52) {
    predictionSent = now
    send({ type:'predict', body:drag.body, sequence, reference:view.pathReference })
  }
}
function applyPointer(x: number,y: number) {
  if (!drag) return
  const hit = view.planePoint(x,y)
  if (!hit) return
  for (const k of [0,1,2]) {
    drag.body.velocity[k] = drag.handle
      ? drag.original[k] + (hit[k] - drag.start[k]) / drag.scale
      : drag.hiddenVelocity[k] + (hit[k] - drag.body.position[k]) / drag.scale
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
  if (mode === 'none' && !handle) {
    const label=event.pointerType==='touch' ? view.touchLabelAt(event.clientX,event.clientY) : ''
    tap = {id:event.pointerId,x:event.clientX,y:event.clientY,label}
    return
  }
  const place = mode === 'add'
  const existing = state.bodies.find(b => b.id === selected)
  if (!place && !existing) return
  const placement = view.beginPlacement(event.clientX,event.clientY, place ? undefined : existing?.position)
  if (!placement) return
  const {position:hit, normal, referenceHeight} = placement
  event.preventDefault(); event.stopPropagation()
  const body = place ? makePlanet(serial + 1,hit,state.bodies) : copyBody(existing!)
  const normalSpeed = place ? 0 : normal.reduce((sum, n, i) => sum + n * body.velocity[i], 0)
  const hiddenVelocity: Vec = [normalSpeed * normal[0], normalSpeed * normal[1], normalSpeed * normal[2]]
  drag = {id:event.pointerId,x:event.clientX,y:event.clientY,body,place,moved:false,start:hit,original:[...body.velocity],hiddenVelocity,handle,scale:view.velocityScale,referenceHeight}
  if (!place) send({type:'hold',held:true})
  view.navigation.hold()
  stage.setPointerCapture(event.pointerId)
  if (place) audio.play('place')
  if (!handle && !place && mode === 'aim') applyPointer(event.clientX,event.clientY)
  queuePrediction(true)
}, {capture:true})
stage.addEventListener('pointermove', event => {
  if (tap && Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>5) tap = undefined
  if (event.target === view.canvas && event.pointerType === 'mouse' && !event.buttons) {
    const landmark = mode==='none' ? view.landmarkAt(event.clientX,event.clientY) : undefined
    view.canvas.classList.toggle('over-landmark',Boolean(landmark))
    view.canvas.title = landmark ? LANDMARKS[landmark].action : ''
  }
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
      send({type:'add',body:finished.body,kind:finished.moved ? 'launch' : 'placement'})
      if (finished.moved) audio.play('launch')
      notify(finished.body.name + (finished.moved ? ' launched' : ' placed'))
    } else if (finished.moved || mode === 'aim') {
      send({type:'edit',id:finished.body.id,patch:{velocity:finished.body.velocity}})
      audio.play('launch'); notify('Velocity updated')
    }
    endMode(); event.preventDefault(); event.stopPropagation(); return
  }
  if (tap && tap.id === event.pointerId && event.target === view.canvas) {
    const landmark=view.landmarkAt(event.clientX,event.clientY)
    if (landmark) { tap=undefined; visit(landmark); return }
    const id = view.pick(event.clientX,event.clientY) || tap.label
    if (id && state?.bodies.some(body=>body.id===id)) selectBody(id)
    else if (selected) selectBody('',false)
  }
  tap = undefined
}, {capture:true})
stage.addEventListener('pointercancel', event => { if (drag?.id === event.pointerId) endMode(); tap = undefined })
stage.addEventListener('lostpointercapture', event => { if (drag?.id === event.pointerId) endMode() })
view.velocityHandle.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openInspector(); el('exact-form')?.querySelector<HTMLInputElement>('[data-group="velocity"]')?.focus() } })

function loadPreset(id: PresetId) {
  endMode(); preset = id; serial = 0; awaitingBody = ''; seekingIndex = pendingSeek = undefined
  setHistory(false)
  el('system-title').textContent = PRESETS[id].title
  el('solar-framing').hidden = id !== 'solar'
  el('scene-hint').hidden = id === 'solar'
  selectBody('',false); view.fit(PRESETS[id].extent, id === 'three')
  if (id === 'blank') view.navigation.setReference('free')
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-preset]')) b.setAttribute('aria-pressed',String(b.dataset.preset === id))
  send({type:'preset',preset:id})
}
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-preset]')) b.onclick = () => loadPreset(b.dataset.preset as PresetId)
function setHistory(open: boolean) {
  el('history-panel').hidden = !open
  el('history-toggle').setAttribute('aria-expanded', String(open))
  if (open && state) {
    showHistory(state)
    if (state.playing) send({type:'play',playing:false})
  }
}
el('history-toggle').onclick = () => setHistory(el('history-panel').hidden)
function playPause() {
  if (!state) return
  if (!state.playing) setHistory(false)
  send({type:'play',playing:!state.playing})
}
el('play').onclick = playPause
el('step').onclick = () => send({type:'step'})
el('rewind').onclick = () => { endMode(); setHistory(true); send({type:'rewind'}) }
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-speed]')) b.onclick = () => send({type:'speed',speed:Number(b.dataset.speed)})
const scrubber = el<HTMLInputElement>('scrubber')
const placementButton = el<HTMLButtonElement>('history-placement')
const placementText = placementButton.querySelector('span')!
const placementTick = el('placement-tick')
const dayMarks = el('ruler-days')
let rulerRange = ''
placementButton.onclick = () => {
  const mark = state?.lastPlacement
  if (!mark || !state) return
  endMode()
  if (seekFrame) { cancelAnimationFrame(seekFrame); seekFrame = 0 }
  pendingSeek = undefined
  scrubActive = false
  seekingIndex = state.cursor === mark.index - 1 ? mark.index : mark.index - 1
  send({type:'seek',index:seekingIndex})
}

function rulerPosition(fraction: number) {
  // The slider thumb spans ten pixels; its center stops five pixels short of each endpoint.
  return 'calc(' + (100*fraction) + '% + ' + (5-10*fraction) + 'px)'
}

function showHistory(next: State) {
  el('range-start').textContent = Number(next.startDay.toFixed(2)) + ' d'
  el('range-end').textContent = Number(next.endDay.toFixed(2)) + ' d'
  if (seekingIndex !== undefined && !next.playing && next.cursor === Math.max(next.start,Math.min(next.end,seekingIndex))) seekingIndex = undefined
  if (!scrubActive && seekingIndex === undefined && pendingSeek === undefined) {
    scrubber.min = String(next.start); scrubber.max = String(Math.max(next.start+1,next.end)); scrubber.value = String(next.cursor)
  }
  const pct = (Number(scrubber.value)-Number(scrubber.min)) / Math.max(1,Number(scrubber.max)-Number(scrubber.min))
  scrubber.style.setProperty('--progress',Math.round(pct*100) + '%')
  scrubber.setAttribute('aria-valuetext','Day ' + next.day.toFixed(2))
  const length = Math.max(1,next.end-next.start)
  const range = next.start + '/' + next.end + '/' + next.dayMarks?.map(mark=>mark.index+'@'+mark.day).join(',')
  if (next.dayMarks && rulerRange !== range) {
    rulerRange = range
    const marks = document.createDocumentFragment()
    let previous = -1
    for (const mark of next.dayMarks) {
      const fraction = (mark.index-next.start)/length
      if (fraction < .075 || fraction > .925 || fraction-previous < .17) continue
      const label = document.createElement('span')
      label.style.left = rulerPosition(fraction)
      label.textContent = String(mark.day)
      marks.append(label)
      previous = fraction
    }
    dayMarks.replaceChildren(marks)
  }
  const mark = next.lastPlacement
  placementButton.hidden = placementTick.hidden = !mark
  el('history-hint').hidden = Boolean(mark)
  if (!mark) return
  const side = next.cursor === mark.index - 1 ? 'After' : 'Before'
  const text = side + ' ' + mark.name + (mark.kind === 'launch' ? ' launched' : ' was placed')
  if (placementText.textContent !== text) placementText.textContent = text
  const day = 'Day ' + Number(mark.day.toFixed(2))
  placementButton.title = text + ' · ' + day
  placementButton.setAttribute('aria-label', text + ', ' + day)
  placementTick.style.left = rulerPosition((mark.index-next.start)/length)
}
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
let navSignature = ''
function syncNavigation() {
  const nav = view.navigation
  const bodies = state?.bodies ?? []
  const signature = [preset, nav.reference, nav.dragMode, nav.angle, nav.framing, nav.destination, ...bodies.map(b => b.id + b.name + b.color)].join('|')
  if (signature === navSignature) return
  navSignature = signature
  const anchor = bodies.find(b => b.id === nav.reference)
  view.refreshTrails()
  const name = anchor?.name ?? (nav.reference === 'free' ? 'Free camera' : 'System center')
  el('reference-name').textContent = name
  el('reference-toggle').setAttribute('aria-label','Camera reference, ' + name)
  const flying=nav.dragMode==='fly', matched=flying&&nav.reference!=='free'
  el('reference-heading').textContent=flying ? 'Match motion with' : 'Camera reference'
  el('reference-toggle').classList.toggle('matched',matched)
  el('reference-toggle').title=matched ? 'Flying with '+name+' · Change reference' : 'Change camera reference'
  el('face-reference').hidden=!matched
  el('face-reference').querySelector('span')!.textContent='Face '+name
  el('reference-closeup').hidden = !anchor
  el('cape-visit').hidden = !bodies.some(b => b.id === 'pelagos')
  el('rift-visit').hidden = !bodies.some(b => b.id === 'ember')
  el('relative-trails').hidden = !anchor
  el('relative-trails').setAttribute('aria-checked',String(view.bodyRelativeTrails))
  el('frame-all').setAttribute('aria-pressed',String(nav.framing === 'system'))
  el('frame-inner').setAttribute('aria-pressed',String(nav.framing === 'inner'))
  el<HTMLButtonElement>('frame-inner').disabled = !bodies.some(b => INNER_PLANETS.has(b.id))
  const options = [{id:'system',name:'System center',color:''}, {id:'free',name:'Free camera',color:''}, ...bodies]
  const list = el('reference-list')
  list.replaceChildren()
  for (const item of options) {
    const button = document.createElement('button')
    button.type = 'button'
    button.setAttribute('aria-pressed', String(item.id === nav.reference))
    button.className = 'reference-choice'
    const mark = document.createElement('i')
    if (item.color) { mark.className = 'ref-ball'; mark.style.backgroundColor = item.color }
    else mark.innerHTML = icon(item.id === 'system' ? 'focus' : 'hand',15)
    button.append(mark, document.createTextNode(item.name))
    if (item.id === nav.reference) {
      const selectedMark = document.createElement('i')
      selectedMark.className = 'reference-check'; selectedMark.innerHTML = icon('check',14); button.append(selectedMark)
    }
    button.onclick = () => { matchReference(item.id); panel('reference-panel','reference-toggle',false); el('reference-toggle').focus() }
    list.append(button)
  }
  for (const mode of ['fly','orbit','pan'] as const) el('camera-' + mode).setAttribute('aria-pressed',String(nav.dragMode === mode))
  stage.classList.toggle('pan-mode',nav.dragMode === 'pan')
  stage.classList.toggle('flight-mode',flying)
  el('flight-stick').hidden=!flying
  el('drag-hint').textContent = flying ? 'WASD to fly · Drag to look' : nav.dragMode === 'pan' ? 'Drag to pan' : 'Drag to orbit'
  el('touch-flight-hint').textContent=flying?'Drag to look · ':''
  el('view-name').textContent = nav.destination ? LANDMARKS[nav.destination].name : nav.angle === 'top' ? 'Top-down' : '3D view'
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-view]')) b.setAttribute('aria-pressed',String(b.dataset.view === nav.angle))
  refreshInspector()
}
function flyTo(id: string) {
  if (!state?.bodies.some(b => b.id === id)) return
  endMode()
  selectBody(id, false)
  view.closeUp(id)
  panel('reference-panel','reference-toggle',false)
}
stage.addEventListener('navigationchange',syncNavigation)
stage.addEventListener('dblclick', event => {
  if (mode !== 'none') return
  const target = event.target as HTMLElement
  const id = target.closest<HTMLElement>('.body-label')?.dataset.body ?? (target === view.canvas ? view.pick(event.clientX,event.clientY) : '')
  if (id) { event.preventDefault(); flyTo(id) }
})
el('reference-toggle').onclick = () => panel('reference-panel','reference-toggle',el('reference-panel').hidden)
el('reference-closeup').onclick = () => flyTo(view.following)
function matchReference(id:string) {
  view.navigation.chooseReference(id)
  if (view.navigation.dragMode==='fly') {
    const name=state?.bodies.find(b=>b.id===id)?.name ?? 'the system center'
    notify(id==='free' ? 'Free flight' : 'Motion matched with '+name)
  }
}
function faceReference() {
  view.navigation.faceReference()
  panel('reference-panel','reference-toggle',false)
  view.canvas.focus({preventScroll:true})
}
el('face-reference').onclick=el('flight-bearing').onclick=faceReference

function visit(landmark:Landmark) {
  view.canvas.title = ''
  view.canvas.classList.remove('over-landmark')
  endMode()
  selectBody('',false)
  panel('view-panel','view-toggle',false)
  view.visit(landmark)
  notify(landmark==='cape' ? 'Lantern Cape · Steer or thrust to take control' : 'Approaching Cinder Rift · Steer to take control')
}
el('cape-visit').onclick = () => visit('cape')
el('rift-visit').onclick = () => visit('rift')
el('relative-trails').onclick = () => {
  view.setBodyRelativeTrails(!view.bodyRelativeTrails)
  el('relative-trails').setAttribute('aria-checked',String(view.bodyRelativeTrails))
}
for (const mode of ['fly','orbit','pan'] as const) el('camera-' + mode).onclick = () => { endMode(); view.navigation.setDragMode(mode) }
el('zoom-in').onclick = () => view.zoom(0.72)
el('zoom-out').onclick = () => view.zoom(1 / 0.72)
el('fit').onclick = () => { view.inspect(inspectId); view.fitSystem(); refreshInspector() }
for (const id of ['frame-all','frame-inner']) el(id).onclick = () => {
  endMode()
  closeInspector()
  if (id === 'frame-inner') view.fitInnerPlanets()
  else view.fitSystem()
}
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
  if (!t.closest('#reference-panel, #reference-toggle')) panel('reference-panel','reference-toggle',false)
  if (!t.closest('#view-panel, #view-toggle')) panel('view-panel','view-toggle',false)
})
const guide = el<HTMLDialogElement>('guide')
el('guide-open').setAttribute('aria-label','Open sandbox guide')
el('guide-open').onclick = () => guide.showModal()
el('guide-close').onclick = el('guide-done').onclick = () => guide.close()
guide.onclick = event => { if (event.target === guide && (event.clientX < guide.getBoundingClientRect().left || event.clientX > guide.getBoundingClientRect().right || event.clientY < guide.getBoundingClientRect().top || event.clientY > guide.getBoundingClientRect().bottom)) guide.close() }
document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || guide.open) return
  if (event.key === 'Escape') { panel('reference-panel','reference-toggle',false); endMode(); toggleDrawer(false); closeInspector(); panel('audio-panel','audio-toggle',false); panel('view-panel','view-toggle',false); return }
  if ((event.target as Element).closest('input,textarea,select,[contenteditable=true]')) return
  if (event.code === 'Space' && !(event.target as Element).closest('button')) { event.preventDefault(); playPause() }
  if (event.key.toLowerCase() === 'n' || (event.key.toLowerCase() === 'a' && view.navigation.dragMode !== 'fly')) beginMode('add')
  if (event.key === '.') send({type:'step'})
  if (event.key.toLowerCase() === 'h') el('fit').click()
  if (event.key.toLowerCase() === 'f') flyTo(selected || view.following)
  if (event.key === '+' || event.key === '=') { event.preventDefault(); view.zoom(0.72) }
  if (event.key === '-') { event.preventDefault(); view.zoom(1 / 0.72) }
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
  const dayLabel = next.playing ? String(Math.floor(next.day)) : String(Number(next.day.toFixed(2)))
  if (el('day-output').textContent !== dayLabel) el('day-output').textContent = dayLabel
  syncNavigation()
  if (!el('history-panel').hidden) showHistory(next)
  el('empty-scene').hidden = next.bodies.length !== 0 || mode !== 'none'
  if (next.collisions.length) {
    const hit = next.collisions.at(-1)!
    notify(hit.names.join(' + ') + ' merged'); audio.play('collision')
  }
  if (performance.now() - lastInspectorRefresh > 120 || !next.playing) { refreshInspector(); lastInspectorRefresh = performance.now() }
}
worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
  if (event.data.type === 'state') {
    paintState(event.data.state)
    const landmark=entrance
    if (landmark && state?.bodies.some(b => b.id===LANDMARKS[landmark].body)) {
      entrance=undefined
      // A presented world matrix supplies the ship's approach to the rotating surface.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (linkedLandmark()===landmark && preset==='three') visit(landmark)
      }))
    }
  }
  else if (event.data.sequence === sequence && event.data.reference === view.pathReference && drag) view.preview(event.data.path)
}
window.addEventListener('hashchange',() => {
  const landmark=linkedLandmark()
  if (landmark && state?.bodies.some(b => b.id===LANDMARKS[landmark].body)) visit(landmark)
})
worker.onerror = () => notify('Simulation interrupted. Reload to restart the worker.')
loadPreset(preset)
