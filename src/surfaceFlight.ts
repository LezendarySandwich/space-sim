import * as THREE from 'three'
import type { Landmark } from './landmarkFrames'

// Local coordinates on the cape. +Y is up, +Z faces out over the water.
const course = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-.53,.24,.71),
  new THREE.Vector3(-.30,.145,.41),
  new THREE.Vector3(-.065,.138,.296),
  new THREE.Vector3(.148,.153,.265),
  new THREE.Vector3(.31,.183,.315),
])
const planetCenter = new THREE.Vector3(0,-1,0)
const arch = new THREE.Vector3(-.028,.063,.02)
const station = new THREE.Vector3(.016,.123,.003)
const riftEye = new THREE.Vector3(.107,.145,.336)
const riftFocus = new THREE.Vector3(-.012,.061,-.043)
const ease = (t: number) => t * t * (3 - 2*t)

/** A sightline in a rotating body's frame. It never changes a physics position or the clock. */
export class SurfaceFlight {
  arrived = false
  private readonly started = performance.now()
  private readonly originalPosition: THREE.Vector3
  private readonly originalHeading: THREE.Quaternion
  private readonly eye = new THREE.Vector3()
  private readonly target = new THREE.Vector3()
  private readonly up = new THREE.Vector3()
  private readonly startRadial = new THREE.Vector3()
  private readonly endRadial = new THREE.Vector3()
  private readonly swing = new THREE.Quaternion()
  private readonly rotation = new THREE.Quaternion()
  private readonly basis = new THREE.Matrix4()

  constructor(readonly landmark:Landmark, private frame: () => THREE.Matrix4 | undefined, initialFrame: THREE.Matrix4,
    camera: THREE.PerspectiveCamera, private reducedMotion: boolean) {
    this.originalPosition = camera.position.clone().applyMatrix4(initialFrame.clone().invert())
    this.originalHeading = camera.quaternion.clone()
  }

  update(camera: THREE.PerspectiveCamera, target: THREE.Vector3) {
    const transform = this.frame()
    if (!transform) return false
    const seconds = (performance.now() - this.started) / 1000
    const duration = this.landmark==='rift' ? 2.8 : 1.25
    const approach = this.reducedMotion ? 1 : ease(THREE.MathUtils.clamp(seconds / duration, 0, 1))
    const fraction = this.reducedMotion ? .64 : ease(THREE.MathUtils.clamp((seconds-1.25)/8.5, 0, 1))
    if (this.landmark==='rift') {
      this.eye.copy(riftEye)
      this.target.copy(riftFocus)
      this.arrived = approach===1
    } else {
      course.getPoint(fraction,this.eye)
      this.target.lerpVectors(arch,station,ease(fraction))
    }
    if (camera.aspect < .9) { this.eye.x *= 1.12; this.eye.z *= 1.52 }
    this.up.subVectors(this.eye, planetCenter).normalize().transformDirection(transform)
    this.target.applyMatrix4(transform)
    if (approach < 1) {
      // Spherical interpolation keeps the approach outside the globe, including when starting on its far side.
      this.startRadial.subVectors(this.originalPosition, planetCenter)
      this.endRadial.subVectors(this.eye, planetCenter)
      const radius = Math.exp(THREE.MathUtils.lerp(Math.log(Math.max(1.2,this.startRadial.length())),
        Math.log(this.endRadial.length()), approach))
      this.startRadial.normalize()
      this.endRadial.normalize()
      this.swing.setFromUnitVectors(this.startRadial, this.endRadial)
      this.rotation.identity().slerp(this.swing, approach)
      this.eye.copy(this.startRadial).applyQuaternion(this.rotation).multiplyScalar(radius).add(planetCenter)
    }
    camera.position.copy(this.eye).applyMatrix4(transform)
    this.basis.lookAt(camera.position, this.target, this.up)
    this.rotation.setFromRotationMatrix(this.basis)
    camera.quaternion.copy(this.originalHeading).slerp(this.rotation, approach)
    const distance = Math.max(.04,camera.position.distanceTo(this.target))
    camera.getWorldDirection(target).multiplyScalar(distance).add(camera.position)
    return true
  }
}
