import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { DAYS_PER_SECOND, DT, type Body, type Collision, type State, type Trails, type Vec } from './model'
import { CameraNavigation, type CameraAngle } from './navigation'
import { relativeTrail } from './relativeTrail'
import { INNER_PLANETS, NEW_PLANET_RADIUS } from './presets'
import { makeCelestialSurface, disposeCelestialSurface } from './surfaces'
import { createGrid, createStars, OrbitPath } from './visuals'
import { DustField } from './dust'
import { LANDMARKS, landmarkOf, type Landmark } from './landmarkFrames'

interface VisibleBody {
  surface: THREE.Group; label: HTMLButtonElement; path: OrbitPath; radius: number
  landmark?: THREE.Object3D
  touchLabels?: Float64Array
  x: number; y: number; depth: number; inFront: boolean; labelSide: number
}

export class SpaceView {
  readonly renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  readonly canvas = this.renderer.domElement
  readonly camera = new THREE.PerspectiveCamera(37, 1, 0.005, 2000)
  readonly controls: OrbitControls
  readonly navigation: CameraNavigation
  readonly world = new THREE.Scene()
  readonly velocityHandle: HTMLButtonElement
  private readonly touchScreen = navigator.maxTouchPoints > 0
  private labels: HTMLElement
  private readonly stars = createStars()
  private readonly grid = createGrid()
  private readonly sky = new DustField()
  private readonly starlight = new THREE.PointLight(0xffdeba, 3.8, 0, 0)
  private placementPlane = new THREE.Plane()
  private readonly path = new OrbitPath(2.5, true)
  private readonly arrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0xa4f7da)
  private readonly draftMarker = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), new THREE.MeshBasicMaterial({color: 0x98f0cb, transparent: true, opacity: 0.6}))
  private readonly elevationGuide = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]),
    new THREE.LineBasicMaterial({color:0x92c4b9, transparent:true, opacity:0.43, depthWrite:false}),
  )
  private readonly elevationFoot = new THREE.Mesh(new THREE.RingGeometry(0.7, 1, 24),
    new THREE.MeshBasicMaterial({color:0xa8e9cb, transparent:true, opacity:0.76, side:THREE.DoubleSide, depthWrite:false}))
  private visuals = new Map<string, VisibleBody>()
  private state?: State
  private trails: Trails = {}
  private trailReference = ''
  private relativeTrails = true
  private received = 0
  private extent = 3.35
  private width = 1
  private height = 1
  private launchOnReset = false
  private inspected = ''
  private selected = ''
  private lastTime = performance.now()
  private ray = new THREE.Raycaster()
  private selection: HTMLElement
  private bursts: { sprite: THREE.Sprite; born: number; size: number }[] = []
  private draft?: Body
  private tip = new THREE.Vector3()
  private point = new THREE.Vector3()
  private compassRotation = new THREE.Quaternion(0, 0, 0, 0)
  private readonly axes = ['x', 'y', 'z'].map(id => document.getElementById('axis-' + id)!)
  private readonly bearing=document.querySelector<HTMLButtonElement>('#flight-bearing')!
  private readonly bearingName=this.bearing.querySelector('span')!
  private readonly bearingRange=this.bearing.querySelector('small')!
  private readonly sightFrustum=new THREE.Frustum()
  private readonly sightMatrix=new THREE.Matrix4()
  private readonly sightSphere=new THREE.Sphere()
  private onSelect: (id: string) => void
  showTrails = true
  showLabels = true

  constructor(readonly stage: HTMLElement, onSelect: (id: string) => void) {
    this.onSelect = onSelect
    this.canvas.id = 'space-canvas'
    this.canvas.tabIndex = 0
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
    this.renderer.setClearColor(0x050810, 1)
    this.controls = new OrbitControls(this.camera, this.canvas)
    this.navigation = new CameraNavigation(this.camera, this.controls,
      () => this.stage.dispatchEvent(new Event('navigationchange')), document.querySelector<HTMLOutputElement>('#zoom-level')!)
    this.grid.visible = false
    this.world.add(this.sky.group, this.stars, this.grid, this.starlight, this.arrow, this.draftMarker, this.path.line, this.elevationGuide, this.elevationFoot)
    this.elevationFoot.rotation.x = -Math.PI / 2
    this.arrow.visible = this.draftMarker.visible = this.elevationGuide.visible = this.elevationFoot.visible = false
    this.world.add(new THREE.HemisphereLight(0x91b5e3, 0x22192a, 0.115))
    const rimLight = new THREE.DirectionalLight(0x6599d2, 0.08)
    rimLight.position.set(-3, 1.5, -3)
    this.world.add(rimLight)
    this.stage.dataset.renderer = 'three'
    this.resize()
    this.canvas.addEventListener('webglcontextrestored', () => this.sky.invalidate())
    new ResizeObserver(() => this.resize()).observe(stage)
    this.fit(this.extent)
    this.renderer.setAnimationLoop((time: number) => this.render(time))
  }

  private resize() {
    for (const item of this.visuals.values()) item.touchLabels?.fill(0)
    const old = this.camera.aspect
    this.width = Math.max(1, this.stage.clientWidth)
    this.height = Math.max(1, this.stage.clientHeight)
    this.camera.aspect = this.width / this.height
    if (old !== this.camera.aspect) this.navigation.resize(old)
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(this.width, this.height, false)
    this.sky.resize(this.canvas.width, this.canvas.height)
  }

  fit(extent = this.extent, launch = false) {
    this.launchOnReset=launch
    this.extent = extent
    this.grid.material.uniforms.spacing.value = extent / 5.8
    this.grid.position.y = -extent * 0.115
    this.navigation.home(extent, new THREE.Vector3(), true)
  }

  private centerOfMass(bodies: Body[]) {
    const center = new THREE.Vector3()
    let mass = 0
    for (const b of bodies) { center.addScaledVector(new THREE.Vector3(...b.position), b.mass); mass += b.mass }
    if (mass) center.divideScalar(mass)
    return center
  }

  fitSystem() {
    const bodies = this.state?.bodies ?? []
    const center = this.centerOfMass(bodies)
    const radius = Math.max(this.extent, ...bodies.map(b => center.distanceTo(new THREE.Vector3(...b.position)) + b.displayRadius))
    this.navigation.home(radius, center)
  }

  fitInnerPlanets() {
    const bodies = this.state?.bodies ?? []
    const planets = bodies.filter(b => INNER_PLANETS.has(b.id))
    if (!planets.length) return
    const sun = bodies.find(b => b.id === 'sun')
    const center = sun ? new THREE.Vector3(...sun.position) : this.centerOfMass(bodies)
    const radius = Math.max(sun?.displayRadius ?? 0.1, ...planets.map(b => center.distanceTo(new THREE.Vector3(...b.position)) + b.displayRadius))
    this.navigation.innerPlanets(radius, sun?.id ?? 'system')
  }
  setView(mode: CameraAngle) { this.navigation.setAngle(mode) }
  zoom(factor: number) { this.navigation.zoom(factor) }
  setFollow(id: string) { this.navigation.setReference(id || 'free') }
  get following() { return this.navigation.reference }
  get bodyRelativeTrails() { return this.relativeTrails }
  get pathReference() { return this.trailReference || undefined }
  setBodyRelativeTrails(enabled: boolean) {
    this.relativeTrails = enabled
    this.refreshTrails()
  }
  refreshTrails(fresh = false) {
    const reference = this.navigation.reference
    const anchor = this.relativeTrails && this.draft?.id !== reference && this.inspected !== reference && this.state?.bodies.find(b => b.id === reference)
    const id = anchor ? anchor.id : ''
    if (!fresh && this.trailReference === id) return
    this.trailReference = id
    const history = id ? this.trails[id] ?? [] : []
    const visibleBody=this.draft?.id || this.inspected
    for (const b of this.state?.bodies ?? []) {
      const item = this.visuals.get(b.id)
      if (!item || b.id!==visibleBody) continue
      const path = this.trails[b.id] ?? []
      let points = path
      if (id) points = b.id === id ? [] : relativeTrail(path,history)
      item.path.updateTrail(b,points)
      if (!id) item.path.line.position.set(0,0,0)
    }
  }
  closeUp(id: string) {
    const body = this.state?.bodies.find(b => b.id === id)
    if (!body) return
    const star = this.state?.bodies.find(b => b.kind === 'star')
    const light = star && star.id !== id ? new THREE.Vector3(...star.position).sub(new THREE.Vector3(...body.position)).normalize() : undefined
    this.navigation.closeUp(body, light)
    this.inspect(id)
  }
  visit(id:Landmark) {
    const body=LANDMARKS[id].body, item=this.visuals.get(body)
    const landmark=item?.landmark
    if (!landmark) return
    this.navigation.visit(id,() => {
      if (this.visuals.get(body)!==item) return undefined
      landmark.updateWorldMatrix(true,false)
      return landmark.matrixWorld
    })
  }
  select(id: string) { this.selected = id }
  inspect(id: string) {
    if(this.inspected===id)return
    this.inspected=id; this.refreshTrails(true)
  }
  setGrid(value: boolean) { this.grid.visible = value }
  get velocityScale() {
    const auPerPixel = this.camera.position.distanceTo(this.controls.target) * 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / this.height
    return Math.min(3000, auPerPixel * 5300)
  }

  update(state: State) {
    const resetting=state.reset !== this.state?.reset
    if (resetting || (this.state && state.cursor<this.state.cursor)) {
      for (const item of this.visuals.values()) item.touchLabels?.fill(0)
    }
    if (resetting) this.trails = {}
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
        const surface = makeCelestialSurface(body, this.starlight.position)
        const label = document.createElement('button')
        label.type = 'button'; label.className = 'body-label'
        label.textContent = body.name; label.dataset.body = body.id
        label.setAttribute('aria-label', 'Inspect ' + body.name)
        label.style.setProperty('--body-color', body.color)
        label.addEventListener('click', () => this.onSelect(body.id))
        this.labels.append(label)
        const path = new OrbitPath()
        this.world.add(surface, path.line)
        const destination=landmarkOf(body.id)
        item = {surface, label, path, landmark:destination&&surface.getObjectByName(LANDMARKS[destination].name), radius:body.displayRadius,
          x:0, y:0, depth:0, inFront:false, labelSide:0}
        this.visuals.set(body.id, item)
      }
      if (item.label.textContent !== body.name) {
        item.label.textContent = body.name
        item.label.setAttribute('aria-label', 'Inspect ' + body.name)
      }
    }
    if (resetting && this.launchOnReset) { this.launchOnReset=false; this.navigation.launchFlight(state.bodies) }
    if (state.trails) this.trails = state.trails
    this.refreshTrails(Boolean(state.trails))
    for (const hit of state.collisions) this.flash(hit)
  }

  private pointerRay(clientX: number, clientY: number) {
    const rect = this.stage.getBoundingClientRect()
    const mouse = new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2)
    this.ray.setFromCamera(mouse, this.camera)
    return this.ray.ray
  }

  landmarkAt(clientX:number,clientY:number): Landmark | undefined {
    if (this.navigation.destination) return
    const ray = this.pointerRay(clientX,clientY)
    let nearest=Infinity, found:Landmark|undefined
    for (const id of ['cape','rift'] as const) {
      const landmark=this.visuals.get(LANDMARKS[id].body)?.landmark
      if (!landmark) continue
      const hit=this.ray.intersectObject(landmark,true)[0]
      if (hit && hit.distance<nearest) { nearest=hit.distance; found=id }
    }
    if (!found) return
    const sphere = new THREE.Sphere(), point = new THREE.Vector3()
    for (const {surface} of this.visuals.values()) {
      sphere.set(surface.position,surface.scale.x)
      if (ray.intersectSphere(sphere,point) && point.distanceTo(ray.origin)<nearest-.00015) return
    }
    return found
  }

  beginPlacement(clientX: number, clientY: number, anchor?: Vec) {
    const ray = this.pointerRay(clientX, clientY)
    const direction = this.camera.getWorldDirection(new THREE.Vector3())
    const placingFromShip = !anchor && this.navigation.dragMode === 'fly'
    const origin = anchor ? new THREE.Vector3(...anchor) : this.controls.target.clone()
    if (placingFromShip) {
      const aimedAt = this.visuals.get(this.pick(clientX, clientY))
      if (aimedAt && ray.distanceSqToPoint(aimedAt.surface.position) <= aimedAt.surface.scale.x ** 2) {
        origin.copy(aimedAt.surface.position)
      } else {
        // A new planet in open sky should fit in the view even when the ship is skimming another world.
        const halfFrame = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * Math.min(1, this.camera.aspect)
        const workingDistance = NEW_PLANET_RADIUS / (0.12 * halfFrame)
        const depth = Math.max(workingDistance, origin.sub(this.camera.position).dot(direction))
        origin.copy(this.camera.position).addScaledVector(direction, depth)
      }
    }
    this.placementPlane.set(new THREE.Vector3(0, 1, 0), -origin.y)
    const distance = ray.distanceToPlane(this.placementPlane)
    const focusDepth = new THREE.Vector3().subVectors(origin, this.camera.position).dot(direction)
    // The horizon can split the viewport even when the center ray still meets the orbital plane.
    const horizonVisible = Math.abs(direction.y) < Math.sin(THREE.MathUtils.degToRad(this.camera.fov / 2))
    const viewPlane = placingFromShip || horizonVisible || Math.abs(ray.direction.y) < 0.14 || distance === null || distance > focusDepth * 2
    if (viewPlane) this.placementPlane.setFromNormalAndCoplanarPoint(direction, origin)
    const hit = ray.intersectPlane(this.placementPlane, new THREE.Vector3())
    if (!hit || !Number.isFinite(hit.lengthSq())) return
    return { position:hit.toArray() as Vec, normal:this.placementPlane.normal.toArray() as Vec,
      referenceHeight:viewPlane ? origin.y : undefined }
  }

  planePoint(clientX: number, clientY: number): Vec | null {
    const hit = this.pointerRay(clientX, clientY).intersectPlane(this.placementPlane, new THREE.Vector3())
    return hit && Number.isFinite(hit.lengthSq()) ? hit.toArray() as Vec : null
  }

  touchLabelAt(clientX:number, clientY:number) {
    if (!this.showLabels) return ''
    const bounds=this.stage.getBoundingClientRect(), x=clientX-bounds.x, y=clientY-bounds.y
    const now=performance.now()
    let nearest='', best=Infinity
    for (const [id,item] of this.visuals) {
      const hits=item.touchLabels
      if (!hits) continue
      const halfWidth=(27+(item.label.textContent?.length ?? 0)*7.2)/2
      for (let i=0;i<hits.length;i+=3) {
        const age=now-hits[i]
        if (!hits[i] || age>460) continue
        const dx=Math.abs(x-hits[i+1]), dy=Math.abs(y-hits[i+2])
        if (dx>halfWidth+3 || dy>22) continue
        // Prefer the center of a label the player actually saw. Do not fill the swept path.
        const score=dx/halfWidth+dy/13+age/460
        if (score<best) { nearest=id; best=score }
      }
    }
    return nearest
  }

  pick(clientX: number, clientY: number): string {
    const bounds = this.stage.getBoundingClientRect()
    let best = '', nearest = Infinity, bestMiss = Infinity
    for (const [id, item] of this.visuals) {
      if (!item.inFront) continue
      const distance = Math.hypot(clientX - bounds.left - item.x, clientY - bounds.top - item.y)
      if (distance > Math.max(16, item.radius + 5)) continue
      const miss = Math.max(0, distance - item.radius)
      if (miss < bestMiss || (miss === bestMiss && item.depth < nearest)) {
        best = id; bestMiss = miss; nearest = item.depth
      }
    }
    return best
  }

  aim(body?: Body, isNew = false, referenceHeight?: number) {
    this.draft = body
    this.refreshTrails()
    this.draftMarker.visible = Boolean(body && isNew)
    this.elevationGuide.visible = this.elevationFoot.visible = false
    if (body) {
      this.draftMarker.position.fromArray(body.position)
      this.draftMarker.scale.setScalar(body.displayRadius)
      if (isNew && referenceHeight !== undefined) {
        const height = body.position[1] - referenceHeight
        const pixel = this.controls.getDistance() * 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / this.height
        if (Math.abs(height) > pixel * 8) {
          this.elevationGuide.visible = this.elevationFoot.visible = true
          this.elevationGuide.position.set(body.position[0], referenceHeight, body.position[2])
          this.elevationGuide.scale.y = height
          this.elevationFoot.position.copy(this.elevationGuide.position)
          this.elevationFoot.scale.setScalar(pixel * 6)
        }
      }
    } else this.path.line.visible = false
  }
  preview(path: Vec[]) {
    this.path.set(path, '#c9fbe9', path.map((_, i) => .04 + .96 * (1 - i / Math.max(1,path.length-1)) ** .8))
  }

  private pixel(point: THREE.Vector3) {
    const p = this.point.copy(point).project(this.camera)
    return { x: (p.x + 1) * this.width / 2, y: (1 - p.y) * this.height / 2, z: p.z }
  }

  private positionHandle(origin: THREE.Vector3, direction: THREE.Vector3) {
    const base = this.pixel(origin), tip = this.pixel(this.tip)
    const left = 29, right = this.width - 29, top = Math.min(145, this.height * 0.22), bottom = this.height - Math.min(80, this.height * 0.16)
    const centered = base.z >= -1 && base.z <= 1 && base.x >= left && base.x <= right && base.y >= top && base.y <= bottom
    const outside = tip.z < -1 || tip.z > 1 || tip.x < left || tip.x > right || tip.y < top || tip.y > bottom
    const pinned = centered && outside
    if (pinned) {
      // A short segment stays in front of the camera even when the true tip passes behind it.
      const near = this.pixel(this.tip.copy(origin).addScaledVector(direction,this.camera.position.distanceTo(origin) * 0.02))
      let dx = near.x - base.x, dy = near.y - base.y
      if (Math.hypot(dx,dy) < 0.01) { dx = 0; dy = -1 }
      const tx = dx > 0 ? (right - base.x) / dx : dx < 0 ? (left - base.x) / dx : Infinity
      const ty = dy > 0 ? (bottom - base.y) / dy : dy < 0 ? (top - base.y) / dy : Infinity
      const reach = Math.min(tx,ty)
      tip.x = base.x + dx * reach; tip.y = base.y + dy * reach
      this.velocityHandle.style.setProperty('--bearing',Math.atan2(dy,dx) + 'rad')
    }
    this.velocityHandle.classList.toggle('edge-handle',pinned)
    this.velocityHandle.title = pinned ? 'Velocity extends beyond the view. Drag to adjust.' : 'Drag to aim velocity'
    this.velocityHandle.hidden = base.z < -1 || base.z > 1 || (!pinned && (tip.z < -1 || tip.z > 1))
    this.velocityHandle.style.transform = 'translate(' + tip.x + 'px,' + tip.y + 'px)'
    return base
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

  private terrainOccludes(x: number, y: number, coast: VisibleBody, distance: number) {
    this.ray.setFromCamera(new THREE.Vector2(2*x/this.width-1,1-2*y/this.height),this.camera)
    const globe = new THREE.Sphere(coast.surface.position,coast.surface.scale.x)
    const shore = this.ray.ray.intersectSphere(globe,this.point)
    if (shore && shore.distanceTo(this.camera.position)<distance) return true
    const hit = coast.landmark && this.ray.intersectObject(coast.landmark,true)[0]
    return !!hit && hit.distance<distance
  }

  private layoutLabels(bodies: Body[]) {
    const boxes: {x: number; y: number; width: number}[] = []
    const painted = performance.now()
    const slot = Math.floor(painted / 55) % 9 * 3
    const chosen = bodies.find(b => b.id === this.selected)
    const ordered = chosen ? [chosen, ...bodies.filter(b => b !== chosen)] : bodies
    let coast:VisibleBody|undefined, nearest=2.5
    for (const item of this.visuals.values()) {
      if (!item.landmark) continue
      const distance = this.camera.position.distanceTo(item.surface.position)/item.surface.scale.x
      if (distance<nearest) { nearest=distance; coast=item }
    }
    coast?.landmark?.updateWorldMatrix(true,true)
    for (const b of ordered) {
      const item = this.visuals.get(b.id)!
      item.label.classList.toggle('chosen', b === chosen)
      const onScreen = item.inFront && item.x >= 0 && item.x <= this.width && item.y >= 0 && item.y <= this.height
      const eclipsed = onScreen && bodies.some(other => {
        const front = this.visuals.get(other.id)!
        return front.inFront && front.depth < item.depth &&
          Math.hypot(front.x - item.x, front.y - item.y) + item.radius * 0.85 < front.radius
      })
      let visible = false
      const distance = this.camera.position.distanceTo(item.surface.position)-item.surface.scale.x
      const occulted = coast && item !== coast && onScreen && this.terrainOccludes(item.x,item.y,coast,distance)
      if (this.showLabels && onScreen && !eclipsed && !occulted) {
        // Width of the label's dot, padding and monospaced glyphs, in CSS pixels.
        const width = Math.ceil(27 + b.name.length * 7.2)
        const height = 23
        const dx = item.radius * 0.67 + 9, dy = item.radius * 0.64
        for (let n = 0; n < 4; n++) {
          const side = (item.labelSide + n) % 4
          const x = side % 2 === 0 ? item.x + dx : item.x - dx - width
          const y = side < 2 ? item.y - dy - 18 : item.y + dy + 2
          if (x < 4 || y < 4 || x + width > this.width - 4 || y + height > this.height - 4) continue
          if (boxes.some(q => x < q.x + q.width + 2 && x + width + 2 > q.x && Math.abs(y - q.y) < height + 2)) continue
          const coversPlanet = bodies.some(other => {
            if (other === b) return false
            const p = this.visuals.get(other.id)!
            if (!p.inFront) return false
            const px = THREE.MathUtils.clamp(p.x, x, x + width), py = THREE.MathUtils.clamp(p.y, y, y + height)
            return Math.hypot(px - p.x, py - p.y) < p.radius + 2
          })
          if (coversPlanet || (coast && item !== coast && this.terrainOccludes(x+width*.5,y+height*.5,coast,distance))) continue
          item.labelSide = side
          item.label.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'
          if (this.touchScreen) {
            const hits = item.touchLabels ??= new Float64Array(27)
            hits[slot]=painted; hits[slot+1]=x+width/2; hits[slot+2]=y+height/2
          }
          boxes.push({x, y, width})
          visible = true
          break
        }
      }
      item.label.hidden = !visible
    }
  }

  private updateBearing() {
    const nav=this.navigation, target=this.visuals.get(nav.reference)
    if (nav.dragMode!=='fly' || !target || nav.destination || this.draft || this.inspected) {
      this.bearing.hidden=true
      return
    }
    this.sightMatrix.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse)
    this.sightFrustum.setFromProjectionMatrix(this.sightMatrix)
    this.sightSphere.set(target.surface.position,target.surface.scale.x)
    this.bearing.hidden=this.sightFrustum.intersectsSphere(this.sightSphere)
    if (this.bearing.hidden) return
    // Camera-space X and Y keep the correct bearing even after the world passes behind the pilot.
    const direction=this.point.copy(target.surface.position).applyMatrix4(this.camera.matrixWorldInverse)
    let dx=direction.x, dy=-direction.y
    if (Math.abs(dx)+Math.abs(dy)<.00001) { dx=1; dy=0 }
    const halfWidth=Math.max(12,this.width*.5-73)
    const halfHeight=Math.max(12,this.height*.5-Math.min(dy<0 ? 123 : 132,this.height*.32))
    const scale=Math.min(halfWidth/Math.max(1e-8,Math.abs(dx)),halfHeight/Math.max(1e-8,Math.abs(dy)))
    this.bearing.style.left=(this.width*.5+dx*scale).toFixed(1)+'px'
    this.bearing.style.top=(this.height*.5+dy*scale).toFixed(1)+'px'
    this.bearing.style.setProperty('--bearing',(Math.atan2(dy,dx)+Math.PI/2).toFixed(3)+'rad')
    const name=target.label.textContent||nav.reference, distance=direction.length()
    const range=distance.toFixed(distance<.1 ? 3 : distance<10 ? 2 : 1)+' AU'
    if (this.bearingName.textContent!==name) {
      this.bearingName.textContent=name
      this.bearing.setAttribute('aria-label','Face '+name)
      this.bearing.title='Turn to face '+name
    }
    if (this.bearingRange.textContent!==range) this.bearingRange.textContent=range
  }

  private render(time: number) {
    const dt = Math.max(0, Math.min((time - this.lastTime) / 1000, 0.08))
    this.lastTime = time
    const state = this.state
    for (const b of state?.bodies ?? []) {
      const item = this.visuals.get(b.id)!
      const ahead = state?.playing && !this.draft ? Math.min(Math.max(0.045, DT / (DAYS_PER_SECOND * state.speed)), Math.max(0, (performance.now() - this.received) / 1000)) * DAYS_PER_SECOND * state.speed : 0
      item.surface.position.set(b.position[0] + b.velocity[0] * ahead, b.position[1] + b.velocity[1] * ahead, b.position[2] + b.velocity[2] * ahead)
      item.surface.rotation.y = (state!.day * (b.id==='pelagos' ? .045 : .014)) % (Math.PI * 2)
      if (item.surface.userData.updateRift) {
        const nearby=this.camera.position.distanceToSquared(item.surface.position)<(b.displayRadius*2.8)**2
        item.surface.userData.updateRift(state!.day+ahead,nearby)
      }
      if (item.surface.userData.cloudPhase) item.surface.userData.cloudPhase.value=(state!.day*.0018)%1
    }
    const star = state?.bodies.find(b => b.kind === 'star')
    const lightSource = star && this.visuals.get(star.id)
    if (lightSource) this.starlight.position.copy(lightSource.surface.position)
    else this.starlight.position.set(-3, 3, 4)
    const riftLight=this.visuals.get('ember')?.surface.userData.riftLight
    riftLight?.update(this.starlight.position,this.visuals.get('pelagos')?.surface.position)
    this.navigation.update(dt, state?.bodies ?? [], id => this.visuals.get(id)?.surface.position)
    if (this.navigation.dragMode==='fly' && !this.navigation.destination) {
      riftLight?.clearTerrain(this.camera.position,this.controls.target,this.camera.near)
    }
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
    const bodies = state?.bodies ?? []
    const trailAnchor = this.visuals.get(this.trailReference)?.surface.position
    for (const b of bodies) {
      const item = this.visuals.get(b.id)!
      const cameraSpace = this.point.copy(item.surface.position).applyMatrix4(this.camera.matrixWorldInverse)
      item.depth = -cameraSpace.z
      const unitsPerPx = Math.max(this.camera.near, item.depth) * 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / this.height
      const radius = Math.max(b.displayRadius, unitsPerPx * (b.kind === 'star' ? 13 : 5))
      item.radius = radius / unitsPerPx
      item.surface.scale.setScalar(radius)
      item.path.line.visible = this.showTrails && (b.id === this.inspected || b.id === this.draft?.id) && item.path.hasPoints
      if (trailAnchor) item.path.line.position.copy(trailAnchor)
      const p = this.pixel(item.surface.position)
      item.x = p.x; item.y = p.y; item.inFront = p.z >= -1 && p.z <= 1
    }
    this.layoutLabels(bodies)
    this.updateBearing()
    const chosen = this.draft ?? bodies.find(b => b.id === this.inspected)
    const visiblePath=chosen && this.visuals.get(chosen.id)?.path.line.visible
    const description=this.draft ? 'Aiming '+this.draft.name : visiblePath ? 'Showing the orbit of '+chosen!.name : 'Select a body to see its orbit'
    if(this.canvas.getAttribute('aria-description')!==description)this.canvas.setAttribute('aria-description',description)
    this.arrow.visible = !!chosen
    this.velocityHandle.hidden = this.selection.hidden = !chosen
    if (chosen) {
      const origin = this.draft ? new THREE.Vector3(...chosen.position) : this.visuals.get(chosen.id)!.surface.position
      const velocity = new THREE.Vector3(...chosen.velocity)
      const minimum = Math.max(this.controls.getDistance() * 0.018, chosen.displayRadius * 1.65)
      const length = Math.max(minimum, velocity.length() * this.velocityScale)
      const direction = velocity.lengthSq() > 0 ? velocity.normalize() : velocity.set(1, 0, 0)
      this.arrow.position.copy(origin)
      this.arrow.setDirection(direction); this.arrow.setLength(length, minimum * 0.45, minimum * 0.21)
      this.tip.copy(origin).addScaledVector(direction, length)
      const base = this.positionHandle(origin,direction)
      const r = (this.visuals.get(chosen.id)?.radius ?? 12) + 6
      this.selection.hidden = base.z < -1 || base.z > 1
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
    this.sky.render(this.renderer, this.camera)
    this.renderer.render(this.world, this.camera)
  }
}
