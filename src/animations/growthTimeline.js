import gsap from 'gsap'

/**
 * One master timeline (~30 s) drives the flower AND the camera, so they stay in step.
 *
 * 0–5   a tiny closed bud of sentences appears on a short stem
 * 5–9   the bud grows, the stem rises, sentences keep arriving, sepals and leaves form
 * 9–13  zooms in on Bengali while its outer petal forms and unfolds
 * 13–17 glides to Hindi while its petal forms and unfolds
 * 17–21 glides to English while its petal forms and unfolds
 * 21–27 pulls back as the full bloom settles
 * 27–30 cinematic reveal with the mirror reflection, then free orbit
 */
export const DURATION = 30

export function createGrowthTimeline(u, cam, { onComplete, focusTargets = [] } = {}) {
  const set = {
    uGrow: 0.06, uAssemble: 0, uBudScale: 0.16, uBloom: 0, uLeaf: 0, uLeafOpen: 0, uSway: 0, uDust: 0,
  }
  for (const [k, v] of Object.entries(set)) u[k].value = v
  if (u.uFocusAmt) u.uFocusAmt.value.set(0, 0, 0)
  Object.assign(cam, {
    radius: 4.2, az: 32, el: 13, follow: 1, ty: 1.2,
    focus: 0,
    focusIdx: 0,
    fDist: 1.0,
  })

  const tl = gsap.timeline({ defaults: { lazy: false }, onComplete })
  tl.to(u.uDust, { value: 1, duration: 4, ease: 'sine.out' }, 0)
    .to(u.uAssemble, { value: 1, duration: 22, ease: 'none' }, 0.4)
    .to(u.uBudScale, { value: 1, duration: 10, ease: 'power1.inOut' }, 0.4)
    .to(u.uGrow, { value: 1, duration: 13.5, ease: 'sine.inOut' }, 1.0)
    .to(u.uLeaf, { value: 1, duration: 8.5, ease: 'sine.inOut' }, 4.5)
    .to(u.uLeafOpen, { value: 1, duration: 7.5, ease: 'sine.inOut' }, 8.5)
    .to(u.uBloom, { value: 1, duration: 13, ease: 'sine.inOut' }, 10)
    .to(u.uSway, { value: 1, duration: 4, ease: 'sine.inOut' }, 22)
    // camera: three-quarter on the bud, follow the growth, circle the bloom, then reveal
    .to(cam, { radius: 7.2, az: 68, el: 14, duration: 10, ease: 'sine.inOut' }, 0)
    .to(cam, { radius: 9.2, az: 112, el: 19, duration: 6, ease: 'sine.inOut' }, 10)
    .to(cam, { radius: 10.5, az: 162, el: 30, follow: 0.6, ty: 5.6, duration: 7, ease: 'sine.inOut' }, 16)
    .to(cam, { radius: 23, az: 206, el: 6, follow: 0, ty: 1.4, duration: 4, ease: 'sine.inOut' }, 23)
    .to(cam, { radius: 21, az: 236, el: 5, ty: 0.6, duration: 3, ease: 'sine.inOut' }, 27)

  // show all three featured words (Bengali, Hindi, English) glowing hot pink right at the start
  // alongside the green stem, then zoom in on each one as the flower forms
  if (focusTargets.length > 0 && u.uFocusAmt) {
    tl.to(u.uFocusAmt.value, { x: 0.32, y: 0.32, z: 0.32, duration: 1.5, ease: 'sine.out' }, 1.2)
    const slots = [
      { start: 4.2, hold: 2.5, axis: 'x' },  // Bengali
      { start: 8.4, hold: 2.5, axis: 'y' },  // Hindi
      { start: 12.6, hold: 2.5, axis: 'z' }, // English
    ]
    focusTargets.forEach((target, i) => {
      const slot = slots[i]
      if (!slot) return
      const dist = Math.max(0.75, target.length * 1.95)
      if (i === 0) {
        tl.set(cam, { focusIdx: 0, fDist: dist }, slot.start)
        tl.to(cam, { focus: 1, duration: 1.4, ease: 'power2.inOut' }, slot.start)
      } else {
        tl.to(cam, { focusIdx: i, fDist: dist, duration: 1.3, ease: 'power2.inOut' }, slot.start)
      }
      // gentle push-in while reading as the petal unfolds
      tl.to(cam, { fDist: dist * 0.85, duration: slot.hold, ease: 'sine.inOut' }, slot.start + 1.4)
      // spotlight the active sentence in full hot pink, then return it to a soft glow
      tl.to(u.uFocusAmt.value, { [slot.axis]: 1, duration: 0.8, ease: 'sine.out' }, slot.start + 0.2)
      tl.to(u.uFocusAmt.value, { [slot.axis]: 0.3, duration: 0.8, ease: 'sine.inOut' }, slot.start + 1.4 + slot.hold - 0.5)
    })

    // pull back cleanly and fade the pink spotlight into the natural bloom colors
    tl.to(cam, { focus: 0, duration: 2.4, ease: 'power2.inOut' }, 16.6)
    tl.to(u.uFocusAmt.value, { x: 0, y: 0, z: 0, duration: 2.0, ease: 'sine.inOut' }, 16.6)
  }

  return tl
}
