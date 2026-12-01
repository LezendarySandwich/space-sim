import * as THREE from 'three'
import { riftActivity } from './riftActivity'

type XZ = { x: number, z: number }
type Vertex = { p: THREE.Vector3, color: THREE.Color, heat: number, softened?: boolean, coverage?: number }
const tau = Math.PI * 2
const hub: XZ = { x: -0.009, z: 0.005 }
const from = (x: number, z: number): XZ => ({ x, z })
const clamp = (x: number) => THREE.MathUtils.clamp(x, 0, 1)
const step = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b)
const lerp = THREE.MathUtils.lerp
const color = (hex: number) => new THREE.Color(hex)
const curved = (q: XZ) => Math.sqrt(Math.max(0, 1 - q.x*q.x - q.z*q.z)) - 1

function vertex(q: XZ, elevation: number, tint: THREE.Color, heat = 0): Vertex {
  return { p: new THREE.Vector3(q.x, curved(q) + elevation, q.z), color: tint, heat }
}

class Surface {
  positions: number[] = []
  colors: number[] = []
  heat: number[] = []
  coverage: number[] = []
  smoothVertices: (Vertex | undefined)[] = []

  triangle(a: Vertex, b: Vertex, c: Vertex) {
    for (const v of [a, b, c]) {
      this.positions.push(v.p.x, v.p.y, v.p.z)
      this.colors.push(v.color.r, v.color.g, v.color.b)
      this.heat.push(v.heat)
      this.coverage.push(v.coverage ?? 1)
      this.smoothVertices.push(v.softened ? v : undefined)
    }
  }

  quad(a: Vertex, b: Vertex, c: Vertex, d: Vertex) {
    this.triangle(a,b,d)
    this.triangle(b,c,d)
  }

  mesh(material: THREE.Material) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions,3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors,3))
    geometry.setAttribute('crustCoverage',new THREE.Float32BufferAttribute(this.coverage,1))
    geometry.setAttribute('emberHeat', new THREE.Float32BufferAttribute(this.heat,1))
    geometry.computeVertexNormals()
    // Weathered upper scree blends across adjacent faces; split faces and
    // angular spires retain their individual fracture planes.
    const normals=geometry.getAttribute('normal')
    const sums=new Map<Vertex, THREE.Vector3>(), normal=new THREE.Vector3()
    this.smoothVertices.forEach((v,i) => {
      if (!v) return
      const sum=sums.get(v) ?? new THREE.Vector3()
      sum.add(normal.fromBufferAttribute(normals,i))
      sums.set(v,sum)
    })
    for (const sum of sums.values()) sum.normalize()
    this.smoothVertices.forEach((v,i) => {
      if (!v) return
      normal.fromBufferAttribute(normals,i).lerp(sums.get(v)!, .62).normalize()
      normals.setXYZ(i,normal.x,normal.y,normal.z)
    })
    geometry.computeBoundingSphere()
    return new THREE.Mesh(geometry, material)
  }
}

// Each branch follows offsets in a different fault direction. The opposite banks
// use the same curve and width, so the molten floor remains physically recessed.
const paths: XZ[][] = [
  [hub,from(.001,.023),from(-.016,.043),from(-.010,.055),from(-.023,.076),from(-.016,.091),
    from(-.034,.108),from(-.030,.126),from(-.047,.147),from(-.040,.167)],
  [hub,from(-.036,-.004),from(-.045,-.021),from(-.067,-.023),from(-.088,-.038),from(-.109,-.040),
    from(-.128,-.058),from(-.159,-.064),from(-.179,-.083),from(-.203,-.086),from(-.236,-.103)],
  [hub,from(.016,-.002),from(.035,-.017),from(.058,-.015),from(.079,-.034),from(.103,-.035),
    from(.124,-.049),from(.148,-.048),from(.172,-.068),from(.196,-.073),from(.228,-.091)],
]

function chamber(branch: number, s: number) {
  const center=[.34,.24,.39][branch], spread=[.12,.10,.13][branch]
  return Math.exp(-Math.pow((s-center)/spread,2))
}

function fault(branch: number, s: number) {
  const path = paths[branch]
  const index = clamp(s) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(index))
  const a = path[i], b = path[i+1], k = index - i
  const dx = b.x - a.x, dz = b.z-a.z, len = Math.hypot(dx,dz)
  const profile = (1 - step(.67,1,s)) * (1.02 - .42*s)
  const width = (.0198 + .015*chamber(branch,s) + .0038*Math.sin(18*s+branch*2) + .0030*Math.cos(39*s-branch)) * profile
  return { x: lerp(a.x,b.x,k), z: lerp(a.z,b.z,k), nx: -dz/len, nz: dx/len, width }
}

function offset(q: ReturnType<typeof fault>, amount: number): XZ {
  return from(q.x + q.nx * q.width * amount, q.z + q.nz * q.width * amount)
}

function planarRidge(q: XZ) {
  const x = (q.x + .085)/.121, z = (q.z + .081 - (q.x + .085)*.14)/.037
  const rear = .044 * Math.exp(-x*x-z*z)
  const fx = (q.x-.115)/.072, fz = (q.z-.059+(q.x-.115)*.39)/.034
  return rear + .024*Math.exp(-fx*fx-fz*fz)
}

function relief(q: XZ, s: number, t: number) {
  const wave = .0048*Math.sin(q.x*43 - q.z*28) + .0035*Math.cos(q.z*91 + q.x*25)
  const layered = .0036 * Math.abs(Math.sin(q.x*64 + q.z*105 + Math.sin(q.x*19)))
  const margin = Math.pow(Math.abs(2*t-1),4)
  const lip = (.005 + .006*Math.sin(q.x*56 + q.z*41)) * margin
  const grain = .0015*Math.sin(q.x*222+q.z*160)*Math.cos(q.z*187)
  const mass = .021 + planarRidge(q) + wave + layered + lip + grain
  return lerp(mass,-.0125,step(.55,.87,s))
}

function coreHeight(q: XZ, s: number) {
  return lerp(.0140 + .20*planarRidge(q) + .0010*Math.sin(q.x*93-q.z*86), -.0095, step(.60,.82,s))
}

function bankPoint(branch: number, s: number, t: number) {
  const a = fault(branch,s), b = fault((branch+1)%3,s)
  const angle = (q: XZ) => Math.atan2((q.z-hub.z)/.163,(q.x-hub.x)/.27)
  const start = angle(a), end = start + (angle(b)-start+tau)%tau
  const radius = (q: XZ) => Math.hypot((q.x-hub.x)/.27,(q.z-hub.z)/.163)
  const theta = lerp(start,end,t)
  const rim = 1 + Math.sin(t*Math.PI)*(.043*Math.sin(theta*11+.7) + .046*Math.cos(theta*5.2))
  const r = lerp(radius(a),radius(b),t)*rim
  const left = a.width * Math.pow(1-t,5), right = b.width * Math.pow(t,5)
  return from(hub.x+Math.cos(theta)*r*.27 + a.nx*left - b.nx*right,
    hub.z+Math.sin(theta)*r*.163 + a.nz*left - b.nz*right)
}

function topVertex(q: XZ, s: number, t: number) {
  const near = Math.pow(Math.abs(2*t-1),8) * (1-step(.60,.93,s))
  const natural = .5+.27*Math.sin(q.x*34-q.z*22)+.17*Math.cos(q.z*68+q.x*13)
  const ash = color(0x342e42).lerp(color(0x625d6e),clamp(natural))
  ash.lerp(color(0x746a72),step(.60,.90,s)*.66).lerp(color(0x815043),near*.33)
  return {...vertex(q,relief(q,s,t),ash,near*.035), softened:true, coverage:1-step(.59,.91,s)}
}

const rings = [.079,.11,.15,.19,.23,.27,.32,.37,.42,.48,.54,.60,.66,.71,.76,.81,.85,.89,.93,.97,1]
const lanes = 20

function plateSector(rock: Surface, branch: number) {
  const grid = rings.map((s,i) => Array.from({ length: lanes+1 },(_,j) => {
    const end = j===0 || j===lanes
    const t = (j + (end ? 0 : .33*Math.sin(j*17+i*4.77+branch*2))) / lanes
    const jitter = end || i===0 || i===rings.length-1 ? 0 : .013*Math.cos(j*12.4+i*2.3)
    const r = s+jitter
    return topVertex(bankPoint(branch,r,t),r,t)
  }))
  for (let i=0;i<rings.length-1;i++) for (let j=0;j<lanes;j++) {
    const a=grid[i][j], b=grid[i][j+1], c=grid[i+1][j+1], d=grid[i+1][j]
    if ((i+j)%2) rock.quad(a,b,c,d)
    else { rock.triangle(a,b,c); rock.triangle(a,c,d) }
  }
  // Broken scarp walls: a leaning toe, an undercut stratum and a chipped lip.
  for (const side of [0,lanes]) {
    const edgeBranch = side===0 ? branch : (branch+1)%3, sign = side===0 ? 1 : -1
    const tiers = rings.map((s,i) => {
      const lip=grid[i][side], f=fault(edgeBranch,s), h=lip.p.y-curved(lip.p)
      const floor=coreHeight(f,s), falloff=(1-step(.62,.93,s))*(.91+.35*chamber(edgeBranch,s))
      const layers = [
        [.52,0,0x682e29,.58], [.72,.20,0x8a4934,.30], [.84,.42,0x915d45,.13],
        [.78,.53,0x59403d,.090], [.92,.76,0x735952,.037],
      ]
      const row=layers.map(([width,level,tint,warmth]) => {
        const q=offset(f,sign*width)
        return {...vertex(q,lerp(floor,h,level),color(tint),falloff*warmth), coverage:1-step(.74,.96,s)}
      })
      row.push(lip)
      return row
    })
    for(let i=0;i<tiers.length-1;i++) for(let k=0;k<tiers[i].length-1;k++)
      rock.quad(tiers[i][k],tiers[i+1][k],tiers[i+1][k+1],tiers[i][k+1])
  }
  // Inward-facing, broken ends of the three shoulders around the junction.
  for(let j=0;j<lanes;j++) {
    const a=grid[0][j], b=grid[0][j+1]
    const lower=(v: Vertex) => vertex(from(v.p.x*.98+hub.x*.02,v.p.z*.98+hub.z*.02),.014,color(0x70382b),.39)
    rock.quad(lower(a),lower(b),b,a)
  }
}

function moltenFloor(lava: Surface, branch: number) {
  const widths=[-1.03,-.57,-.22,.06,.31,.62,1.03]
  const strip = Array.from({length:42},(_,i) => {
    const s=i/41, f=fault(branch,s)
    const strength=(1-step(.63,.97,s))*(.83+.16*Math.sin(23*s+branch)+.13*Math.cos(s*57+1))
    return widths.map((width,j) => {
      const skew=width + (j>0 && j<widths.length-1 ? .08*Math.sin(32*s+branch)*Math.sin(j*.65) : 0)
      const q=offset(f,skew)
      const channel=1-step(.04,.85,Math.abs(skew))
      const tint=color(0x5a302e).lerp(color(0xe17835),clamp(strength*(.26+channel*.86)))
      tint.lerp(color(0xffbd5e),clamp((channel-.34)*1.72*strength))
      tint.lerp(color(0xffefb0),chamber(branch,s)*step(.38,.95,channel)*.96)
      return vertex(q,coreHeight(q,s)+.00065*channel,tint)
    })
  })
  for(let i=0;i<strip.length-1;i++) for(let k=0;k<widths.length-1;k++)
    lava.quad(strip[i][k],strip[i][k+1],strip[i+1][k+1],strip[i+1][k])
  // Each triangular lobe connects into a single small molten chamber.
  const c=vertex(hub,.0149,color(0xffb75c))
  const a=fault(branch,rings[0]), b=fault((branch+1)%3,rings[0])
  const left=offset(a,.65), right=offset(b,-.65)
  lava.triangle(c,vertex(left,.0140,color(0xa4542d)),vertex(right,.0140,color(0xb06734)))
}

// Sheared fins use an irregular footprint, a broken sloping crown and several
// differently tilted fracture planes. Their skew changes with height.
function fin(rock: Surface, x: number, z: number, length: number, breadth: number,
  height: number, angle: number, lean: number, seed: number) {
  const footprint=[[-.53,-.22],[-.28,-.52],[.31,-.43],[.49,-.15],[.38,.34],[.03,.52],[-.47,.29]]
  const layers=[[-.012,1.22,0],[height*.21,1.04,.12],[height*.56,.70,.43],
    [height*.61,.67,.51],[height*.84,.43,.70],[height,.25,1]]
  const rings=layers.map(([h,scale,shear],i) => footprint.map(([u,v],k) => {
    const lowPlate=height<.12 && length>.05
    const crownWidth=scale + (lowPlate && i>1 ? (i-1)*.075 : 0)
    const irregular=1+.13*Math.sin(k*3.97+seed)
    const along=u*length*crownWidth*irregular + shear*lean
    const across=v*breadth*crownWidth*(1+.12*Math.sin(k*1.93+i+seed)) + shear*.10*breadth
    const q=from(x+along*Math.cos(angle)-across*Math.sin(angle),z+along*Math.sin(angle)+across*Math.cos(angle))
    const brokenTop=1 + Math.max(0,h)/height * ((lowPlate ? -.67*(u+.50) : -.21*(u+.12)) + .06*Math.sin(k*2.1+seed))
    const warmSide = clamp(.56 + .42*Math.sin(k*.88+seed))
    const tint=color([0x504a5a,0x403848,0x4d4354,0x75616a,0x594e60,0x867781][i])
      .lerp(color(0x8e6350),i===0 ? .09 : .075*warmSide)
    return vertex(q,h*brokenTop,tint,.014*warmSide*(1-shear))
  }))
  for(let j=0;j<rings.length-1;j++) for(let k=0;k<footprint.length;k++) {
    const n=(k+1)%footprint.length
    rock.quad(rings[j][n],rings[j][k],rings[j+1][k],rings[j+1][n])
  }
  const top=rings[rings.length-1]
  const crown=vertex(from(x+(lean+.026*length)*Math.cos(angle),z+(lean+.026*length)*Math.sin(angle)),
    height*(height<.12 && length>.05 ? .78 : 1.037),color(0x846f74))
  for(let k=0;k<top.length;k++) rock.triangle(top[(k+1)%top.length],top[k],crown)
}

// Project detached pieces directly onto the already-built upper terrain. Their
// feet sink into that triangle instead of hanging above a steeply sloped face.
function stoneFloor(q: XZ, positions: number[], count: number) {
  let elevation = curved(q)-.007
  for(let i=0;i<count;i+=9) {
    const x0=positions[i], z0=positions[i+2]
    const x1=positions[i+3]-x0, z1=positions[i+5]-z0
    const x2=positions[i+6]-x0, z2=positions[i+8]-z0
    const determinant=x1*z2-x2*z1
    if (Math.abs(determinant)<1e-9) continue
    const dx=q.x-x0, dz=q.z-z0
    const u=(dx*z2-x2*dz)/determinant, v=(x1*dz-dx*z1)/determinant
    if (u<0 || v<0 || u+v>1) continue
    const y=positions[i+1]+u*(positions[i+4]-positions[i+1])+v*(positions[i+7]-positions[i+1])
    elevation=Math.max(elevation,y)
  }
  return elevation-curved(q)
}

function fragment(rock: Surface, q: XZ, y: number, span: number, spin: number, heat: number) {
  const lower: Vertex[]=[], upper: Vertex[]=[]
  for(let k=0;k<5;k++) {
    const a=k*tau/5, r=span*(.72+.16*Math.cos(k*3.93+spin))
    const along=r*Math.cos(a), across=r*.53*Math.sin(a)
    const dx=along*Math.cos(spin)-across*Math.sin(spin)
    const dz=along*Math.sin(spin)+across*Math.cos(spin)
    lower.push(vertex(from(q.x+dx,q.z+dz),y-.45*span,color(0x463e4d),heat*.33))
    upper.push(vertex(from(q.x+dx*.78,q.z+dz*.82),y+span*(.21-.18*Math.cos(a)),
      color(0x60566a).lerp(color(0x95674c),heat),heat))
  }
  const ridge=vertex(from(q.x-.09*span,q.z),y+span*.38,color(0x79707a),heat*.30)
  for(let k=0;k<5;k++) {
    const n=(k+1)%5
    rock.quad(lower[n],lower[k],upper[k],upper[n])
    rock.triangle(upper[n],upper[k],ridge)
  }
}

function talus(rock: Surface) {
  let seed=7113
  const random=() => {seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296}
  const count=rock.positions.length
  // Loosely grouped scree fans mark the larger fallen plates' landing sites.
  for(const [x,z,length,depth,n] of [[.108,.083,.097,.051,24],[-.14,.046,.079,.035,16],[-.087,-.056,.064,.023,14],[.205,.04,.044,.071,12],[-.218,.035,.043,.067,13]]) {
    for(let i=0;i<n;i++) {
      const q=from(x+length*(random()-.5),z+depth*(random()-.5))
      const span=.0022+.009*Math.pow(random(),2.4)
      fragment(rock,q,stoneFloor(q,rock.positions,count)-span*.18,span,-.68+random()*1.9,.012)
    }
  }
  // Thin black cap fragments interrupt the hottest pools inside the fault.
  for(const [branch,s,bias,span] of [[0,.32,-.29,.0051],[0,.53,.24,.0039],
    [1,.23,-.3,.0055],[1,.50,.22,.0032],[2,.37,.31,.0052],[2,.61,-.23,.0031]]) {
    const f=fault(branch,s), q=offset(f,bias)
    fragment(rock,q,coreHeight(q,s)+.0009,span,Math.atan2(-f.nx,f.nz),.09)
  }
}

function basaltMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors:true, side:THREE.DoubleSide, roughness:.98 })
  material.color.setRGB(.61,.70,.91)
  // Baked bounce is limited to the inner shoulders. Fine mineral grain fades
  // with distance before it can make the surface sparkle in orbit.
  material.onBeforeCompile = shader => {
    shader.vertexShader=shader.vertexShader.replace('#include <common>',
      '#include <common>\nattribute float emberHeat; attribute float crustCoverage; varying float heat; varying float stoneCoverage; varying vec3 stonePosition;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nheat = emberHeat; stoneCoverage = crustCoverage; stonePosition = position;')
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>', `#include <common>
      varying float heat; varying float stoneCoverage; varying vec3 stonePosition;
      float grainHash(vec3 p) {
        p=fract(p*.1031); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z);
      }
      float stoneNoise(vec3 q) {
        vec3 p=floor(q), u=fract(q); u=u*u*(3.-2.*u);
        return mix(mix(mix(grainHash(p),grainHash(p+vec3(1,0,0)),u.x),
                       mix(grainHash(p+vec3(0,1,0)),grainHash(p+vec3(1,1,0)),u.x),u.y),
                   mix(mix(grainHash(p+vec3(0,0,1)),grainHash(p+vec3(1,0,1)),u.x),
                       mix(grainHash(p+vec3(0,1,1)),grainHash(p+vec3(1,1,1)),u.x),u.y),u.z);
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float footprint=max(length(dFdx(stonePosition)),length(dFdy(stonePosition)));
        if (stoneCoverage<.999) {
          float patches=.56*stoneNoise(stonePosition*101.)+.29*stoneNoise(stonePosition*313.)+.15*stoneNoise(stonePosition*919.);
          if (patches>stoneCoverage) discard;
        }
        float coarse=(stoneNoise(stonePosition*220.)-.5)*(1.-smoothstep(.001,.006,footprint));
        float fine=(stoneNoise(stonePosition*980.)-.5)*(1.-smoothstep(.00035,.0015,footprint));
        float strata=stonePosition.y*148.+stonePosition.z*13.+1.6*stoneNoise(stonePosition*22.);
        float split=(1.-smoothstep(.08,.44,abs(sin(strata))))*(1.-smoothstep(.10,.60,fwidth(strata)));
        diffuseColor.rgb*=(1.+.25*coarse+.16*fine)*(1.-.24*split);`)
      .replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += heat*vec3(1.0,.30,.065);')
  }
  material.customProgramCacheKey=()=>'ember-rift-basalt-2'
  return material
}

export function createEmberRift(): THREE.Group {
  const rock=new Surface(), lava=new Surface()
  for(let branch=0;branch<3;branch++) {
    plateSector(rock,branch)
    moltenFloor(lava,branch)
  }

  // The tall diverging splinters and swept ridge sit behind the vent; the near
  // ledge lies across the visitor's line of travel and moves faster on a pass.
  fin(rock,-.122,-.080,.085,.047,.105,-.21,-.012,1)
  fin(rock,-.096,-.081,.056,.028,.164,-.32,-.032,2)
  fin(rock,-.065,-.087,.037,.026,.132,-.24,.009,3)
  fin(rock,-.034,-.093,.061,.034,.089,.30,.021,4)
  fin(rock,.014,-.099,.107,.037,.064,.18,.027,5)
  fin(rock,.068,-.107,.077,.028,.047,.16,.025,6)
  fin(rock,.131,.062,.128,.051,.064,-.43,.015,8)
  fin(rock,.100,.095,.082,.027,.040,-.41,.020,9)
  fin(rock,.171,.038,.079,.035,.048,-.34,.018,10)
  fin(rock,-.142,.049,.090,.031,.047,-.38,-.012,11)
  fin(rock,-.17,.076,.061,.026,.036,-.33,-.008,12)
  fin(rock,.113,-.096,.077,.039,.046,.25,.011,13)
  talus(rock)

  const group=new THREE.Group()
  group.name='Ember Rift'
  const crust=rock.mesh(basaltMaterial())
  crust.name='Fractured crust and split ridge'
  const floor=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false})
  const core=lava.mesh(floor)
  const vents=[.34,.24,.39].map((s,branch)=>{
    const point=fault(branch,s)
    return new THREE.Vector3(point.x,curved(point)+coreHeight(point,s),point.z)
  })
  const activity=riftActivity(floor,vents)
  group.userData.updateActivity=activity.update
  core.name='Recessed molten floor'
  group.add(crust,core,activity.spatter)
  return group
}
