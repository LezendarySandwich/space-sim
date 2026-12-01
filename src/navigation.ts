import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Body } from './model'
import { FlightControls } from './flight'
import { LANDMARKS, type Landmark } from './landmarkFrames'

export type CameraAngle = 'perspective' | 'top'
export type DragMode = 'fly' | 'orbit' | 'pan'
export const OVERVIEW_DIRECTION = new THREE.Vector3(0.08, 0.43, 0.96).normalize()
export const PORTRAIT_DIRECTION = new THREE.Vector3(0.08, 0.69, 0.95).normalize()

export class CameraNavigation {
  reference = 'system'
  angle: CameraAngle = 'perspective'
  dragMode: DragMode = 'orbit'
  framing: 'system' | 'inner' | 'custom' = 'system'
  private extent = 3.35
  private homeDistance = 1
  private innerRadius = 0
  private distanceGoal?: number
  private directionGoal?: THREE.Vector3
  private gestureStart?: THREE.Vector3
  private gestureDistance = 0
  private held = false
  private center = new THREE.Vector3()
  private offset = new THREE.Vector3()
  private delta = new THREE.Vector3()
  private lastReadout = ''
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  private readonly flight: FlightControls

  constructor(private camera: THREE.PerspectiveCamera, readonly controls: OrbitControls,
    private changed: () => void, private zoomReadout: HTMLOutputElement) {
    this.flight = new FlightControls(camera,controls.target,controls.domElement as HTMLCanvasElement,document.getElementById('flight-stick')!,zoomReadout,changed)
    controls.enableDamping = !this.reducedMotion.matches
    controls.dampingFactor = 0.12
    controls.minDistance = 0.045
    controls.maxDistance = 400
    controls.minPolarAngle = 0.008
    controls.maxPolarAngle = Math.PI - 0.008
    controls.rotateSpeed = 0.52
    controls.zoomSpeed = 0.9
    controls.screenSpacePanning = true
    controls.addEventListener('start', () => {
      if (this.distanceGoal !== undefined || this.directionGoal) this.customFraming()
      this.distanceGoal = this.directionGoal = undefined
      this.gestureStart = this.controls.target.clone()
      this.gestureDistance = this.controls.getDistance()
    })
    controls.addEventListener('end', () => {
      this.releasePan()
      if (this.gestureDistance && Math.abs(Math.log(this.controls.getDistance() / this.gestureDistance)) > 0.002) this.customFraming()
      this.gestureStart = undefined
    })
  }

  private customFraming() {
    if (this.framing === 'custom') return
    this.framing = 'custom'
    this.changed()
  }

  private releasePan() {
    if (!this.gestureStart || this.reference === 'free') return
    const threshold = this.controls.getDistance() * 0.002
    if (this.controls.target.distanceToSquared(this.gestureStart) > threshold * threshold) this.setReference('free')
  }

  setDragMode(mode: DragMode) {
    if (this.flight.active && mode !== 'fly') this.leaveFlight()
    this.dragMode = mode
    if (mode === 'fly') {
      this.flight.endFlyby()
      this.distanceGoal = this.directionGoal = undefined
      if (!this.flight.active) {
        this.flight.enter(this.extent,this.reference!=='free'&&this.reference!=='system')
        if (this.reference==='system') this.reference='free'
      }
      this.framing='custom'; this.angle='perspective'
      this.controls.enabled=false; this.changed(); return
    }
    this.controls.mouseButtons.LEFT = mode === 'pan' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE
    this.controls.touches.ONE = mode === 'pan' ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE
    this.changed()
  }

  launchFlight(bodies: Body[]) {
    this.reference='free'
    this.setDragMode('fly')
    this.flight.launch(bodies,this.extent)
  }

  get destination() { return this.flight.destination }

  visit(landmark:Landmark,frame: () => THREE.Matrix4 | undefined) {
    this.setDragMode('fly')
    this.reference=LANDMARKS[landmark].body
    this.flight.visit(landmark,frame,this.reducedMotion.matches)
  }

  private leaveFlight() {
    if (!this.flight.active) return
    this.flight.leave(); this.lastReadout=''; this.controls.enabled=!this.held
    this.controls.mouseButtons.LEFT=THREE.MOUSE.ROTATE; this.controls.touches.ONE=THREE.TOUCH.ROTATE
    this.dragMode='orbit'
  }

  setReference(id: string) {
    this.leaveFlight()
    this.reference = id
    this.framing = 'custom'
    this.controls.zoomToCursor = id === 'free'
    this.changed()
  }

  chooseReference(id:string) {
    if (!this.flight.active) { this.setReference(id); return }
    this.flight.match()
    this.reference=id
    this.changed()
  }

  faceReference() {
    if (this.flight.active && this.reference!=='free') this.flight.face()
  }

  private viewDirection() {
    if (this.angle === 'top') return new THREE.Vector3(0, 1, 0.009).normalize()
    if (this.framing === 'inner') return new THREE.Vector3(0.12, 0.80, 0.96).normalize()
    if (this.camera.aspect < 0.85) return PORTRAIT_DIRECTION.clone()
    return OVERVIEW_DIRECTION.clone()
  }

  private fittedDistance(extent: number) {
    const aspect = Math.min(this.camera.aspect, this.angle === 'top' ? 1 : 2.05)
    const margin = this.camera.aspect < 0.85 ? 1.04 : 1.12
    return extent * margin / (Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * aspect)
  }

  private innerDistance(aspect = this.camera.aspect) {
    // Fit the diagonally viewed orbital plane, leaving room for the outermost label.
    const limit = this.angle === 'top' ? 1 : 1.2
    const halfAngle = Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * Math.min(aspect, limit))
    return this.innerRadius * 1.15 / Math.sin(halfAngle)
  }

  innerPlanets(radius: number, anchor: string) {
    this.leaveFlight()
    this.innerRadius = radius
    this.reference = anchor
    this.framing = 'inner'
    this.controls.zoomToCursor = false
    this.directionGoal = this.viewDirection()
    this.distanceGoal = this.innerDistance()
    this.controls.maxDistance = Math.max(this.controls.maxDistance, this.distanceGoal * 2)
    if (this.camera.far < this.controls.maxDistance * 2) {
      this.camera.far = this.controls.maxDistance * 2
      this.camera.updateProjectionMatrix()
    }
    this.changed()
  }

  resize(oldAspect: number) {
    const limit = this.angle === 'top' ? 1 : 2.05
    const homeFactor = Math.min(oldAspect, limit) / Math.min(this.camera.aspect, limit)
    const factor = this.framing === 'inner' ? this.innerDistance() / this.innerDistance(oldAspect) : homeFactor
    if (!this.flight.active && this.camera.position.lengthSq() > 0) {
      this.camera.position.sub(this.controls.target).multiplyScalar(factor).add(this.controls.target)
      if (this.distanceGoal !== undefined) this.distanceGoal *= factor
    }
    this.homeDistance *= homeFactor
  }

  home(extent: number, center: THREE.Vector3, snap = false) {
    this.leaveFlight()
    this.framing = 'system'
    this.extent = extent
    this.homeDistance = this.fittedDistance(extent)
    this.controls.minDistance = 0.045
    this.controls.maxDistance = Math.max(400, this.homeDistance * 5)
    this.camera.far = Math.max(2000, this.controls.maxDistance * 2)
    this.camera.updateProjectionMatrix()
    this.reference = 'system'
    this.controls.zoomToCursor = false
    this.distanceGoal = this.homeDistance
    this.directionGoal = this.viewDirection()
    if (snap) {
      this.controls.target.copy(center)
      this.camera.position.copy(center).addScaledVector(this.directionGoal, this.homeDistance)
      this.distanceGoal = this.directionGoal = undefined
      this.controls.update()
    }
    this.changed()
  }

  setAngle(value: CameraAngle) {
    this.leaveFlight()
    const previousHome = this.homeDistance
    this.angle = value
    this.homeDistance = this.fittedDistance(this.extent)
    this.directionGoal = this.viewDirection()
    if (this.framing === 'inner') this.distanceGoal = this.innerDistance()
    else if (this.reference === 'system') this.distanceGoal = this.homeDistance * (this.controls.getDistance() / previousHome)
    this.changed()
  }

  zoom(factor: number) {
    if (this.flight.active) { this.flight.zoom(factor); return }
    this.customFraming()
    this.distanceGoal = THREE.MathUtils.clamp((this.distanceGoal ?? this.controls.getDistance()) * factor,
      this.controls.minDistance, this.controls.maxDistance)
  }

  hold() {
    this.flight.stop(); this.flight.suspended=true
    this.distanceGoal = this.directionGoal = undefined
    this.held = true
    this.controls.enabled = false
  }

  release() {
    this.held = false
    this.flight.suspended=false
    this.controls.enabled = !this.flight.active
  }

  closeUp(body: Body, lightDirection?: THREE.Vector3) {
    this.setReference(body.id)
    if (lightDirection && this.angle === 'perspective') {
      // Approach along the illuminated limb. Projecting the current view onto
      // the terminator chooses the shorter of the two possible camera flights.
      const tangent = this.camera.position.clone().sub(this.controls.target).projectOnPlane(lightDirection)
      if (tangent.lengthSq() < 1e-8) {
        tangent.set(Math.abs(lightDirection.y) > 0.9 ? 1 : 0, Math.abs(lightDirection.y) > 0.9 ? 0 : 1, 0).projectOnPlane(lightDirection)
      }
      this.directionGoal = tangent.normalize().multiplyScalar(0.82).addScaledVector(lightDirection, 0.57).normalize()
    }
    const radius = body.displayRadius * (body.ringed ? 1.7 : 1)
    const frame = 0.29 * Math.min(1, this.camera.aspect)
    this.distanceGoal = Math.max(radius * 2, radius / (frame * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))))
  }

  update(dt: number, bodies: Body[], position: (id: string) => THREE.Vector3 | undefined) {
    if (this.held) return
    const focused = bodies.find(b => b.id === this.reference)
    if (!focused && this.reference!=='system' && this.reference!=='free') {
      this.chooseReference(this.flight.active ? 'free' : 'system')
    }
    const bodyCenter = focused && position(focused.id)
    if (bodyCenter) this.center.copy(bodyCenter)
    else if (this.reference==='system') {
      let mass=0
      this.center.set(0,0,0)
      for (const b of bodies) {
        const pos=position(b.id)
        if (pos) { this.center.addScaledVector(pos,b.mass); mass+=b.mass }
      }
      if (mass) this.center.divideScalar(mass)
    }
    if (this.flight.active) {
      this.flight.update(dt,bodies,position,this.reference,this.reference==='free' ? undefined : this.center,this.reducedMotion.matches)
      return
    }
    const damping = this.reducedMotion.matches ? 1 : 1 - Math.exp(-7.4 * dt)
    this.controls.minDistance = focused ? Math.max(0.025, focused.displayRadius * 1.4) : 0.045
    this.releasePan()
    if (!this.gestureStart && this.reference !== 'free') {
      this.delta.copy(this.center).sub(this.controls.target).multiplyScalar(damping)
      this.controls.target.add(this.delta)
      this.camera.position.add(this.delta)
    }

    if (this.distanceGoal !== undefined || this.directionGoal) {
      this.offset.copy(this.camera.position).sub(this.controls.target)
      let distance = Math.max(0.001, this.offset.length())
      this.offset.normalize()
      if (this.directionGoal) {
        // Spherical interpolation keeps the camera at a safe distance during a view change.
        const rotation = new THREE.Quaternion().setFromUnitVectors(this.offset, this.directionGoal)
        this.offset.applyQuaternion(new THREE.Quaternion().slerp(rotation, damping))
        if (this.offset.distanceToSquared(this.directionGoal) < 1e-6) {
          this.offset.copy(this.directionGoal); this.directionGoal = undefined
        }
      }
      if (this.distanceGoal !== undefined) {
        distance = Math.exp(THREE.MathUtils.lerp(Math.log(distance), Math.log(this.distanceGoal), damping))
        if (Math.abs(Math.log(distance / this.distanceGoal)) < 0.002) {
          distance = this.distanceGoal; this.distanceGoal = undefined
        }
      }
      this.camera.position.copy(this.controls.target).addScaledVector(this.offset, distance)
    }
    this.controls.update()
    const zoom = this.homeDistance / Math.max(this.controls.getDistance(), 0.001)
    const readout = (zoom < 0.1 ? zoom.toFixed(2) : zoom < 10 ? zoom.toFixed(1) : Math.round(zoom)) + '×'
    if (readout !== this.lastReadout) {
      this.zoomReadout.textContent = readout
      this.lastReadout = readout
    }
  }
}
