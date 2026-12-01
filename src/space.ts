import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { DAYS_PER_SECOND, type Body, type Collision, type State, type Vec } from './model'
import { makeCelestialSurface, disposeCelestialSurface } from './surfaces'
import { createGrid, createStars, OrbitPath } from './visuals'

interface VisibleBody { surface: THREE.Group; label: HTMLButtonElement; path: OrbitPath; radius: number }

export class SpaceView {
  readonly renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  readonly canvas = this.renderer.domElement
  readonly camera = new THREE.PerspectiveCamera(37, 1, 0.005, 2000)
  readonly controls: OrbitControls
  readonly world = new THREE.Scene()
  readonly velocityHandle: HTMLButtonElement
  private labels: HTMLElement
  private readonly stars = createStars()
  private readonly grid = createGrid()
  private readonly path = new OrbitPath(1.8, true)
  private readonly arrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0xa4f7da)
  private readonly draftMarker = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), new THREE.MeshBasicMaterial({color: 0x98f0cb, transparent: true, opacity: 0.6}))
  private visuals = new Map<string, VisibleBody>()
  private state?: State
  private received = 0
  private extent = 3.35
  private width = 1
  private height = 1
  private selected = ''
  private follow = ''
  private lastTime = performance.now()
  private ray = new THREE.Raycaster()
  private selection: HTMLElement
  private bursts: { sprite: THREE.Sprite; born: number; size: number }[] = []
  private draft?: Body
  private tip = new THREE.Vector3()
  private point = new THREE.Vector3()
  private compassRotation = new THREE.Quaternion(0, 0, 0, 0)
  private readonly axes = ['x', 'y', 'z'].map(id => document.getElementById('axis-' + id)!)
  private onSelect: (id: string) => void
  showTrails = true
  showLabels = true
  viewMode: 'perspective' | 'top' = 'perspective'

  constructor(readonly stage: HTMLElement, onSelect: (id: string) => void) {
    this.onSelect = onSelect
    this.canvas.id = 'space-canvas'
    this.canvas.setAttribute('aria-label', 'Interactive 3D gravity simulation')
    stage.prepend(this.canvas)
    this.labels = document.createElement('div')
    this.labels.className = 'scene-labels'
    stage.append(this.labels)
    this.selection = document.createElement('div')
    this.selection.className = 'selection-ring'
    this.labels.append(this.selection)
    this.velocityHandle = document.createElement('button')
    this.velocityHandle.type = 'button'
    this.velocityHandle.className = 'velocity-handle'
    this.velocityHandle.setAttribute('aria-label', 'Drag velocity handle')
    this.velocityHandle.title = 'Drag to aim velocity'
    this.labels.append(this.velocityHandle)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setClearColor(0, 0)
    this.controls = new OrbitControls(this.camera, this.canvas)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.13
    this.controls.enablePan = true
    this.controls.minDistance = 0.08
    this.controls.maxDistance = 190
    this.controls.minPolarAngle = 0.008
    this.controls.maxPolarAngle = Math.PI * 0.46
    this.controls.rotateSpeed = 0.68
    this.controls.zoomSpeed = 0.94
    this.world.add(this.stars, this.grid, this.arrow, this.draftMarker, this.path.line)
    this.arrow.visible = this.draftMarker.visible = false
    this.world.add(new THREE.HemisphereLight(0xd2edff, 0x242232, 1.05))
    const light = new THREE.DirectionalLight(0xffecd0, 2.45)
    light.position.set(-4, 5, 4)
    this.world.add(light)
    this.stage.dataset.renderer = 'three'
    this.resize()
    new ResizeObserver(() => this.resize()).observe(stage)
    this.fit(this.extent)
    this.renderer.setAnimationLoop((time: number) => this.render(time))
  }

  private resize() {
    const old = this.camera.aspect
    this.width = Math.max(1, this.stage.clientWidth)
    this.height = Math.max(1, this.stage.clientHeight)
    this.camera.aspect = this.width / this.height
    if (old !== this.camera.aspect && this.camera.position.lengthSq() > 0) {
      const ratio = Math.min(old, 2.12) / Math.min(this.camera.aspect, 2.12)
      this.camera.position.sub(this.controls.target).multiplyScalar(ratio).add(this.controls.target)
    }
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(this.width, this.height, false)
  }

  fit(extent = this.extent, center = new THREE.Vector3()) {
    this.extent = extent
    this.follow = ''
    this.controls.target.copy(center)
    const direction = this.viewMode === 'top' ? new THREE.Vector3(0, 1, 0.01) : new THREE.Vector3(0.08, 0.54, 0.98)
    const distance = extent * 1.14 / (Math.tan(THREE.MathUtils.degToRad(18.5)) * Math.min(this.camera.aspect, this.viewMode === 'top' ? 1 : 2.12))
    this.camera.position.copy(center).addScaledVector(direction.normalize(), distance)
    this.grid.material.uniforms.spacing.value = extent / 5.8
    this.grid.position.y = -extent * 0.115
    this.controls.update()
  }

  fitSystem() {
    const boxes = new THREE.Box3()
    for (const b of this.state?.bodies ?? []) boxes.expandByPoint(new THREE.Vector3(...b.position))
    const center = boxes.isEmpty() ? new THREE.Vector3() : boxes.getCenter(new THREE.Vector3())
    const radius = Math.max(this.extent, ...(this.state?.bodies ?? []).map(b => center.distanceTo(new THREE.Vector3(...b.position)) + b.displayRadius))
    this.fit(radius, center)
  }

  setView(mode: 'perspective' | 'top') { this.viewMode = mode; this.fit(this.extent) }
  zoom(factor: number) {
    const offset = this.camera.position.clone().sub(this.controls.target)
    offset.setLength(THREE.MathUtils.clamp(offset.length() * factor, this.controls.minDistance, this.controls.maxDistance))
    this.camera.position.copy(this.controls.target).add(offset)
    this.controls.update()
  }
  setFollow(id: string) { this.follow = id }
  get following() { return this.follow }
  select(id: string) { this.selected = id }
  setGrid(value: boolean) { this.grid.visible = value }
  get velocityScale() {
    const auPerPixel = this.camera.position.distanceTo(this.controls.target) * 2 * Math.tan(THREE.MathUtils.degToRad(18.5)) / this.height
    return Math.max(15, Math.min(3000, auPerPixel * 5300))
  }

  update(state: State) {
    this.state = state
    this.received = performance.now()
    const ids = new Set(state.bodies.map(b => b.id))
    for (const [id, item] of this.visuals) {
      if (ids.has(id)) continue
      this.world.remove(item.surface)
      disposeCelestialSurface(item.surface)
      item.label.remove()
      item.path.dispose()
      this.visuals.delete(id)
    }
    for (const body of state.bodies) {
      let item = this.visuals.get(body.id)
      if (!item) {
        const surface = makeCelestialSurface(body.kind, body.color, body.ringed)
        const label = document.createElement('button')
        label.type = 'button'; label.className = 'body-label'
        label.textContent = body.name; label.dataset.body = body.id
        label.setAttribute('aria-label', 'Inspect ' + body.name)
        label.style.setProperty('--body-color', body.color)
        label.addEventListener('click', () => this.onSelect(body.id))
        this.labels.append(label)
        const path = new OrbitPath()
        this.world.add(surface, path.line)
        item = { surface, label, path, radius: body.displayRadius }
        this.visuals.set(body.id, item)
      }
      if (item.label.textContent !== body.name) {
        item.label.textContent = body.name
        item.label.setAttribute('aria-label', 'Inspect ' + body.name)
      }
      const trail = state.trails?.[body.id]
      if (trail) item.path.updateTrail(body, trail)
    }
    for (const hit of state.collisions) this.flash(hit)
  }

  planePoint(clientX: number, clientY: number, height = 0): Vec | null {
    const rect = this.stage.getBoundingClientRect()
    const mouse = new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2)
    this.ray.setFromCamera(mouse, this.camera)
    const hit = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3())
    return hit && hit.length() < 400 ? hit.toArray() as Vec : null
  }

  pick(clientX: number, clientY: number): string {
    const bounds = this.stage.getBoundingClientRect()
    let best = '', nearest = Infinity
    for (const [id, item] of this.visuals) {
      const p = this.pixel(item.surface.position)
      const distance = Math.hypot(clientX - bounds.left - p.x, clientY - bounds.top - p.y)
      if (distance < Math.max(16, item.radius + 5) && distance < nearest) { best = id; nearest = distance }
    }
    return best
  }

  aim(body?: Body, isNew = false) {
    this.draft = body
    this.draftMarker.visible = Boolean(body && isNew)
    if (body) {
      this.draftMarker.position.fromArray(body.position)
      this.draftMarker.scale.setScalar(body.displayRadius)
    } else this.path.line.visible = false
  }
  preview(path: Vec[]) {
    this.path.line.material.dashSize = this.extent * 0.012
    this.path.line.material.gapSize = this.extent * 0.01
    this.path.set(path, '#c1ffe4', path.map((_, i) => 1 - 0.55 * i / path.length))
  }

  private pixel(point: THREE.Vector3) {
    const p = this.point.copy(point).project(this.camera)
    return { x: (p.x + 1) * this.width / 2, y: (1 - p.y) * this.height / 2, z: p.z }
  }

  private flash(hit: Collision) {
    const mapCanvas = document.createElement('canvas')
    mapCanvas.width = mapCanvas.height = 96
    const ctx = mapCanvas.getContext('2d')!
    const grad = ctx.createRadialGradient(48, 48, 1, 48, 48, 48)
    grad.addColorStop(0, '#fff5c3'); grad.addColorStop(0.2, '#ffb661'); grad.addColorStop(1, 'rgba(255,110,55,0)')
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 96, 96)
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({map: new THREE.CanvasTexture(mapCanvas), transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending}))
    sprite.position.fromArray(hit.position)
    this.world.add(sprite)
    this.bursts.push({sprite, born: performance.now(), size: this.extent * 0.08})
  }

  private render(time: number) {
    const dt = Math.max(0, Math.min((time - this.lastTime) / 1000, 0.08))
    this.lastTime = time
    const state = this.state
    for (const b of state?.bodies ?? []) {
      const item = this.visuals.get(b.id)!
      const ahead = state?.playing && !this.draft ? Math.min(0.045, Math.max(0, (performance.now() - this.received) / 1000)) * DAYS_PER_SECOND * state.speed : 0
      item.surface.position.set(b.position[0] + b.velocity[0] * ahead, b.position[1] + b.velocity[1] * ahead, b.position[2] + b.velocity[2] * ahead)
      item.surface.rotation.y = (state!.day * 0.014) % (Math.PI * 2)
    }
    const followedBody = this.visuals.get(this.follow)
    if (followedBody) {
      const d = followedBody.surface.position.clone().sub(this.controls.target).multiplyScalar(1 - Math.exp(-5.5 * dt))
      this.controls.target.add(d); this.camera.position.add(d)
    }
    this.controls.update()
    this.camera.updateMatrixWorld()
    if (!this.compassRotation.equals(this.camera.quaternion)) {
      this.compassRotation.copy(this.camera.quaternion)
      const inverse = this.camera.quaternion.clone().invert()
      for (let i = 0; i < this.axes.length; i++) {
        const v = new THREE.Vector3().setComponent(i, 1).applyQuaternion(inverse)
        const group = this.axes[i]
        group.querySelector('path')!.setAttribute('d', 'M32 32L' + (32 + v.x*20) + ' ' + (32 - v.y*20))
        const label = group.querySelector('text')!
        label.setAttribute('x', String(32 + v.x*28))
        label.setAttribute('y', String(32 - v.y*28))
      }
    }
    this.stars.position.copy(this.camera.position)
    const labelBoxes: {x:number; y:number; w:number}[] = []
    const bodies = state?.bodies ?? []
    for (const b of bodies) {
      const item = this.visuals.get(b.id)!
      const unitsPerPx = this.camera.position.distanceTo(item.surface.position) * 2 * Math.tan(THREE.MathUtils.degToRad(18.5)) / this.height
      const radius = Math.max(b.displayRadius, unitsPerPx * (b.kind === 'star' ? 13 : 5))
      item.radius = radius / unitsPerPx
      item.surface.scale.setScalar(radius)
      item.path.line.visible = this.showTrails && item.path.hasPoints
      const p = this.pixel(item.surface.position)
      const lx = p.x + item.radius * 0.67 + 9, ly = p.y - item.radius * 0.64 - 18
      const w = 25 + b.name.length * 7
      const overlaps = labelBoxes.some(q => lx < q.x + q.w && lx + w > q.x && Math.abs(ly - q.y) < 22)
      item.label.hidden = !this.showLabels || p.z < -1 || p.z > 1 || lx > this.width || ly < 0 || (b.id !== this.selected && overlaps)
      if (!item.label.hidden) {
        item.label.style.transform = 'translate(' + lx.toFixed(1) + 'px,' + ly.toFixed(1) + 'px)'
        labelBoxes.push({x:lx, y:ly, w})
      }
      item.label.classList.toggle('chosen', b.id === this.selected)
    }
    const chosen = this.draft ?? bodies.find(b => b.id === this.selected)
    this.arrow.visible = !!chosen
    this.velocityHandle.hidden = this.selection.hidden = !chosen
    if (chosen) {
      const origin = this.draft ? new THREE.Vector3(...chosen.position) : this.visuals.get(chosen.id)!.surface.position
      const velocity = new THREE.Vector3(...chosen.velocity)
      const minimum = Math.max(this.extent * 0.045, chosen.displayRadius * 1.65)
      const length = Math.max(minimum, velocity.length() * this.velocityScale)
      const direction = velocity.lengthSq() > 0 ? velocity.normalize() : velocity.set(1, 0, 0)
      this.arrow.position.copy(origin)
      this.arrow.setDirection(direction); this.arrow.setLength(length, minimum * 0.45, minimum * 0.21)
      this.tip.copy(origin).addScaledVector(direction, length)
      const tip = this.pixel(this.tip), base = this.pixel(origin)
      const r = (this.visuals.get(chosen.id)?.radius ?? 12) + 6
      this.velocityHandle.style.transform = 'translate(' + tip.x + 'px,' + tip.y + 'px)'
      this.selection.style.cssText = 'width:' + r * 2 + 'px;height:' + r * 2 + 'px;transform:translate(' + base.x + 'px,' + base.y + 'px)'
    }
    this.bursts = this.bursts.filter(burst => {
      const age = (performance.now() - burst.born) / 720
      if (age >= 1) {
        burst.sprite.removeFromParent(); burst.sprite.material.map?.dispose(); burst.sprite.material.dispose()
        return false
      }
      burst.sprite.scale.setScalar(burst.size * (1 + 8 * age))
      burst.sprite.material.opacity = (1 - age) ** 2
      return true
    })
    this.renderer.render(this.world, this.camera)
  }
}
