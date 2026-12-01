import * as THREE from 'three'

// The field covers only Ember's rift, in local planet radii. Empty texels sit below the lunar surface.
const width=128, height=88, spanX=.70, spanZ=.46, low=-.11, spanY=.34

function reliefMap(landform:THREE.Group) {
  const heights=new Uint8Array(width*height)
  const a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3()
  landform.traverse(object=>{
    if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.MeshStandardMaterial)) return
    const geometry=object.geometry, vertices=geometry.getAttribute('position'), index=geometry.index
    const count=index?.count ?? vertices.count
    for (let i=0;i<count;i+=3) {
      a.fromBufferAttribute(vertices,index ? index.getX(i) : i)
      b.fromBufferAttribute(vertices,index ? index.getX(i+1) : i+1)
      c.fromBufferAttribute(vertices,index ? index.getX(i+2) : i+2)
      const bx=b.x-a.x, bz=b.z-a.z, cx=c.x-a.x, cz=c.z-a.z, det=bx*cz-bz*cx
      if (Math.abs(det)<1e-10) continue
      const x0=Math.max(0,Math.floor((Math.min(a.x,b.x,c.x)/spanX+.5)*width))
      const x1=Math.min(width-1,Math.ceil((Math.max(a.x,b.x,c.x)/spanX+.5)*width))
      const z0=Math.max(0,Math.floor((Math.min(a.z,b.z,c.z)/spanZ+.5)*height))
      const z1=Math.min(height-1,Math.ceil((Math.max(a.z,b.z,c.z)/spanZ+.5)*height))
      for (let z=z0;z<=z1;z++) for (let x=x0;x<=x1;x++) {
        const dx=((x+.5)/width-.5)*spanX-a.x, dz=((z+.5)/height-.5)*spanZ-a.z
        const u=(dx*cz-dz*cx)/det, v=(bx*dz-bz*dx)/det
        if (u<0 || v<0 || u+v>1) continue
        const elevation=a.y+u*(b.y-a.y)+v*(c.y-a.y)
        heights[z*width+x]=Math.max(heights[z*width+x],Math.round(255*THREE.MathUtils.clamp((elevation-low)/spanY,0,1)))
      }
    }
  })
  const map=new THREE.DataTexture(heights,width,height,THREE.RedFormat)
  map.minFilter=map.magFilter=THREE.LinearFilter; map.needsUpdate=true
  return {map,heights}
}

const shade = `
  uniform sampler2D riftHeight;
  uniform vec3 riftSun, riftOcean;
  uniform float oceanLight;
  varying vec3 riftPoint;
  float terrainShadow(vec3 p){
    if(abs(p.x)>.82 || abs(p.z)>.77 || p.y<-.30 || p.y>.21)return 1.;
    vec3 light=normalize(riftSun-p);
    float shadow=0., travel=.012, stride=.009;
    for(int i=0;i<16;i++){
      vec3 probe=p+travel*light;
      vec2 uv=probe.xz/vec2(.70,.46)+.5;
      if(all(greaterThan(uv,vec2(0.))) && all(lessThan(uv,vec2(1.)))){
        float surface=-.11+.34*texture2D(riftHeight,uv).r;
        shadow=max(shadow,smoothstep(.0027,.006+travel*.029,surface-probe.y));
      }
      travel+=stride;stride*=1.18;
    }
    return 1.-.84*shadow;
  }`

export function lightRift(terrain:THREE.Group, lunar:THREE.MeshStandardMaterial) {
  const {map:relief,heights}=reliefMap(terrain)
  const sun={value:new THREE.Vector3()}, ocean={value:new THREE.Vector3()}, strength={value:0}
  const inverse=new THREE.Matrix4(), basis=terrain.quaternion.clone().invert()
  const eye=new THREE.Vector3()
  const localFromMoon=new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(basis))
  function receive(material:THREE.MeshStandardMaterial, moon:boolean) {
    const previous=material.onBeforeCompile, originalKey=material.customProgramCacheKey()
    material.customProgramCacheKey=()=>originalKey+(moon ? '-rift-regolith-v1' : '-rift-stone-v1')
    material.onBeforeCompile=(shader,renderer)=>{
      previous.call(material,shader,renderer)
      Object.assign(shader.uniforms,{riftHeight:{value:relief},riftSun:sun,riftOcean:ocean,oceanLight:strength,
        moonToRift:{value:localFromMoon},rimOrigin:{value:terrain.position}})
      shader.vertexShader='varying vec3 riftPoint; uniform mat3 moonToRift; uniform vec3 rimOrigin;\n'+shader.vertexShader
      shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
        (moon ? 'riftPoint=moonToRift*(transformed-rimOrigin);' : 'riftPoint=transformed;')+'\n#include <project_vertex>')
      shader.fragmentShader=shade+'\n'+shader.fragmentShader
      if (moon) shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        if(riftPoint.y>-.39){
          vec2 bed=riftPoint.xz;float ash=1.-smoothstep(.52,1.85,length(bed/vec2(.36,.25))+.11*sin(bed.x*17.+bed.y*9.));
          float grit=.5+.5*sin(bed.y*267.+sin(bed.x*117.))*sin(bed.x*353.-bed.y*29.);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.39,.43,.54)*(.9+.17*grit),ash);
        }`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        float shadeAtRift=terrainShadow(riftPoint);
        reflectedLight.directDiffuse*=shadeAtRift;reflectedLight.directSpecular*=shadeAtRift;
        vec3 face=normalize(cross(dFdx(riftPoint),dFdy(riftPoint)));
        float oceanBounce=max(0.,dot(face,normalize(riftOcean-riftPoint)))*oceanLight;
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.055,.15,.29)*oceanBounce;`)
    }
  }
  receive(lunar,true)
  terrain.traverse(object=>{
    if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial) receive(object.material,false)
  })
  return {
    update(star:THREE.Vector3,pelagos?:THREE.Vector3) {
      terrain.updateWorldMatrix(true,false); inverse.copy(terrain.matrixWorld).invert()
      sun.value.copy(star).applyMatrix4(inverse)
      if (pelagos) ocean.value.copy(pelagos).applyMatrix4(inverse)
      // Apparent area falls with the square of the distance between the two worlds.
      strength.value=pelagos ? Math.min(1,180/Math.max(1,ocean.value.lengthSq())) : 0
    },
    clearTerrain(position:THREE.Vector3,target:THREE.Vector3,near:number) {
      eye.copy(position).applyMatrix4(inverse)
      if (eye.y<-.25 || eye.y>.28 || Math.abs(eye.x)>=spanX*.5 || Math.abs(eye.z)>=spanZ*.5) return
      const x=Math.min(width-2,Math.max(0,Math.floor((eye.x/spanX+.5)*width-.5)))
      const z=Math.min(height-2,Math.max(0,Math.floor((eye.z/spanZ+.5)*height-.5))), i=z*width+x
      const heightAtEye=low+spanY*Math.max(heights[i],heights[i+1],heights[i+width],heights[i+width+1])/255
      const scale=terrain.matrixWorld.getMaxScaleOnAxis()
      const minimum=heightAtEye+.007+near*1.5/scale
      if (eye.y>=minimum) return
      eye.y=minimum
      eye.applyMatrix4(terrain.matrixWorld).sub(position)
      position.add(eye); target.add(eye)
    },
    dispose() { relief.dispose() },
  }
}
