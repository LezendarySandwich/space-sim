import * as THREE from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import type { Body, TrailPoint, Vec } from './model'

export function createStars() {
  let seed=0x2961f4ab
  const random=()=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296 }
  const positions:number[]=[], colors:number[]=[], sizes:number[]=[]
  for (let i=0;i<4400;i++) {
    const y=2*random()-1, theta=2*Math.PI*random(), planar=Math.sqrt(1-y*y)
    const distance=i<190 ? 48+random()*115 : 260+910*random()
    positions.push(distance*planar*Math.cos(theta),distance*y,distance*planar*Math.sin(theta))
    const warm=random(), brightness=.33+.67*random()**1.9
    colors.push(brightness*(.72+.28*warm),brightness*(.85+.1*warm),brightness*(1.0-.23*warm))
    sizes.push(.75+1.9*random()**4+(i%211===0 ? 1.5 : 0))
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setAttribute('size',new THREE.Float32BufferAttribute(sizes,1))
  const material=new THREE.ShaderMaterial({
    uniforms:{pixelRatio:{value:Math.min(devicePixelRatio,2)}}, vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`attribute float size; uniform float pixelRatio; varying vec3 tint; void main(){
      tint=color; vec4 v=modelViewMatrix*vec4(position,1.); gl_PointSize=max(1.,size*pixelRatio*clamp(length(position)/max(1.,length(v.xyz)),.4,2.6));
      gl_Position=projectionMatrix*v;}`,
    fragmentShader:`varying vec3 tint; void main(){float r=length(gl_PointCoord-.5)*2.;
      gl_FragColor=vec4(tint,(1.-smoothstep(.2,1.,r))*.92);}`,
  })
  const stars=new THREE.Points(geometry,material); stars.frustumCulled=false; stars.renderOrder=-8; return stars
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
  constructor(width = 2, forecast = false) {
    const material = new LineMaterial({
      linewidth: width, vertexColors: true, transparent: true, opacity: forecast ? 0.98 : 0.78, alphaToCoverage: false,
      depthWrite: false, dashed:false,
      blending: THREE.AdditiveBlending,
    })
    this.line = new Line2(new LineGeometry(), material)
    this.line.frustumCulled = false
    this.line.visible = false
    this.line.renderOrder = forecast ? 0 : -1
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
