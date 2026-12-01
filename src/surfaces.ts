import * as THREE from 'three'

type Kind = 'star' | 'ocean' | 'rock' | 'gas' | 'ice'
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

  const width = kind === 'star' ? 448 : 320
  const height = width / 2
  const pixels = new Uint8Array(width * height * 4)
  const relief = kind === 'rock' || kind === 'ocean' ? new Uint8Array(width * height) : undefined
  const seed = ((base >>> 8) & 63) + 0.37
  const craters = kind === 'rock' ? craterField(base) : []
  const dark = mixColor(base, kind === 'ocean' ? 0x083850 : 0x342532, 0.55)
  const light = mixColor(base, kind === 'ice' ? 0xb5f9ff : 0xffe8c8, 0.58)
  const shoal = mixColor(base, 0x5ad6c8, 0.42)
  const land = mixColor(base, 0x42775e, 0.78)
  const sand = mixColor(base, 0xc3c59a, 0.82)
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
        const coast = terrain + (noise(x * 16, y * 16 + seed, z * 16) - 0.5) * 0.06
        color = mixColor(dark, shoal, smooth(0.16, 0.56, coast))
        const inland = smooth(0.53, 0.58, coast)
        const continent = mixColor(sand, land, smooth(0.55, 0.68, coast))
        color = mixColor(color, continent, inland)
        const vapor = field(x * 5.5 + 4 * terrain, y * 10 - 1.8 * terrain, z * 5.5 + seed)
        const clouds = smooth(0.53, 0.77, vapor) * 0.84
        color = mixColor(color, 0xf0f9eb, Math.max(clouds, smooth(0.91, 0.99, Math.abs(y) + (terrain - 0.5) * 0.09)))
        elevation = 0.24 + 0.42 * inland * coast + 0.20 * clouds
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
        gl_FragColor = vec4(texture2D(surfaceMap, surfaceUv).rgb * limb, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

function corona() {
  const size = 128
  const data = new Uint8Array(size * size * 4)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) * 2 / size - 1, y = (j + 0.5) * 2 / size - 1
      const angle = Math.atan2(y, x), r = Math.hypot(x, y)
      const edge = Math.max(0, r - 0.50)
      const rays = 0.89 + 0.11 * Math.sin(angle * 19 + Math.sin(angle * 6))
      const a = rays * (0.44 * Math.exp(-edge * 28) + 0.34 * Math.exp(-edge * 8)) * (1 - smooth(0.90, 1, r))
      const index = (j * size + i) * 4
      data[index] = 255
      data[index + 1] = Math.round(lerp(176, 108, smooth(0, 0.4, edge)))
      data[index + 2] = 44
      data[index + 3] = Math.round(a * 255)
    }
  }
  const map = texture(data, size, size)
  map.wrapS = THREE.ClampToEdgeWrapping
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }))
  sprite.scale.set(4, 4, 1)
  return sprite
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

export function makeCelestialSurface(kind: Kind, color: string, ringed = false): THREE.Group {
  const group = new THREE.Group()
  const base = new THREE.Color(color).getHex(THREE.SRGBColorSpace)
  const image = paintSurface(kind, base)
  const map = texture(image.pixels, image.width, image.height)
  const material = kind === 'star' ? starMaterial(map) : new THREE.MeshStandardMaterial({
    map, roughness: kind === 'ocean' ? 0.77 : 0.94,
    bumpMap: image.relief ? texture(image.relief, image.width, image.height, true) : null,
    bumpScale: kind === 'rock' ? 0.005 : 0.0016,
    emissive: new THREE.Color(color), emissiveIntensity: 0.026,
  })
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material)
  group.add(sphere)
  group.rotation.z = ringed ? 0.46 : 0.16
  if (kind === 'star') group.add(corona())
  if (ringed) group.add(saturnRings())
  return group
}

export function disposeCelestialSurface(group: THREE.Group) {
  group.traverse(object => {
    if (object instanceof THREE.Mesh) object.geometry.dispose()
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Sprite)) return
    const material = object.material
    if (material instanceof THREE.ShaderMaterial) material.uniforms.surfaceMap.value.dispose()
    else {
      material.map?.dispose()
      material.bumpMap?.dispose()
    }
    material.dispose()
  })
  group.clear()
}
