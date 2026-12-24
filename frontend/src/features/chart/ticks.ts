export function axisTicks(high: number, logarithmic: boolean) {
  if (logarithmic && high > 2) {
    const ticks = [1, 2, 5, 10, 20, 50, 100]
    if (high <= 5) return [1, 1.5, 2, 3, 5]
    return ticks.slice(0, ticks.findIndex((value) => value >= high) + 1)
  }
  if (high > 5) {
    const step = [2, 2.5, 3, 4, 5, 6, 8, 10, 12.5, 15, 20, 25].find((n) => n * 4 >= high) ?? 25
    return [1, step, step * 2, step * 3, step * 4]
  }
  const unit = high <= 2 ? 0.05 : 0.25
  const step = Math.max(1, Math.ceil((high - 1) / (4 * unit))) * unit
  return [0, 1, 2, 3, 4].map((i) => 1 + step * i)
}
