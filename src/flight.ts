import * as THREE from 'three'
import type { Body } from './model'
import { SurfaceFlight } from './surfaceFlight'
import type { Landmark } from './landmarkFrames'

const DEG = Math.PI / 180
const BASE_FOV = 62
const ORBIT_NEAR = .005
const FLIGHT_KEYS = new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight'])

/** A translating camera with an independent heading. Flight never commands the physics worker. */
export class FlightControls {
  active = false
  suspended = false
  private keys = new Set<string>()
  private pointers = new Map<number, THREE.Vector2>()
  private stick = new THREE.Vector2()
  private stickId?: number
  private velocity = new THREE.Vector3()
  private launchBody = ''
  private lastFrame = ''
  private readonly framePosition = new THREE.Vector3()
  private aim = new THREE.Euler(0, 0, 0, 'YXZ')
  private forward = new THREE.Vector3()
  private movement = new THREE.Vector3()
  private previous = new THREE.Vector3()
  private flyby?: SurfaceFlight
  private facingReference = false
  private readonly turn = new THREE.Quaternion()
  private nearest = 1
  private extent = 3.35
  private baseFov = BASE_FOV
  private opticalZoom = 1

  constructor(private camera: THREE.PerspectiveCamera, private target: THREE.Vector3,
    canvas: HTMLCanvasElement, stick: HTMLElement, private readout: HTMLOutputElement, private changed: () => void) {
    canvas.addEventListener('pointerdown', e => {
      if (!this.active || this.suspended || e.button !== 0) return
      this.pointers.set(e.pointerId, new THREE.Vector2(e.clientX, e.clientY))
      canvas.setPointerCapture(e.pointerId)
    })
    canvas.addEventListener('pointermove', e => {
      const prior = this.pointers.get(e.pointerId)
      if (!this.active || this.suspended || !prior) return
      const other = [...this.pointers.entries()].find(([id]) => id !== e.pointerId)?.[1]
      if (other) {
        const oldGap = Math.max(8,prior.distanceTo(other))
        const newGap = Math.max(8,Math.hypot(e.clientX-other.x,e.clientY-other.y))
        this.zoom(oldGap/newGap)
      } else {
        if (e.clientX !== prior.x || e.clientY !== prior.y) { this.endFlyby(); this.facingReference=false }
        const sensitivity = this.camera.fov * DEG * 1.45 / Math.max(200,canvas.clientHeight)
        this.aim.y -= (e.clientX-prior.x) * sensitivity
        this.aim.x = THREE.MathUtils.clamp(this.aim.x-(e.clientY-prior.y)*sensitivity,-Math.PI*.495,Math.PI*.495)
        this.camera.quaternion.setFromEuler(this.aim)
        this.pointAhead()
      }
      prior.set(e.clientX,e.clientY)
    })
    for (const name of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(name,e=>this.pointers.delete((e as PointerEvent).pointerId))
    canvas.addEventListener('wheel', e=>{
      if (!this.active || this.suspended) return
      e.preventDefault(); this.zoom(Math.exp(THREE.MathUtils.clamp(e.deltaY,-150,150)*.0019))
    },{passive:false})
    const setStick = (e: PointerEvent) => {
      const r = stick.getBoundingClientRect(), reach = r.width * .36
      this.stick.set((e.clientX-r.x-r.width/2)/reach,(e.clientY-r.y-r.height/2)/reach).clampLength(0,1)
      stick.style.setProperty('--stick-x',this.stick.x*reach+'px'); stick.style.setProperty('--stick-y',this.stick.y*reach+'px')
    }
    stick.addEventListener('pointerdown',e=>{
      if (!this.active || this.suspended || this.stickId !== undefined) return
      this.stickId=e.pointerId; stick.setPointerCapture(e.pointerId); setStick(e); e.preventDefault()
    })
    stick.addEventListener('pointermove',e=>{ if (this.stickId===e.pointerId) setStick(e) })
    for (const name of ['pointerup','pointercancel','lostpointercapture']) stick.addEventListener(name,e=>{
      if (this.stickId === (e as PointerEvent).pointerId) { this.stickId=undefined; this.stick.set(0,0); stick.style.removeProperty('--stick-x'); stick.style.removeProperty('--stick-y') }
    })
    window.addEventListener('keydown',e=>{
      if (!this.active || this.suspended || !FLIGHT_KEYS.has(e.code) || e.ctrlKey || e.metaKey || e.altKey ||
        (e.target as Element)?.closest('input,textarea,select,[contenteditable=true]') || document.querySelector('dialog[open]')) return
      this.keys.add(e.code); e.preventDefault()
    },true)
    window.addEventListener('keyup',e=>this.keys.delete(e.code))
    window.addEventListener('blur',()=>this.stop())
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.stop()})
  }

  get destination() { return this.flyby?.landmark }

  visit(landmark:Landmark, frame: () => THREE.Matrix4 | undefined, reducedMotion: boolean) {
    const initialFrame = frame()
    if (!initialFrame) return
    this.stop()
    this.launchBody = ''
    this.opticalZoom = 1
    this.camera.fov = this.baseFov
    this.camera.updateProjectionMatrix()
    this.readout.textContent = '1.0×'
    this.flyby = new SurfaceFlight(landmark,frame,initialFrame,this.camera,reducedMotion)
    this.changed()
  }

  endFlyby() {
    if (!this.flyby) return
    this.flyby = undefined
    this.changed()
  }

  match() {
    this.endFlyby()
    this.launchBody=''; this.lastFrame=''; this.facingReference=false
    this.velocity.set(0,0,0)
  }

  face() { this.endFlyby(); this.facingReference=true }

  stop() {
    this.endFlyby()
    this.facingReference=false; this.lastFrame=''
    this.keys.clear(); this.pointers.clear(); this.stick.set(0,0); this.velocity.set(0,0,0); this.stickId=undefined
    const stick=document.getElementById('flight-stick'); stick?.style.removeProperty('--stick-x'); stick?.style.removeProperty('--stick-y')
  }

  enter(extent:number,keepLens=false) {
    this.stop(); this.active=true; this.suspended=false; this.extent=extent; this.launchBody=''
    this.nearest=this.camera.position.distanceTo(this.target)
    this.baseFov=this.camera.aspect<.88 ? 72 : BASE_FOV
    this.opticalZoom=keepLens ? Math.tan(this.baseFov*DEG/2)/Math.tan(this.camera.fov*DEG/2) : 1
    if (!keepLens) this.camera.fov=this.baseFov
    this.camera.updateProjectionMatrix(); this.aim.setFromQuaternion(this.camera.quaternion,'YXZ')
    this.readout.textContent=this.opticalZoom.toFixed(1)+'×'
  }

  launch(bodies: Body[], extent: number) {
    const planet=bodies.find(b=>b.id==='pelagos'), star=bodies.find(b=>b.kind==='star')
    if (!planet || !star) return
    this.enter(extent)
    const center=new THREE.Vector3(...planet.position), sun=new THREE.Vector3(...star.position)
    const light=sun.clone().sub(center).normalize(), up=new THREE.Vector3(0,1,0)
    const right=light.clone().cross(up).normalize(), portrait=this.camera.aspect<.88
    up.projectOnPlane(light).normalize()
    const tangent=right.multiplyScalar(portrait ? .27 : .9).addScaledVector(up,portrait ? .97 : .44).normalize()
    const offset=tangent.multiplyScalar(portrait ? .80 : .93).addScaledVector(light,portrait ? -.60 : -.37).normalize()
    const angle=Math.atan(Math.tan(this.baseFov * DEG / 2)*Math.min(1,this.camera.aspect)*.57)
    const distance=planet.displayRadius/Math.sin(angle)
    this.camera.position.copy(center).addScaledVector(offset,distance)
    const toPlanet=center.clone().sub(this.camera.position).normalize(), toSun=sun.sub(this.camera.position).normalize()
    const direction=toPlanet.lerp(toSun,portrait ? .48 : .44).normalize()
    if (portrait) direction.addScaledVector(direction.clone().cross(new THREE.Vector3(0,1,0)).normalize(),-.035).normalize()
    this.target.copy(this.camera.position).addScaledVector(direction,distance)
    this.camera.lookAt(this.target); this.aim.setFromQuaternion(this.camera.quaternion,'YXZ')
    this.launchBody=this.lastFrame=planet.id; this.framePosition.copy(center); this.nearest=distance
  }

  leave() {
    this.stop(); this.active=false; this.suspended=false; this.launchBody=''
    this.camera.fov=37; this.camera.near=ORBIT_NEAR; this.camera.updateProjectionMatrix()
  }

  zoom(factor: number) {
    this.opticalZoom=THREE.MathUtils.clamp(this.opticalZoom/factor,.67,5)
    this.camera.fov=2*Math.atan(Math.tan(this.baseFov*DEG/2)/this.opticalZoom)/DEG
    this.camera.updateProjectionMatrix(); this.readout.textContent=this.opticalZoom.toFixed(1)+'×'
  }

  private pointAhead() {
    this.camera.getWorldDirection(this.forward)
    this.target.copy(this.camera.position).addScaledVector(this.forward,Math.max(.08,this.nearest))
  }

  update(dt:number, bodies:Body[], position:(id:string)=>THREE.Vector3|undefined,
    reference:string, referencePosition:THREE.Vector3|undefined, reducedMotion:boolean) {
    if (this.suspended) return
    const key=(code:string)=>Number(this.keys.has(code))
    this.movement.set(key('KeyD')-key('KeyA')+this.stick.x,key('KeyE')-key('KeyQ'),key('KeyS')-key('KeyW')+this.stick.y).clampLength(0,1)
    if (this.flyby) {
      if (this.movement.lengthSq() < .0001 && this.flyby.update(this.camera,this.target)) {
        this.aim.setFromQuaternion(this.camera.quaternion,'YXZ')
        this.nearest = this.camera.position.distanceTo(this.target)
        if (referencePosition) { this.lastFrame=reference; this.framePosition.copy(referencePosition) }
        if (this.flyby.arrived) this.endFlyby()
        return
      }
      this.endFlyby()
    }
    if (this.movement.lengthSq()>.0001) this.launchBody=''
    const frame = reference==='free' ? this.launchBody : reference
    const origin = referencePosition ?? (this.launchBody ? position(this.launchBody) : undefined)
    if (origin) {
      // The same rendered center drives both objects, including on a seek or a backwards step.
      if (frame===this.lastFrame) this.camera.position.add(origin).sub(this.framePosition)
      this.framePosition.copy(origin)
    }
    this.lastFrame=frame
    if (this.facingReference && referencePosition) {
      const direction = this.previous.subVectors(referencePosition,this.camera.position).normalize()
      this.camera.getWorldDirection(this.forward)
      this.turn.setFromUnitVectors(this.forward,direction).multiply(this.camera.quaternion)
      this.camera.quaternion.slerp(this.turn,reducedMotion ? 1 : 1-Math.exp(-12*dt))
      this.aim.setFromQuaternion(this.camera.quaternion,'YXZ')
      if (this.camera.quaternion.angleTo(this.turn)<.001) this.facingReference=false
    }
    let clearance=Infinity
    this.nearest=this.extent
    let nearestBody:Body|undefined
    for (const b of bodies) {
      const p=position(b.id); if(!p)continue
      const distance=this.camera.position.distanceTo(p)
      if (distance-b.displayRadius<clearance) {clearance=distance-b.displayRadius; this.nearest=distance; nearestBody=b}
    }
    const near = nearestBody?.id==='ember' && clearance<nearestBody.displayRadius*1.5
      ? Math.min(ORBIT_NEAR,nearestBody.displayRadius*.018) : ORBIT_NEAR
    if (near!==this.camera.near) { this.camera.near=near; this.camera.updateProjectionMatrix() }
    const speed=THREE.MathUtils.clamp(.09+Math.max(0,clearance)*.72,.09,Math.max(1.6,this.extent*1.3))
    const boost=this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')?3.5:1
    this.movement.applyQuaternion(this.camera.quaternion).multiplyScalar(speed*boost)
    this.velocity.lerp(this.movement,1-Math.exp(-11*dt))
    this.previous.copy(this.camera.position); this.camera.position.addScaledVector(this.velocity,dt)
    for(const b of bodies) {
      const p=position(b.id); if(!p)continue
      const outside=b.displayRadius*1.09+this.camera.near*2
      if(this.camera.position.distanceToSquared(p)>=outside*outside)continue
      this.movement.subVectors(this.camera.position,p)
      if(this.movement.lengthSq()<1e-10)this.movement.subVectors(this.previous,p)
      this.movement.normalize(); this.camera.position.copy(p).addScaledVector(this.movement,outside)
      this.velocity.addScaledVector(this.movement,-Math.min(0,this.velocity.dot(this.movement)))
    }
    this.pointAhead()
  }
}
