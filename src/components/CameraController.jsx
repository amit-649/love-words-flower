import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { STEM } from '../utils/petalCoordinates'

const DEG = Math.PI / 180

const smoothstep01 = (x) => {
  const t = Math.max(0, Math.min(1, x))
  return t * t * (3 - 2 * t)
}

/**
 * Compute a petal word's live world position & outward normal matching wordShaders.js
 * so the camera tracks it accurately while the stem grows, bud scales, and petal unfolds.
 */
function evalLiveTarget(item, uGrow, uBudScale, uBloom, stemCurve, headBase, outPos, outNrm, outUp) {
  const uo = smoothstep01((uBloom - item.open) / 0.26)
  const d0x = item.pos0.x - item.hinge.x, d0y = item.pos0.y - item.hinge.y, d0z = item.pos0.z - item.hinge.z
  const d1x = item.pos1.x - item.hinge.x, d1y = item.pos1.y - item.hinge.y, d1z = item.pos1.z - item.hinge.z
  const l0 = Math.hypot(d0x, d0y, d0z)
  const l1 = Math.hypot(d1x, d1y, d1z)
  const mx = d0x + (d1x - d0x) * uo
  const my = d0y + (d1y - d0y) * uo
  const mz = d0z + (d1z - d0z) * uo
  const ml = Math.hypot(mx, my, mz) + 1e-6
  const L = l0 + (l1 - l0) * uo
  const lx = item.hinge.x + (mx / ml) * L
  const ly = item.hinge.y + (my / ml) * L
  const lz = item.hinge.z + (mz / ml) * L
  stemCurve.getPoint(uGrow, outPos)
  outPos.x += uBudScale * (lx - headBase.x)
  outPos.y += uBudScale * (ly - headBase.y)
  outPos.z += uBudScale * (lz - headBase.z)
  outNrm.copy(item.nrm0).lerp(item.nrm1, uo).normalize()
  // align camera up with the sentence's true upright axis (cross(N, T) matches glyph +Y on both faces)
  const tx = item.tan0.x + (item.tan1.x - item.tan0.x) * uo
  const ty = item.tan0.y + (item.tan1.y - item.tan0.y) * uo
  const tz = item.tan0.z + (item.tan1.z - item.tan0.z) * uo
  const tl = Math.hypot(tx, ty, tz) + 1e-6
  const s = item.outSign ?? 1
  const rx = (tx / tl) * s, ry = (ty / tl) * s, rz = (tz / tl) * s
  outUp.set(
    outNrm.y * rz - outNrm.z * ry,
    outNrm.z * rx - outNrm.x * rz,
    outNrm.x * ry - outNrm.y * rx
  ).normalize()
}

/**
 * Scripted cinematography while the flower grows (values tweened by the master timeline),
 * then hands over to mouse/touch orbit + zoom with a slow auto-orbit.
 */
export default function CameraController({ cam, uniforms, free, focusTargets = [] }) {
  const { camera, size } = useThree()
  const controls = useRef()
  const target = useRef(new THREE.Vector3(0, 1, 0))
  const curve = useMemo(() => new THREE.CubicBezierCurve3(STEM.P0, STEM.P1, STEM.P2, STEM.P3), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const orbitPos = useMemo(() => new THREE.Vector3(), [])
  const orbitTarget = useMemo(() => new THREE.Vector3(), [])
  const pA = useMemo(() => new THREE.Vector3(), [])
  const nA = useMemo(() => new THREE.Vector3(), [])
  const uA = useMemo(() => new THREE.Vector3(), [])
  const pB = useMemo(() => new THREE.Vector3(), [])
  const nB = useMemo(() => new THREE.Vector3(), [])
  const uB = useMemo(() => new THREE.Vector3(), [])
  const focusPos = useMemo(() => new THREE.Vector3(), [])
  const focusTarget = useMemo(() => new THREE.Vector3(), [])
  const focusNrm = useMemo(() => new THREE.Vector3(), [])
  const focusUp = useMemo(() => new THREE.Vector3(), [])
  const worldUp = useMemo(() => new THREE.Vector3(0, 1, 0), [])

  const view = useMemo(() => new URLSearchParams(window.location.search).get('view')?.split(',').map(Number), [])

  useFrame(() => {
    if (free) {
      camera.up.copy(worldUp)
      return
    }
    if (view) Object.assign(cam, { radius: view[0], az: view[1], el: view[2], ty: view[3], follow: 0, focus: 0 })
    // follow the bud as the stem lifts it; keep the whole sculpture in frame on any aspect
    curve.getPoint(uniforms.uGrow.value, tmp)
    tmp.y += 0.3 + 0.5 * uniforms.uBudScale.value
    const fixed = new THREE.Vector3(0, cam.ty, 0)
    orbitTarget.copy(fixed).lerp(tmp, cam.follow)
    const aspect = size.width / size.height
    const r = cam.radius / Math.min(1, aspect * 0.95)
    const az = cam.az * DEG, el = cam.el * DEG
    orbitPos.set(
      orbitTarget.x + r * Math.cos(el) * Math.sin(az),
      Math.max(0.25, orbitTarget.y + r * Math.sin(el)),
      orbitTarget.z + r * Math.cos(el) * Math.cos(az)
    )

    const f = cam.focus || 0
    if (f > 0.0001 && focusTargets.length > 0) {
      const idx = Math.max(0, Math.min(focusTargets.length - 1, cam.focusIdx || 0))
      const i0 = Math.floor(idx)
      const i1 = Math.min(focusTargets.length - 1, i0 + 1)
      const frac = idx - i0
      const hb = uniforms.uHeadBase.value
      evalLiveTarget(focusTargets[i0], uniforms.uGrow.value, uniforms.uBudScale.value, uniforms.uBloom.value, curve, hb, pA, nA, uA)
      if (frac > 0.001 && i1 !== i0) {
        evalLiveTarget(focusTargets[i1], uniforms.uGrow.value, uniforms.uBudScale.value, uniforms.uBloom.value, curve, hb, pB, nB, uB)
        focusTarget.copy(pA).lerp(pB, frac)
        focusNrm.copy(nA).lerp(nB, frac).normalize()
        focusUp.copy(uA).lerp(uB, frac).normalize()
      } else {
        focusTarget.copy(pA)
        focusNrm.copy(nA)
        focusUp.copy(uA)
      }
      // scale focus distance by live uBudScale so early close-ups (Bengali, Hindi) frame just as large as English
      const liveScale = Math.max(0.28, uniforms.uBudScale.value)
      const fd = (cam.fDist * liveScale) / Math.min(1, aspect * 1.1)
      focusPos.copy(focusTarget).addScaledVector(focusNrm, fd)
      focusPos.y = Math.max(0.25, focusPos.y)
      target.current.copy(orbitTarget).lerp(focusTarget, f)
      camera.position.copy(orbitPos).lerp(focusPos, f)
      camera.up.copy(worldUp).lerp(focusUp, f).normalize()
    } else {
      target.current.copy(orbitTarget)
      camera.position.copy(orbitPos)
      camera.up.copy(worldUp)
    }
    camera.lookAt(target.current)
  })

  useEffect(() => {
    if (free && controls.current) {
      controls.current.target.copy(target.current)
      controls.current.update()
    }
  }, [free])

  return (
    <OrbitControls
      ref={controls}
      enabled={free}
      enableDamping
      dampingFactor={0.06}
      autoRotate={free}
      autoRotateSpeed={0.35}
      minDistance={2.5}
      maxDistance={30}
      maxPolarAngle={Math.PI / 2 - 0.04}
      enablePan={false}
    />
  )
}
