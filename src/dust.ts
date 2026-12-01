import * as THREE from 'three'
import nebulaUrl from './assets/nebula-density.bin?url'

// The camera can move past the star layers. Each dust cloud also has a world position and depth.
function dustMaterial() {
  const voxels = new Uint8Array(64*64*64)
  const volume = new THREE.Data3DTexture(voxels, 64, 64, 64)
  volume.format=THREE.RedFormat; volume.type=THREE.UnsignedByteType
  volume.minFilter=volume.magFilter=THREE.LinearFilter; volume.unpackAlignment=1; volume.needsUpdate=true
  new THREE.FileLoader().setResponseType('arraybuffer').load(nebulaUrl, data=>{
    voxels.set(new Uint8Array(data as ArrayBuffer)); volume.needsUpdate=true
  })
  const grain=new Uint8Array(32**3)
  let seed=411913
  for(let i=0;i<grain.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;grain[i]=seed>>>24}
  const detail=new THREE.Data3DTexture(grain,32,32,32)
  detail.format=THREE.RedFormat; detail.minFilter=detail.magFilter=THREE.LinearFilter
  detail.wrapR=detail.wrapS=detail.wrapT=THREE.RepeatWrapping; detail.needsUpdate=true
  const material = new THREE.ShaderMaterial({
    glslVersion:THREE.GLSL3, uniforms:{ densityMap:{value:volume}, grainMap:{value:detail} },
    side:THREE.BackSide, blending:THREE.NoBlending, depthTest:false, depthWrite:false,
    vertexShader:`out vec3 localPoint; out vec3 eye;
      void main(){localPoint=position; eye=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`precision highp sampler3D;
      uniform sampler3D densityMap,grainMap; in vec3 localPoint; in vec3 eye; out vec4 outColor;
      void main(){
        vec3 rd=normalize(localPoint-eye); vec3 inv=1./(rd+vec3(1e-7));
        vec3 aa=(-1.-eye)*inv, bb=(1.-eye)*inv;
        vec3 a=min(aa,bb), b=max(aa,bb);
        float entry=max(0.,max(a.x,max(a.y,a.z))), leave=min(b.x,min(b.y,b.z));
        if(leave<=entry) discard;
        float stepSize=(leave-entry)/36.; vec3 p=eye+rd*(entry+stepSize*.5);
        float transmission=1.; vec3 emission=vec3(0.);
        for(int i=0;i<36;i++){
          vec3 uv=.5+.5*p; float d=texture(densityMap,uv).r;
          if(d>.005){
            float fine=texture(grainMap,uv*4.7+vec3(.3,.14,.07)).r;
            d*=.53+.87*fine;
            float edge=clamp((d-texture(densityMap,uv+vec3(.032,.040,.026)).r)*2.2+.35,0.,1.);
            float warm=smoothstep(.17,.79,uv.x+.18*uv.y) * (.3+.7*edge);
            vec3 color=mix(vec3(.043,.23,.29),vec3(.52,.22,.13),warm);
            color*=.36+.87*edge; float opacity=1.-exp(-5.4*d*stepSize);
            emission+=transmission*opacity*color; transmission*=1.-opacity;
          }
          p+=rd*stepSize;
        }
        float alpha=1.-transmission; if(alpha<.003)discard;
        outColor=vec4(emission/max(alpha,.001),alpha);
        outColor.rgb=mix(12.92*outColor.rgb,1.055*pow(max(outColor.rgb,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),outColor.rgb));
        outColor.rgb*=alpha;
      }`,
  })
  return material
}

interface DustVolume {
  scene: THREE.Scene
  surface: THREE.Mesh
  target: THREE.WebGLRenderTarget
}

/** Integrate each world-space cloud at its own resolution, then depth-test its color at scene resolution. */
export class DustField {
  readonly group = new THREE.Group()
  private readonly volumes: DustVolume[] = []
  private readonly material = dustMaterial()
  private readonly inverseViewport = new THREE.Vector2()
  private readonly cameraMatrix = new THREE.Matrix4()
  private readonly projection = new THREE.Matrix4()
  private readonly frustum = new THREE.Frustum()
  private readonly viewProjection = new THREE.Matrix4()
  private readonly clearColor = new THREE.Color()
  private textureVersion = -1
  private dirty = true

  constructor() {
    const geometry = new THREE.BoxGeometry(2, 2, 2)
    this.add(geometry, [15,-26,-205], [180,58,52], [.16,-.10,-.39], -5)
    this.add(geometry, [295,100,210], [190,64,59], [.64,.79,1.06], -6)
  }

  private add(geometry: THREE.BoxGeometry, center: [number,number,number],
    scale: [number,number,number], rotation: [number,number,number], order: number) {
    const target = new THREE.WebGLRenderTarget(1, 1, {
      depthBuffer:false, stencilBuffer:false, minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter,
    })
    const composite = new THREE.ShaderMaterial({
      uniforms:{cloud:{value:target.texture},inverseViewport:{value:this.inverseViewport}},
      side:THREE.BackSide, transparent:true, premultipliedAlpha:true, depthWrite:false,
      vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`uniform sampler2D cloud; uniform vec2 inverseViewport;
        void main(){gl_FragColor=texture2D(cloud,gl_FragCoord.xy*inverseViewport);}`,
    })
    const surface = new THREE.Mesh(geometry, composite)
    surface.position.set(...center)
    surface.scale.set(...scale)
    surface.rotation.set(...rotation)
    surface.renderOrder = order
    surface.updateMatrixWorld()
    this.group.add(surface)

    const scene = new THREE.Scene()
    const volume = new THREE.Mesh(geometry, this.material)
    volume.matrixAutoUpdate = false
    volume.matrix.copy(surface.matrix)
    scene.add(volume)
    this.volumes.push({scene,surface,target})
  }

  resize(width: number, height: number) {
    this.inverseViewport.set(1 / width, 1 / height)
    const scale = Math.min(.4, 600 / Math.max(width,height))
    for (const {target} of this.volumes) {
      target.setSize(Math.max(1, Math.round(width*scale)), Math.max(1, Math.round(height*scale)))
    }
    this.dirty = true
  }

  invalidate() { this.dirty = true }

  render(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    const version = this.material.uniforms.densityMap.value.version
    if (!this.dirty && version === this.textureVersion && this.cameraMatrix.equals(camera.matrixWorld)
      && this.projection.equals(camera.projectionMatrix)) return
    this.cameraMatrix.copy(camera.matrixWorld)
    this.projection.copy(camera.projectionMatrix)
    this.textureVersion = version
    this.dirty = false
    this.viewProjection.multiplyMatrices(this.projection, camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.viewProjection)
    const priorTarget = renderer.getRenderTarget()
    const alpha = renderer.getClearAlpha()
    renderer.getClearColor(this.clearColor)
    renderer.setClearColor(0,0)
    for (const volume of this.volumes) {
      if (!this.frustum.intersectsObject(volume.surface)) continue
      renderer.setRenderTarget(volume.target)
      renderer.render(volume.scene, camera)
    }
    renderer.setRenderTarget(priorTarget)
    renderer.setClearColor(this.clearColor,alpha)
  }
}
