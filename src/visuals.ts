import * as THREE from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import type { Body, TrailPoint, Vec } from './model'

export function createStars() {
  let seed = 0x2961f4ab
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const positions = [], colors = [], sizes = []
  for (let i = 0; i < 14500; i++) {
    const y = 2 * random() - 1, theta = 2 * Math.PI * random(), radius = Math.sqrt(1 - y * y) * 380
    positions.push(radius * Math.cos(theta), y * 380, radius * Math.sin(theta))
    const tint = random(), brightness = 0.38 + 0.61 * random() ** 1.7
    colors.push(brightness * (0.68 + 0.29 * tint), brightness * (0.83 + tint * 0.12), brightness * (1 - 0.13 * tint))
    sizes.push(0.8 + 1.65 * random() ** 3 + (random() > 0.988 ? 1.7 : 0))
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1))
  const material = new THREE.ShaderMaterial({
    uniforms: { pixelRatio: { value: Math.min(devicePixelRatio, 2) } },
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float size; uniform float pixelRatio; varying vec3 tint;
      void main() {tint=color; gl_PointSize=max(1.,size*pixelRatio); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 tint; void main(){float r=length(gl_PointCoord-0.5)*2.;
      gl_FragColor=vec4(tint,1.-smoothstep(.17,1.,r));}`,
  })
  const stars = new THREE.Points(geometry, material)
  stars.frustumCulled = false
  stars.renderOrder = -4
  return stars
}

export function createGrid() {
  const material = new THREE.ShaderMaterial({
    uniforms: { spacing: { value: 0.58 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 ground; void main(){ vec4 world=modelMatrix*vec4(position,1.);
      ground=world.xz; gl_Position=projectionMatrix*viewMatrix*world; }`,
    fragmentShader: `varying vec2 ground; uniform float spacing;
      void main(){ vec2 p=ground/spacing; vec2 line=abs(fract(p-0.5)-0.5)/max(fwidth(p),vec2(0.001));
        float distanceFade=1.-smoothstep(2.,12.,length(p));
        float alpha=(1.-smoothstep(0.,1.,min(line.x,line.y)))*distanceFade*.105;
        gl_FragColor=vec4(.28,.43,.49,alpha); }`,
  })
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), material)
  grid.rotation.x = -Math.PI / 2
  grid.position.y = -0.35
  grid.renderOrder = -2
  return grid
}

export class OrbitPath {
  readonly line: Line2
  hasPoints = false
  private color = new THREE.Color()
  constructor(width = 1.9, dashed = false) {
    const material = new LineMaterial({
      linewidth: width, vertexColors: true, transparent: dashed, opacity: dashed ? 0.92 : 1, alphaToCoverage: true,
      depthWrite: false, dashed, dashScale: 1, dashSize: 0.035, gapSize: 0.035,
      blending: THREE.NormalBlending,
    })
    this.line = new Line2(new LineGeometry(), material)
    this.line.frustumCulled = false
    this.line.visible = false
    this.line.renderOrder = dashed ? 0 : -1
  }
  set(points: Vec[], color: string, fade: number[]) {
    this.hasPoints = points.length > 1
    this.line.visible = this.hasPoints
    if (!this.line.visible) return
    const geometry = new LineGeometry()
    geometry.setPositions(points.flat())
    this.color.set(color)
    const colors = fade.flatMap(f => [this.color.r * f, this.color.g * f, this.color.b * f])
    geometry.setColors(colors)
    this.line.geometry.dispose()
    this.line.geometry = geometry
    if (this.line.material.dashed) this.line.computeLineDistances()
  }
  updateTrail(body: Body, points: TrailPoint[]) {
    const coords = points.map(p => p.position)
    this.set(coords, body.color, points.map((_, i) => 0.025 + 0.95 * (i / Math.max(1, points.length - 1)) ** 1.16))
  }
  dispose() {
    this.line.removeFromParent()
    this.line.geometry.dispose()
    this.line.material.dispose()
  }
}
