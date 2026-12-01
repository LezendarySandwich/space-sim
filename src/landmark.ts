import * as THREE from 'three'

type Point = THREE.Vector3
const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const pigments = new Map<number, THREE.Color>()

// Construction coordinates are hundredths of a planet radius. All vertices are
// baked in radius units so the assembled group can be placed on a local tangent.
class Batch {
  positions: number[] = []
  colors: number[] = []

  tri(a: Point, b: Point, c: Point, pigment: number, value = 1) {
    let color = pigments.get(pigment)
    if (!color) {
      color = new THREE.Color(pigment)
      pigments.set(pigment, color)
    }
    for (const v of [a, b, c]) {
      const x = v.x * .01, z = v.z * .01
      const waterline = Math.sqrt(Math.max(0, 1 - x*x - z*z)) - 1
      this.positions.push(x, v.y * .01 + waterline, z)
      this.colors.push(color.r * value, color.g * value, color.b * value)
    }
  }

  quad(a: Point, b: Point, c: Point, d: Point, pigment: number, value = 1) {
    this.tri(a, b, d, pigment, value)
    this.tri(b, c, d, pigment, value)
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    const v = (i: number, j: number, k: number) => p(x + i * w / 2, y + j * h / 2, z + k * d / 2)
    const a = v(-1, -1, 1), b = v(1, -1, 1), c = v(1, 1, 1), e = v(-1, 1, 1)
    const f = v(-1, -1, -1), g = v(1, -1, -1), h1 = v(1, 1, -1), j = v(-1, 1, -1)
    this.quad(a,b,c,e,color)
    this.quad(g,f,j,h1,color)
    this.quad(e,c,h1,j,color)
    this.quad(f,g,b,a,color)
    this.quad(b,g,h1,c,color)
    this.quad(f,a,e,j,color)
  }

  beam(a: Point, b: Point, radius: number, color: number, sides = 5) {
    const axis = b.clone().sub(a).normalize()
    const ref = Math.abs(axis.y) < 0.8 ? p(0, 1, 0) : p(1, 0, 0)
    const u = ref.cross(axis).normalize(), v = axis.clone().cross(u)
    const ring = (center: Point, i: number) => {
      const angle = i * Math.PI * 2 / sides
      return center.clone().addScaledVector(u, radius * Math.cos(angle)).addScaledVector(v, radius * Math.sin(angle))
    }
    for (let i = 0; i < sides; i++) {
      this.quad(ring(a,i),ring(a,i+1),ring(b,i+1),ring(b,i),color)
      this.tri(b,ring(b,i),ring(b,i+1),color)
    }
  }

  mesh(material: THREE.Material) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    return new THREE.Mesh(geometry, material)
  }
}

type Slice = [x: number, base: number, crest: number, front: number, back: number]
const cliff: Slice[] = [
  [-16.1,-2.15,1.1,2.1,-1.8], [-14.3,-2.0,3.3,2.7,-2.6],
  [-12.6,-2.0,6.3,3.7,-2.9], [-10.6,-1.9,8.4,3.5,-3.2],
  [-8.6,-1.8,9.6,3.7,-3.5], [-7.2,0.3,9.4,3.3,-3.7],
  [-6.0,3.8,9.8,2.8,-3.8], [-4.4,6.1,10.3,2.2,-3.9],
  [-2.6,7.5,10.6,1.9,-3.5], [-0.7,7.9,10.8,2.0,-3.3],
  [1.4,7.4,11.3,2.4,-3.4], [3.2,5.9,11.4,3.0,-3.7],
  [4.5,3.0,11.5,3.7,-3.7], [5.8,-1.8,11.8,4.4,-3.6],
  [7.5,-1.9,11.6,5.1,-3.7], [9.3,-1.9,10.9,5.6,-3.2],
  [11.6,-2.0,8.5,5.1,-2.9], [13.6,-2.0,5.5,4.5,-2.2],
  [15.3,-2.1,2.8,3.8,-1.3], [16.5,-2.15,1.0,2.8,-0.7],
]

const strata = [-3,0.25,1.0,2.5,2.8,4.0,5.4,5.7,7.3,7.7,9.1,9.45,10.9,13]
const rock = [0x292f3a,0x393a43,0x53505a,0x786a65,0x48474e,0x635951,0x9a795b,0x514f51,0x88705e,0x68594e,0xac8765,0x826d53,0x8f7959]
const oxidized = 0x98553b, iron = 0x444e55, weathered = 0xb4a58a, copper = 0xd59357

function headland(stone: Batch) {
  const face = (s: Slice, level: number, front: boolean) => {
    const [x, bottom, top, near, far] = s
    const fold = .64*Math.sin(x*.22+.6) + .38*Math.sin(x*.47-level*.13) + .34*Math.tanh((x-2.1)*1.35)
    const y = THREE.MathUtils.clamp(level + fold, bottom, top)
    const fraction = (y - bottom) / (top - bottom)
    const chips = 0.28 * Math.sin(2.1 * y + x * 0.56) + 0.19 * Math.cos(y * 4.8 - x * 0.39)
    return p(x, y, front ? near - 0.76 * fraction + chips : far + 0.65 * fraction - chips)
  }
  for (let i = 0; i < cliff.length - 1; i++) {
    const a = cliff[i], b = cliff[i + 1]
    const shade = 0.88 + 0.14 * Math.sin(i * 1.78)
    for (let j = 0; j < strata.length - 1; j++) {
      const lo = strata[j], hi = strata[j + 1]
      if (hi < Math.min(a[1], b[1]) || lo > Math.max(a[2], b[2])) continue
      stone.quad(face(a,lo,true), face(b,lo,true), face(b,hi,true), face(a,hi,true), rock[j], shade)
      stone.quad(face(b,lo,false), face(a,lo,false), face(a,hi,false), face(b,hi,false), rock[j], shade * 0.92)
    }
    const crest = (s: Slice) => p(s[0], s[2] + 0.28 + 0.12 * Math.sin(s[0]), (s[3]+s[4]) * 0.44)
    stone.quad(face(a,13,true), face(b,13,true), crest(b), crest(a), 0xa18b61, shade)
    stone.quad(crest(a), crest(b), face(b,13,false), face(a,13,false), 0x737552, shade)
    stone.quad(face(a,-3,false), face(b,-3,false), face(b,-3,true), face(a,-3,true), 0x514545)
  }
  for (const s of [cliff[0],cliff[cliff.length-1]]) {
    stone.quad(face(s,-3,true),face(s,-3,false),face(s,13,false),face(s,13,true),rock[1])
  }
}

function basaltStack(batch: Batch, x: number, z: number, radius: number, height: number, lean: number) {
  const levels = [-1.9,0.12,height*0.36,height*0.68,height*0.73,height]
  const widths = [1.18,1.0,0.80,0.64,0.65,0.38]
  const tones = [0x353c43,0x514e52,0x65574f,0x9c795e,0x746451,0xb2976c]
  const vertex = (j: number, side: number) => {
    const t = (side % 7) * Math.PI * 2 / 7
    const r = radius * widths[j] * (1 + 0.15 * Math.sin(side % 7 * 17 + x))
    return p(x + r * Math.cos(t) + lean * Math.max(0, levels[j]/height),
      levels[j] + (j > 0 ? 0.13 * Math.sin(t*2 + x) : 0),
      z + 0.69 * r * Math.sin(t))
  }
  for (let i = 0; i < 7; i++) {
    for (let j = 0; j < levels.length - 1; j++)
      batch.quad(vertex(j,i+1),vertex(j,i),vertex(j+1,i),vertex(j+1,i+1),tones[j],0.88 + 0.11*Math.cos(i))
    batch.tri(vertex(5,i+1),vertex(5,i),p(x+lean,height+0.3,z),tones[5])
  }
}

function receiver(solid: Batch, glow: Batch) {
  const hub = p(6.8,14.45,-0.85)
  const feet = [p(5.2,11.2,0.5),p(8.7,11.0,0.1),p(7.0,11.3,-2.35)]
  feet.forEach((foot, i) => {
    solid.beam(foot,hub,0.16,iron)
    solid.beam(foot.clone().lerp(hub,0.19), feet[(i+1)%3].clone().lerp(hub,0.64), 0.068,copper)
  })
  const axis = p(-0.44,0.44,0.77).normalize()
  const side = p(0,1,0).cross(axis).normalize()
  const up = axis.clone().cross(side)
  const point = (r: number, index: number) => {
    const angle = index * Math.PI / 8
    return hub.clone().addScaledVector(side,r * Math.cos(angle)).addScaledVector(up,r * Math.sin(angle))
      .addScaledVector(axis,0.15 * r * r)
  }
  const focus = hub.clone().addScaledVector(axis,2.05)
  for (let i = 0; i < 16; i++) {
    const panel = i % 4 === 0 ? 0xd8c7a3 : i % 2 === 0 ? 0xe8dfc9 : 0xc5c1ae
    solid.tri(hub,point(1.1,i),point(1.1,i+1),panel)
    solid.quad(point(1.1,i),point(2.05,i),point(2.05,i+1),point(1.1,i+1),panel)
    solid.beam(point(2.05,i),point(2.05,i+1),0.07,oxidized,4)
    if (i % 4 === 0) solid.beam(point(1.84,i),focus,0.054,iron,4)
  }
  glow.beam(focus,focus.clone().addScaledVector(axis,0.28),0.13,0xffc267)
}

function station(solid: Batch, glow: Batch) {
  const floor = 11.31, cx = -1.7, cz = -0.55
  solid.box(cx,floor,cz,4.9,0.3,2.9,iron)
  solid.box(cx,12.15,cz,4.05,1.50,2.16,oxidized)
  // The low windward eave and long east overhang shade the window ribbon.
  solid.quad(p(-4.06,12.92,0.95),p(0.70,12.92,0.95),p(0.7,13.51,-0.42),p(-4.06,13.51,-0.42),0x775147)
  solid.quad(p(-4.06,13.51,-0.42),p(0.7,13.51,-0.42),p(0.7,12.88,-1.95),p(-4.06,12.88,-1.95),0x925f49)
  for (const x of [-3.74,0.33]) solid.tri(p(x,12.87,-1.63),p(x,12.87,0.54),p(x,13.45,-0.42),0xb78b65)
  for (const x of [-3.18,-2.22,-1.26]) {
    solid.box(x,12.26,0.551,0.88,0.70,0.075,iron)
    glow.box(x,12.26,0.61,0.65,0.46,0.035,0xffba69)
  }
  solid.box(-0.03,11.93,0.559,0.67,1.14,0.075,0x494e50)
  glow.box(-0.03,12.28,0.614,0.33,0.28,0.045,0xffce87)
  for (const x of [-3.7,0.25]) for (const z of [-1.48,0.47])
    solid.beam(p(x,9.72,z),p(x,floor,z),0.13,iron)
  solid.beam(p(-3.49,12.85,-1.04),p(-3.49,14.05,-1.04),0.19,iron)
  solid.box(-3.49,14.09,-1.04,0.53,0.10,0.51,weathered)

  // A narrow raised boardwalk follows the lip of the arch to the receiver.
  const steps = [p(0.50,11.43,0.42),p(2.40,11.78,0.72),p(4.45,12.0,0.72),p(5.70,12.06,0.43)]
  for (let i=0;i<steps.length-1;i++) {
    const a=steps[i], b=steps[i+1]
    const edge=(v:Point,z:number,h=0) => p(v.x,v.y+h,v.z+z)
    solid.quad(edge(a,0.49),edge(b,0.49),edge(b,-0.49),edge(a,-0.49),weathered)
    solid.beam(edge(a,0.48,0.64),edge(b,0.48,0.64),0.056,iron)
    solid.beam(edge(a,0.48,-0.45),edge(a,0.48,0.64),0.066,iron)
  }
  for (const x of [2.4,4.45]) glow.box(x,11.98,1.22,0.17,0.13,0.13,0xffc477)
  // An ochre survey pennant picks out the distant shoulder in silhouette.
  const mast = p(-9.12,12.27,-0.16)
  solid.beam(p(-9.12,8.45,-0.16),mast,0.085,weathered)
  solid.tri(mast,p(-10.55,12.16,0.03),p(-10.40,11.56,0.15),0xc66f37)
  solid.tri(p(-10.55,12.16,0.03),p(-11.59,11.80,0.18),p(-10.40,11.56,0.15),0xcd9655)
}

// Wind-sheared coastal grass grows only in a few sheltered pockets on the crest.
function tussock(solid: Batch, x: number, y: number, z: number, scale: number) {
  for (let i=0;i<9;i++) {
    const direction=i*2.39, height=scale*(0.63+0.29*Math.sin(i*1.88))
    const root=p(x+0.21*scale*Math.cos(direction),y,z+0.19*scale*Math.sin(direction))
    const vein=root.clone().add(p(-0.23*height,height*0.68,0.20*height*Math.sin(direction)))
    const tip=vein.clone().add(p(-0.47*height,height*0.36,0.09*height*Math.sin(direction)))
    const left=vein.clone().add(p(0,0,-0.12*scale))
    const right=vein.clone().add(p(0,0,0.12*scale))
    solid.tri(root,right,left,0x647358)
    solid.tri(left,right,tip,0x9b9a67)
  }
}

// Flat benches dip into the water at both feet of the cliff. Each follows the curved waterline.
function tidalBench(batch: Batch, x: number, z: number, width: number, depth: number, height: number, seed: number) {
  const top: Point[] = [], bottom: Point[] = []
  for (let i = 0; i < 13; i++) {
    const a = i * 2 * Math.PI / 13, chip = .83 + .15 * Math.sin(i*2.7+seed)
    const dx = width*Math.cos(a)*chip, dz = depth*Math.sin(a)*chip - dx*.18
    top.push(p(x+dx, height*(.84+.18*Math.sin(i*1.91+seed)), z+dz))
    bottom.push(p(x+dx*1.12, -.9, z+dz*1.16))
  }
  const center = p(x, height*1.27,z)
  for (let i = 0; i < top.length; i++) {
    const j = (i+1)%top.length
    batch.tri(center,top[j],top[i],0x867962,.78+.17*Math.sin(i+seed))
    batch.quad(bottom[j],bottom[i],top[i],top[j],0x50535b)
  }
}

function coastalMaterial() {
  const material = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 coastPoint; varying vec3 coastFacing;\n' + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ncoastPoint=position; coastFacing=normal;')
    shader.fragmentShader = 'varying vec3 coastPoint; varying vec3 coastFacing;\n' + shader.fragmentShader
    // Blue skylight opens the cliff's seaward face. The nearby windows spill amber onto the ridge.
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float sky=.52+.48*dot(normalize(coastFacing),normalize(vec3(-.32,.72,.81)));
      float spill=exp(-31.*length((coastPoint-vec3(-.021,.118,.009))*vec3(1.,.85,1.)));
      outgoingLight += diffuseColor.rgb*(vec3(.20,.29,.40)*sky+vec3(.78,.28,.062)*spill);
      float stone=(1.-smoothstep(.103,.115,coastPoint.y))*smoothstep(.005,.024,coastPoint.y);
      float seam=coastPoint.x*197.+coastPoint.z*64.+coastPoint.y*27.+.52*sin(coastPoint.y*118.+coastPoint.x*32.);
      float fissure=abs(sin(seam)), aa=min(.29,fwidth(seam));
      float broken=(1.-smoothstep(.026,.085+aa,fissure))*(.5+.5*sin(coastPoint.y*73.-coastPoint.x*26.));
      float grain=sin(coastPoint.x*347.+4.*sin(coastPoint.y*97.))*sin(coastPoint.y*681.+coastPoint.z*219.);
      outgoingLight *= 1.+stone*(.055*grain-.30*broken);
      #include <opaque_fragment>`)
  }
  return material
}

function receiverLamp() {
  const size = 64, pixels = new Uint8Array(size*size*4)
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const d = Math.hypot((x+.5)/size-.5,(y+.5)/size-.5)*2, i = (y*size+x)*4
    pixels[i]=255; pixels[i+1]=169; pixels[i+2]=78
    pixels[i+3]=Math.round(255*Math.max(0,Math.exp(-d*5.5)-Math.exp(-5.5)))
  }
  const map=new THREE.DataTexture(pixels,size,size)
  map.colorSpace=THREE.SRGBColorSpace; map.magFilter=THREE.LinearFilter; map.minFilter=THREE.LinearFilter; map.needsUpdate=true
  const lamp=new THREE.Sprite(new THREE.SpriteMaterial({map,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}))
  lamp.position.set(.058,.151,.008); lamp.scale.setScalar(.077); lamp.name='Receiver light'
  return lamp
}

export function createLanternCape(): THREE.Group {
  const land = new Batch(), light = new Batch()
  headland(land)
  tidalBench(land,15.4,-1.6,8.7,6.8,2.4,.9)
  tidalBench(land,21.7,-3.5,6.7,4.2,1.16,2.3)
  tidalBench(land,24.5,-5.7,6.2,3.8,.52,4.1)
  tidalBench(land,-12.4,.3,6.7,5.8,1.18,3.2)
  tidalBench(land,-17.6,1.4,6.5,4.4,.65,5.2)
  tidalBench(land,11.0,7.5,4.2,2.9,.51,1.3)
  tidalBench(land,-28.6,17.8,5.8,4.1,.59,3.8)
  basaltStack(land,-30.2,18.5,2.1,7.6,-1.45)
  basaltStack(land,-26.9,16.9,1.6,3.4,-.54)
  basaltStack(land,21.6,13.5,1.8,4.4,.67)
  basaltStack(land,-13.0,7.0,1.25,4.5,-0.55)
  basaltStack(land,-15.5,8.4,1.14,2.1,-0.25)
  basaltStack(land,-9.2,8.0,0.57,1.0,-0.16)
  basaltStack(land,10.9,8.7,1.71,5.1,0.42)
  basaltStack(land,13.25,9.2,0.87,2.5,0.35)
  basaltStack(land,7.7,9.7,0.58,0.8,0.3)
  // Fractured columns break the surf-facing scree on both piers.
  basaltStack(land,9.0,5.15,0.84,5.7,-0.16)
  basaltStack(land,10.4,5.47,0.94,4.6,-0.28)
  basaltStack(land,11.65,5.42,0.69,3.3,-0.28)
  basaltStack(land,-11.5,3.65,0.76,3.7,-0.12)
  basaltStack(land,-12.55,3.66,0.54,2.75,-0.18)
  tussock(land,-7.45,9.52,0.54,0.96)
  tussock(land,-6.85,9.62,0.27,0.64)
  tussock(land,4.01,11.51,-1.88,0.77)
  tussock(land,8.65,11.14,1.2,1.14)
  receiver(land,light)
  station(land,light)
  const root = new THREE.Group()
  root.name = 'Lantern Cape'
  const stone = land.mesh(coastalMaterial())
  stone.name = 'Headland and coast station'
  const practicals = light.mesh(new THREE.MeshBasicMaterial({ vertexColors:true, toneMapped:false }))
  practicals.name = 'Station lamps'
  root.add(stone,practicals,receiverLamp())
  return root
}
