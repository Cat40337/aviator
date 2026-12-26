export const tone = (n: number) => (n > 0 ? 'text-win' : n < 0 ? 'text-loss' : 'text-wait')
export const signed = (n: number) => (n > 0 ? '+' : '') + n.toFixed(2)
