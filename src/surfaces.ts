import * as THREE from 'three'
import earthDayUrl from './assets/earth-day.webp'
import cloudUrl from './assets/pelagos-clouds.webp'
import moonColorUrl from './assets/lunar-albedo.webp'
import moonHeightUrl from './assets/lunar-height.webp'
import type { Body, Kind } from './model'
import { CAPE_ALONG, CAPE_NORMAL, CAPE_SEAWARD, placeLandmark } from './landmarkFrames'
import { createLanternCape } from './landmark'
import { createEmberRift } from './emberRift'
import { lightRift } from './riftLighting'

type SurfaceImage = {
  width: number
  height: number
  pixels: Uint8Array<ArrayBuffer>
  relief?: Uint8Array<ArrayBuffer>
}

const clamp = (v: number) => Math.max(0, Math.min(1, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
function smooth(lo: number, hi: number, v: number) {
  const t = clamp((v - lo) / (hi - lo))
  return t * t * (3 - 2 * t)
}

function random(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

// Sample noise on a sphere so both the color and relief join at the meridian.
const permutation = new Uint8Array(512)
{
  const next = random(0xab37ca)
  for (let i = 0; i < 256; i++) permutation[i] = i
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    const old = permutation[i]
    permutation[i] = permutation[j]
    permutation[j] = old
  }
  permutation.set(permutation.subarray(0, 256), 256)
}

function noise(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z)
  const a = x - ix, b = y - iy, c = z - iz
  const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c)
  const px = ix & 255, py = iy & 255, pz = iz & 255
  const p = permutation
  const k = p[pz] + py, l = p[pz + 1] + py
  const s = p[k] + px, t = p[k + 1] + px, m = p[l] + px, n = p[l + 1] + px
  return lerp(
    lerp(lerp(p[s], p[s + 1], u), lerp(p[t], p[t + 1], u), v),
    lerp(lerp(p[m], p[m + 1], u), lerp(p[n], p[n + 1], u), v), w,
  ) / 255
}

function field(x: number, y: number, z: number) {
  return 0.57 * noise(x, y, z)
    + 0.28 * noise(x * 2.03 + 19, y * 2.03, z * 2.03 - 7)
    + 0.15 * noise(x * 4.13 - 6, y * 4.13 + 8, z * 4.13)
}

function mixColor(a: number, b: number, t: number) {
  const r = Math.round(lerp(a >>> 16, b >>> 16, t))
  const g = Math.round(lerp((a >>> 8) & 255, (b >>> 8) & 255, t))
  const blue = Math.round(lerp(a & 255, b & 255, t))
  return (r << 16) | (g << 8) | blue
}

function craterField(seed: number) {
  const next = random(seed + 15)
  return Array.from({ length: 34 }, () => {
    const y = next() * 2 - 1
    const angle = next() * Math.PI * 2
    const radius = Math.sqrt(1 - y * y)
    const size = 0.035 + next() ** 2 * 0.16
    return { x: Math.cos(angle) * radius, y, z: Math.sin(angle) * radius, size2: size * size }
  })
}

const cachedImages = new Map<string, SurfaceImage>()

function paintSurface(kind: Kind, base: number): SurfaceImage {
  const key = kind + base
  const cached = cachedImages.get(key)
  if (cached) return cached

  const width = kind === 'ocean' ? 1024 : kind === 'star' ? 640 : 384
  const height = width / 2
  const pixels = new Uint8Array(width * height * 4)
  const relief = kind === 'rock' || kind === 'ocean' ? new Uint8Array(width * height) : undefined
  const seed = ((base >>> 8) & 63) + 0.37
  const craters = kind === 'rock' ? craterField(base) : []
  const dark = mixColor(base, kind === 'ocean' ? 0x083850 : 0x342532, 0.55)
  const light = mixColor(base, kind === 'ice' ? 0xb5f9ff : 0xffe8c8, 0.58)
  const deepOcean = mixColor(base, 0x073752, 0.88)
  const shoal = mixColor(base, 0x46a9ac, 0.62)
  const sand = mixColor(base, 0xcab785, 0.9)
  const lonX = new Float64Array(width), lonZ = new Float64Array(width)
  for (let i = 0; i < width; i++) {
    const angle = (i + 0.5) / width * Math.PI * 2
    lonX[i] = Math.cos(angle)
    lonZ[i] = Math.sin(angle)
  }

  for (let j = 0; j < height; j++) {
    const lat = ((j + 0.5) / height - 0.5) * Math.PI
    const y = Math.sin(lat), radial = Math.cos(lat)
    for (let i = 0; i < width; i++) {
      const x = lonX[i] * radial, z = lonZ[i] * radial
      const terrain = field(x * 2.8 + seed, y * 2.8 + 4, z * 2.8 - 8)
      let color: number
      let elevation = 0.5

      if (kind === 'star') {
        const meander = noise(x * 6.7, y * 6.7 + seed, z * 6.7)
        const flames = field(x * 12 + 2.8 * meander, y * 12 - 1.9 * terrain, z * 12 + 1.3 * meander)
        const grain = noise(x * 48 + meander * 3, y * 48 + 0.9 * flames, z * 48 - meander)
        const cells = 1 - smooth(0.025, 0.28, Math.abs(grain - 0.51))
        const brightness = clamp(0.30 + 0.84 * (flames - 0.33) + 0.31 * cells + 0.22 * (terrain - 0.5))
        color = brightness < 0.55
          ? mixColor(0xe46421, 0xffb343, brightness / 0.55)
          : mixColor(0xffb343, 0xffffb0, (brightness - 0.55) / 0.45)
      } else if (kind === 'ocean') {
        const fold=field(x*4.1+seed+17,y*4.1-5,z*4.1+9)
        const ridge=field(x*21+fold*4,y*21+seed,z*21-terrain*4)
        const grain=field(x*97+ridge*3,y*97+7,z*97+seed)
        const coast=terrain+.22*(fold-.5)+.14*(ridge-.5)+.036*(grain-.5)
        color=mixColor(0x082948,deepOcean,.42+.50*ridge)
        color=mixColor(color,shoal,.65*smooth(.48,.552,coast))
        const inland=smooth(.542,.548,coast)
        const highlands=smooth(.55,.75,coast+.20*(ridge-.5))
        const rock=mixColor(0x797259,0xd1bf91,.30+.65*grain)
        const forest=mixColor(0x293f3b,0x6d7450,.16+.77*fold)
        const continent=mixColor(mixColor(sand,forest,smooth(.544,.565,coast)),rock,highlands*(.38+.62*ridge))
        color=mixColor(color,continent,inland)
        color = mixColor(color,0xc9e6eb,smooth(.93,.995,Math.abs(y)+(terrain-.5)*.12))
        elevation = .12 + .72 * inland + .12 * highlands
      } else if (kind === 'rock') {
        const dust = field(x * 13 + terrain * 2.5, y * 13 + seed, z * 13)
        elevation = clamp(0.54 + (terrain - 0.5) * 1.9 + (dust - 0.5) * 0.57)
        for (const crater of craters) {
          const distance2 = 2 * (1 - x * crater.x - y * crater.y - z * crater.z)
          if (distance2 > 1.5 * crater.size2) continue
          const d = Math.sqrt(Math.max(0, distance2) / crater.size2)
          elevation += 0.22 * (1 - smooth(0.015, 0.23, Math.abs(d - 0.90))) - 0.18 * (1 - smooth(0.58, 0.86, d))
        }
        color = mixColor(dark, light, clamp(elevation))
      } else {
        const vortices = field(x * 6 + terrain * 3, y * 11 + seed, z * 6)
        const flow = 1.9 * (terrain - 0.5) + 0.9 * (vortices - 0.5)
        const wide = Math.sin(y * 20 + flow * 2)
        const fine = Math.sin(y * 54 + flow + 1.1 * Math.sin(y * 9))
        const jets = 0.5 + 0.22 * wide + 0.14 * fine + (vortices - 0.5) * 0.52
        color = mixColor(dark, light, kind === 'ice' ? 0.5 + (jets - 0.5) * 0.58 : clamp(jets))
      }

      const k = j * width + i
      pixels[k * 4] = color >>> 16
      pixels[k * 4 + 1] = (color >>> 8) & 255
      pixels[k * 4 + 2] = color & 255
      pixels[k * 4 + 3] = 255
      if (relief) relief[k] = Math.round(clamp(elevation) * 255)
    }
  }
  const result = { width, height, pixels, relief }
  // Cache CPU pixels across preset changes. Each group owns its GPU resources.
  if (cachedImages.size >= 16) cachedImages.delete(cachedImages.keys().next().value!)
  cachedImages.set(key, result)
  return result
}

function texture(data: Uint8Array<ArrayBuffer>, w: number, h: number, grayscale = false) {
  const image = new THREE.DataTexture(data, w, h, grayscale ? THREE.RedFormat : THREE.RGBAFormat)
  image.colorSpace = grayscale ? THREE.NoColorSpace : THREE.SRGBColorSpace
  image.wrapS = THREE.RepeatWrapping
  image.magFilter = THREE.LinearFilter
  image.minFilter = THREE.LinearMipmapLinearFilter
  image.generateMipmaps = true
  image.needsUpdate = true
  return image
}

function starMaterial(map: THREE.Texture) {
  return new THREE.ShaderMaterial({
    uniforms: { surfaceMap: { value: map } },
    vertexShader: `
      varying vec2 surfaceUv;
      varying vec3 viewDirection;
      varying vec3 viewNormal;
      void main() {
        vec4 pos = modelViewMatrix * vec4(position, 1.0);
        surfaceUv = uv;
        viewNormal = normalMatrix * normal;
        viewDirection = -pos.xyz;
        gl_Position = projectionMatrix * pos;
      }`,
    fragmentShader: `
      uniform sampler2D surfaceMap;
      varying vec2 surfaceUv;
      varying vec3 viewDirection;
      varying vec3 viewNormal;
      void main() {
        float incidence = max(0.0, dot(normalize(viewDirection), normalize(viewNormal)));
        vec3 limb = mix(vec3(0.95, 0.56, 0.31), vec3(1.04, 1.03, 1.0), sqrt(incidence));
        vec3 granules = texture2D(surfaceMap,surfaceUv).rgb;
        vec3 hot = mix(granules, vec3(1.,.89,.66), .60 + .22*incidence);
        gl_FragColor = vec4(hot * limb * 1.12, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

function corona() {
  const size = 256
  const data = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) * 2 / size - 1, y = (j + 0.5) * 2 / size - 1
      const angle = Math.atan2(y, x), r = Math.hypot(x, y)
      const edge = Math.max(0, r * 5 - 1)
      const streamers = (0.5 + 0.5 * Math.sin(angle * 12 + 2.2 * Math.sin(angle * 3))) ** 3
      const a = (0.65 * Math.exp(-edge * 10) + (0.23 + streamers * 0.14) * Math.exp(-edge * 2.3)
        + 0.085 * Math.exp(-edge * 0.86)) * (1 - smooth(0.77, 1, r))
      const index = (j * size + i) * 4
      data[index] = 255
      data[index + 1] = Math.round(lerp(200, 124, smooth(0, 2.4, edge)))
      data[index + 2] = Math.round(lerp(97, 52, smooth(0, 2.4, edge)))
      data[index + 3] = Math.round(a * 255)
    }
  }
  const map = texture(data, size, size)
  map.wrapS = THREE.ClampToEdgeWrapping
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }))
  sprite.scale.set(10, 10, 1)
  return sprite
}

function loadSurfaceTexture(url: string, color = false) {
  const map=new THREE.TextureLoader().load(url)
  map.colorSpace=color ? THREE.SRGBColorSpace : THREE.NoColorSpace
  map.wrapS=THREE.RepeatWrapping; map.anisotropy=4
  return map
}

const litVertex = `uniform vec3 sunPosition;
  varying vec2 surfaceUv; varying vec3 worldPoint; varying vec3 worldNormal; varying vec3 localPoint; varying vec3 localLight;
  void main(){
    vec4 world=modelMatrix*vec4(position,1.); worldPoint=world.xyz; worldNormal=normalize(mat3(modelMatrix)*normal);
    surfaceUv=uv; localPoint=normalize(position); localLight=(inverse(modelMatrix)*vec4(sunPosition,1.)).xyz-position;
    gl_Position=projectionMatrix*viewMatrix*world;
  }`
const litVaryings = `uniform vec3 sunPosition; varying vec2 surfaceUv; varying vec3 worldPoint;
  varying vec3 worldNormal; varying vec3 localPoint; varying vec3 localLight;`

function oceanSurface(image: SurfaceImage, sunlight: THREE.Vector3, phase: {value:number}, hasCape: boolean) {
  const weather=loadSurfaceTexture(cloudUrl)
  const coast = {
    coastNormal:{value:hasCape ? CAPE_NORMAL : new THREE.Vector3(5,5,5)},
    coastAlong:{value:CAPE_ALONG}, coastSeaward:{value:CAPE_SEAWARD},
  }
  const uniforms={...coast,sunPosition:{value:sunlight},surfaceMap:{value:texture(image.pixels,image.width,image.height)},
    landMap:{value:texture(image.relief!,image.width,image.height,true)},cloudMap:{value:weather},cloudPhase:phase}
  const ground=new THREE.ShaderMaterial({uniforms,vertexShader:litVertex,fragmentShader:litVaryings+`
    uniform sampler2D surfaceMap,landMap,cloudMap; uniform float cloudPhase;
    uniform vec3 coastNormal,coastAlong,coastSeaward;
    void main(){
      vec3 n=normalize(worldNormal), l=normalize(sunPosition-worldPoint), v=normalize(cameraPosition-worldPoint);
      float nl=dot(n,l), nv=max(dot(n,v),0.), limb=pow(1.-nv,3.1), light=max(0.,nl);
      vec3 p=normalize(localPoint), sun=normalize(localLight); float pl=dot(p,sun);
      float rayHeight=-pl+sqrt(max(0.,pl*pl+.030225));
      vec3 hit=normalize(p+rayHeight*sun);
      vec2 shadowUv=vec2(atan(hit.z,-hit.x)/6.2831853+cloudPhase,.5+asin(clamp(hit.y,-1.,1.))/3.14159265);
      float shadow=smoothstep(.12,.79,texture2D(cloudMap,shadowUv).r)*smoothstep(.015,.20,nl);
      vec3 land=texture2D(surfaceMap,surfaceUv).rgb;
      float water=1.-smoothstep(.24,.7,texture2D(landMap,surfaceUv).r);
      float cape=1.-smoothstep(.32,.50,distance(p,coastNormal));
      vec3 waveNormal=n; float sparkle=1.;
      if(cape>0.){
        vec2 shore=vec2(dot(p,coastAlong),dot(p,coastSeaward));
        float shelf=length((shore-vec2(.012,.022))/vec2(.231,.112));
        float shallows=1.-smoothstep(.55,1.9,shelf);
        float tide=shore.y+.16*shore.x+.011*sin(shore.x*39.)+.004*sin(shore.x*113.+shore.y*42.);
        float ripples=.5+.5*sin(320.*tide+cloudPhase*85.);
        float crossSea=sin(224.*shore.x+149.*shore.y+cloudPhase*46.)*.6+sin(451.*tide-cloudPhase*62.)*.4;
        vec3 tangent=normalize(cross(n,vec3(0.,1.,0.)));
        waveNormal=normalize(n+cape*(tangent*(ripples-.5)*.048+cross(n,tangent)*crossSea*.027));
        sparkle=mix(1.,.34+.72*ripples+.23*crossSea,cape);
        vec3 bay=mix(vec3(.009,.053,.093),vec3(.025,.196,.185),shallows);
        float reeds=smoothstep(.18,.77,.5+.28*sin(shore.x*69.+shore.y*16.)+.22*sin(shore.x*113.-shore.y*36.));
        float surf=smoothstep(.90,1.,ripples)*reeds*smoothstep(.017,.069,tide)*(1.-smoothstep(.076,.16,tide));
        float contact=min(length((shore-vec2(-.12,.036))/vec2(.068,.037)),length((shore-vec2(.12,.040))/vec2(.087,.048)));
        bay*=mix(.48,1.,smoothstep(.38,1.7,contact));
        bay+=vec3(.13,.23,.21)*surf+vec3(.002,.008,.008)*ripples*shallows;
        land=mix(land,bay,cape); water=mix(water,1.,cape); shadow*=1.-cape;
      }
      vec3 rgb=land*(vec3(.012,.025,.048)+vec3(1.55,1.43,1.31)*pow(light,.73)*(1.-.49*shadow));
      rgb+=cape*water*vec3(.007,.043,.065)*(.47+.53*limb)*smoothstep(-.27,.14,nl);
      float glint=pow(max(0.,dot(waveNormal,normalize(l+v))),52.)*sparkle*water*smoothstep(-.02,.12,nl)*(1.-shadow);
      rgb+=vec3(1.,.76,.47)*glint*.66;
      rgb+=vec3(.045,.34,.62)*limb*(.10+1.18*smoothstep(-.26,.47,nl));
      rgb+=vec3(.66,.19,.042)*limb*exp(-abs(nl-.015)*5.5)*.47;
      gl_FragColor=vec4(rgb,1.);
      #include <colorspace_fragment>
    }`})
  const cloudMaterial=new THREE.ShaderMaterial({uniforms:{...coast,sunPosition:{value:sunlight},cloudMap:{value:weather},cloudPhase:phase},
    vertexShader:litVertex,transparent:true,depthWrite:false,fragmentShader:litVaryings+`
      uniform sampler2D cloudMap; uniform float cloudPhase; uniform vec3 coastNormal;
      void main(){vec3 n=normalize(worldNormal),l=normalize(sunPosition-worldPoint),v=normalize(cameraPosition-worldPoint);
        float nl=dot(n,l); vec2 uv=surfaceUv+vec2(cloudPhase,0.); float density=texture2D(cloudMap,uv).r;
        float alpha=smoothstep(.065,.90,density)*.94*smoothstep(.21,.41,distance(normalize(localPoint),coastNormal)); if(alpha<.012)discard;
        float sun=smoothstep(-.09,.56,nl), relief=clamp(.7+(density-texture2D(cloudMap,uv+vec2(.0015,.0009)).r)*2.4,.44,1.18);
        vec3 dusk=mix(vec3(.008,.016,.028),vec3(.72,.29,.12),smoothstep(-.21,.08,nl));
        vec3 rgb=mix(dusk,vec3(1.02,1.05,1.1),sun)*relief;
        rgb+=vec3(.085,.20,.33)*pow(1.-max(dot(n,v),0.),3.)*sun;
        gl_FragColor=vec4(rgb,alpha);
        #include <colorspace_fragment>
      }`})
  const group=new THREE.Group(), sphere=new THREE.SphereGeometry(1,112,72)
  group.add(new THREE.Mesh(sphere,ground)); const clouds=new THREE.Mesh(sphere,cloudMaterial); clouds.scale.setScalar(1.015); clouds.renderOrder=1
  group.add(clouds); return group
}

function atmosphere(kind: Kind, illuminator: THREE.Vector3) {
  const color=kind==='gas' ? 0xf2b589 : kind==='ice' ? 0x92dcff : 0x56baff
  const mat=new THREE.ShaderMaterial({uniforms:{sunPosition:{value:illuminator},tint:{value:new THREE.Color(color)}},
    transparent:true,depthWrite:false,side:THREE.BackSide,blending:THREE.AdditiveBlending,
    vertexShader:litVertex,fragmentShader:litVaryings+`uniform vec3 tint;
      void main(){vec3 n=normalize(worldNormal),l=normalize(sunPosition-worldPoint),v=normalize(cameraPosition-worldPoint);
        float behind=abs(dot(n,v)),nl=dot(n,l), sunset=exp(-abs(nl-.05)*7.);
        float air=smoothstep(0.,.32,behind); float lit=smoothstep(-.36,.50,nl);
        vec3 rgb=mix(tint,vec3(.93,.39,.12),sunset*.60);
        gl_FragColor=vec4(rgb,air*air*(.044+.97*lit));
        #include <colorspace_fragment>
      }`})
  const shell=new THREE.Mesh(new THREE.SphereGeometry(1,112,72),mat);shell.scale.setScalar(kind==='ocean'?1.055:1.026);shell.renderOrder=2;return shell
}

function saturnRings() {
  const inner = 1.24, outer = 2.08
  const data = new Uint8Array(256 * 4)
  for (let i = 0; i < 256; i++) {
    const r = i / 255
    const dust = 0.52 + 0.22 * Math.sin(r * 96) + 0.14 * Math.sin(r * 357)
    const gap = smooth(0.012, 0.035, Math.abs(r - 0.63))
    const color = mixColor(0xa78e78, 0xf6e6c6, dust)
    data[i * 4] = color >>> 16
    data[i * 4 + 1] = (color >>> 8) & 255
    data[i * 4 + 2] = color & 255
    data[i * 4 + 3] = Math.round(255 * dust * gap * smooth(0, 0.08, r) * (1 - smooth(0.90, 1, r)))
  }
  const geometry = new THREE.RingGeometry(inner, outer, 112)
  const xyz = geometry.attributes.position, uv = geometry.attributes.uv
  for (let i = 0; i < xyz.count; i++) {
    uv.setXY(i, (Math.hypot(xyz.getX(i), xyz.getY(i)) - inner) / (outer - inner), 0.5)
  }
  const ring = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    map: texture(data, 256, 1), side: THREE.DoubleSide, transparent: true, depthWrite: false,
  }))
  ring.rotation.x = -Math.PI / 2
  ring.rotation.z = 0.15
  return ring
}

export function makeCelestialSurface(body: Body, illuminator: THREE.Vector3): THREE.Group {
  const {kind, color, ringed} = body
  const group = new THREE.Group()
  const base = new THREE.Color(color).getHex(THREE.SRGBColorSpace)
  if (kind==='ocean' && body.id!=='earth') {
    const phase={value:0}; group.userData.cloudPhase=phase
    group.add(oceanSurface(paintSurface(kind,base),illuminator,phase,body.id==='pelagos'))
    if (body.id === 'pelagos') group.add(placeLandmark('cape',createLanternCape()))
  } else {
    const moon=body.id==='ember', earth=body.id==='earth' && kind==='ocean'
    const image=earth || moon ? undefined : paintSurface(kind,base)
    const map=image ? texture(image.pixels,image.width,image.height) : loadSurfaceTexture(earth?earthDayUrl:moonColorUrl,true)
    const relief=moon ? loadSurfaceTexture(moonHeightUrl) : image?.relief ? texture(image.relief,image.width,image.height,true) : null
    const material=kind==='star' ? starMaterial(map) : new THREE.MeshStandardMaterial({map,color:moon?0xffddc7:0xffffff,
      roughness:earth?.66:.92,bumpMap:relief,bumpScale:moon?.009:.004,
      displacementMap:moon?relief:null,displacementScale:moon?.01266:0,displacementBias:moon?-.00633:0,
      emissive:new THREE.Color(color),emissiveIntensity:.003})
    group.add(new THREE.Mesh(new THREE.SphereGeometry(1,moon?144:96,moon?96:64),material))
    if (moon && material instanceof THREE.MeshStandardMaterial) {
      const rift=placeLandmark('rift',createEmberRift())
      group.add(rift)
      group.userData.riftLight=lightRift(rift,material)
      group.userData.updateRift=rift.userData.updateActivity
    }
  }
  group.rotation.z = ringed ? 0.46 : body.id === 'earth' ? THREE.MathUtils.degToRad(23.44) : 0.16
  if (kind === 'star') group.add(corona())
  if (kind === 'ocean' || kind === 'gas' || kind === 'ice') group.add(atmosphere(kind, illuminator))
  if (ringed) group.add(saturnRings())
  return group
}

export function disposeCelestialSurface(group: THREE.Group) {
  group.userData.riftLight?.dispose()
  const maps=new Set<THREE.Texture>(), geometry=new Set<THREE.BufferGeometry>()
  group.traverse(object=>{
    if (object instanceof THREE.Mesh) geometry.add(object.geometry)
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Sprite)) return
    const material=object.material
    const values=material instanceof THREE.ShaderMaterial ? Object.values(material.uniforms).map(u=>u.value) : Object.values(material)
    for(const value of values) if(value instanceof THREE.Texture)maps.add(value)
    material.dispose()
  })
  for(const mesh of geometry)mesh.dispose()
  for(const map of maps)map.dispose()
  group.clear()
}
