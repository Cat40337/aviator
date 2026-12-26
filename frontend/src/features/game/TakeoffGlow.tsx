import { useLayoutEffect, useRef } from 'react'
import { WAIT } from '../../services/game'

// Each pulse peaks halfway through its interval. The last two peaks are 525 ms apart.
const pulses: Keyframe[] = [{ offset: 0, opacity: 0, easing: 'ease-in-out' }]
const ends = [0.29, 0.5, 0.66, 0.79, 0.9, 1]
ends.forEach((end, i) => {
  const midpoint = ((ends[i - 1] ?? 0) + end) / 2
  pulses.push(
    { offset: midpoint, opacity: 0.55 + 0.09 * i, easing: 'ease-in-out' },
    { offset: end, opacity: 0, easing: 'ease-in-out' },
  )
})

export function TakeoffGlow({ start, className }: { start: number; className: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    // Use the same document timeline even when a panel opens partway through the countdown.
    const pulse = ref.current!.animate(pulses, WAIT)
    pulse.startTime = start - WAIT
    return () => pulse.cancel()
  }, [start])
  return <span ref={ref} aria-hidden="true" className={'takeoff-glow ' + className} />
}
