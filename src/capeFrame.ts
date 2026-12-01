import * as THREE from 'three'

export const CAPE_NORMAL = new THREE.Vector3(.637735,.738325,.219477).normalize()
export const CAPE_NAME = 'Lantern Cape'
export const CAPE_SEAWARD = new THREE.Vector3(-.359342,.033152,.932617).projectOnPlane(CAPE_NORMAL).normalize()
export const CAPE_ALONG = new THREE.Vector3().crossVectors(CAPE_NORMAL, CAPE_SEAWARD)

export function placeCape(landmark: THREE.Group) {
  landmark.name = CAPE_NAME
  landmark.position.copy(CAPE_NORMAL)
  landmark.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(CAPE_ALONG, CAPE_NORMAL, CAPE_SEAWARD))
  return landmark
}
