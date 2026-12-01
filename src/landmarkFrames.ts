import * as THREE from 'three'

export const LANDMARKS = {
  cape: {body:'pelagos',name:'Lantern Cape',action:'Fly past Lantern Cape',hash:'#lantern-cape'},
  rift: {body:'ember',name:'Cinder Rift',action:'Approach Cinder Rift',hash:'#cinder-rift'},
} as const
export type Landmark = keyof typeof LANDMARKS

export function landmarkOf(bodyId:string): Landmark | undefined {
  if (bodyId==='pelagos') return 'cape'
  if (bodyId==='ember') return 'rift'
}

export function linkedLandmark(): Landmark | undefined {
  if (location.hash===LANDMARKS.cape.hash) return 'cape'
  if (location.hash===LANDMARKS.rift.hash) return 'rift'
}

export const CAPE_NORMAL = new THREE.Vector3(.637735,.738325,.219477).normalize()
export const CAPE_SEAWARD = new THREE.Vector3(-.359342,.033152,.932617).projectOnPlane(CAPE_NORMAL).normalize()
export const CAPE_ALONG = new THREE.Vector3().crossVectors(CAPE_NORMAL,CAPE_SEAWARD)
const riftNormal = new THREE.Vector3(.770923,.436621,.463723).normalize()
// The long axis faces the rising ocean planet during the opening encounter.
const riftFront = new THREE.Vector3(.627468,-.395615,-.670651).projectOnPlane(riftNormal).normalize()
const riftAlong = new THREE.Vector3().crossVectors(riftNormal,riftFront)

export function placeLandmark(id:Landmark, group:THREE.Group) {
  const [along,up,front] = id==='cape' ? [CAPE_ALONG,CAPE_NORMAL,CAPE_SEAWARD] : [riftAlong,riftNormal,riftFront]
  group.name=LANDMARKS[id].name
  group.position.copy(up)
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(along,up,front))
  return group
}
