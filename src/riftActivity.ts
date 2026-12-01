import * as THREE from 'three'

/** Pieces of cooling spatter share one ordinary mesh. Each arc is a function of the simulation day. */
export function riftActivity(floor:THREE.MeshBasicMaterial, vents:THREE.Vector3[]) {
  const day={value:0}
  floor.onBeforeCompile=shader=>{
    shader.uniforms.riftDay=day
    shader.vertexShader='varying vec2 flowPoint;\n'+shader.vertexShader
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nflowPoint=position.xz;')
    shader.fragmentShader='uniform float riftDay; varying vec2 flowPoint;\n'+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=flowPoint*vec2(180.,215.);
      float angle=riftDay*(6.2831853/256.);
      p+=vec2(.9*sin(4.*angle+.28*p.y),.8*cos(3.*angle+.37*p.x));
      float plate=sin(p.x+.8*sin(.8*p.y))+cos(p.y-.38*p.x);
      float crust=smoothstep(.70,1.24,plate)*(1.-smoothstep(.28,1.1,fwidth(plate)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.063,.027,.024),.72*crust);
      diffuseColor.rgb+=vec3(.14,.043,.007)*(1.-smoothstep(.04,.32,abs(plate-.63))); `)
  }
  floor.customProgramCacheKey=()=>'cinder-flow-1'

  const form=new THREE.IcosahedronGeometry(1,0), source=form.getAttribute('position')
  const positions:number[]=[], origins:number[]=[], arcs:number[]=[], times:number[]=[]
  const turns=new THREE.Quaternion(), point=new THREE.Vector3()
  let seed=19583
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296}
  for (let i=0;i<30;i++) {
    const vent=vents[i%vents.length]
    const radius=.00085+.0021*random()**1.6
    const width=.58+.30*random(), length=.85+.65*random()
    turns.setFromEuler(new THREE.Euler(random()*5,random()*5,random()*5))
    const x=vent.x+(random()-.5)*.009, z=vent.z+(random()-.5)*.012
    const azimuth=2*Math.PI*random(), run=.019+.044*random(), apex=.030+.082*random()**1.4
    const cycles=6+Math.floor(5*random()), offset=random(), airborne=.31+.26*random()
    for (let j=0;j<source.count;j++) {
      point.fromBufferAttribute(source,j)
      point.x*=width; point.y*=length; point.applyQuaternion(turns).multiplyScalar(radius)
      positions.push(point.x,point.y,point.z)
      origins.push(x,vent.y-.001,z)
      arcs.push(run*Math.cos(azimuth),apex,run*Math.sin(azimuth))
      times.push(cycles,offset,airborne)
    }
  }
  form.dispose()
  const geometry=new THREE.BufferGeometry()
  for (const [key,values] of Object.entries({position:positions,vent:origins,arc:arcs,timing:times}))
    geometry.setAttribute(key,new THREE.Float32BufferAttribute(values,3))
  geometry.computeVertexNormals()
  geometry.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.065,0),.23)
  const material=new THREE.ShaderMaterial({uniforms:{riftDay:day},toneMapped:false,
    vertexShader:`
      uniform float riftDay;
      attribute vec3 vent,arc,timing;
      varying float heat,facet;
      void main() {
        float phase=fract(riftDay*timing.x/256.+timing.y);
        float t=clamp(phase/timing.z,0.,1.);
        float spin=t*(4.+timing.x); float c=cos(spin),s=sin(spin);
        mat2 turn=mat2(c,s,-s,c);
        vec3 chip=position, n=normal; chip.xy=turn*chip.xy; n.xy=turn*n.xy;
        vec3 center=vent+vec3(arc.x*t,4.*arc.y*t*(1.-t),arc.z*t);
        chip*=smoothstep(0.,.065,t)*(1.-smoothstep(.90,1.,t));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(center+chip,1.);
        heat=1.-smoothstep(.05,1.,t);
        facet=.48+.52*dot(n,normalize(vec3(-.45,.65,.64)));
      }`,
    fragmentShader:`
      varying float heat,facet;
      void main() {
        vec3 stone=vec3(.056,.034,.030)*(.42+.58*facet);
        vec3 molten=vec3(1.18,.34,.026)*(.70+.30*facet);
        gl_FragColor=vec4(mix(stone,molten,heat*(.58+.42*facet)),1.);
        #include <colorspace_fragment>
      }`,
  })
  const spatter=new THREE.Mesh(geometry,material)
  spatter.name='Cooling lava spatter'
  // The GPU animates these small fragments above the solid pickable terrain.
  spatter.raycast=()=>{}
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
  return {spatter,update(simulationDay:number,nearby:boolean) {
    day.value=reduceMotion.matches ? 0 : simulationDay%256
    spatter.visible=nearby && !reduceMotion.matches
  }}
}
