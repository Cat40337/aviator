import { multiplierAt, type Round } from '../services/game'
type FrameListener = (now: number, multiplier: number) => void
const observers = new Set<FrameListener>()
export function observeFrames(listener: FrameListener) {
  observers.add(listener)
  return () => {
    observers.delete(listener)
  }
}
export const mobileQuery = '(max-width: 720px), (pointer: coarse)'
export const interval = 1000 / 60
export function frameLoop(
  read: () => Round,
  draw: (round: Round, now: number, delta: number, mult: number) => void,
) {
  const mobile = matchMedia(mobileQuery)
  let last = performance.now(),
    next = 0,
    request = 0
  const reset = () => {
    last = performance.now()
    next = 0
  }
  const run = (now: number) => {
    request = requestAnimationFrame(run)
    if (mobile.matches) {
      if (now + 0.5 < next) return
      next = (now - next >= interval ? now : next) + interval
    }
    const round = read(),
      mult = multiplierAt(round, now)
    draw(round, now, Math.max(0, Math.min(0.05, (now - last) / 1000)), mult)
    last = now
    for (const listener of observers) listener(now, mult)
  }
  mobile.addEventListener('change', reset)
  document.addEventListener('visibilitychange', reset)
  request = requestAnimationFrame(run)
  return () => {
    cancelAnimationFrame(request)
    mobile.removeEventListener('change', reset)
    document.removeEventListener('visibilitychange', reset)
  }
}
