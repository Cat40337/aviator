import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useGame } from '../stores/game'
import { LocalGame } from './LocalGame'
import { Ledger, load } from './storage'
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { mergeHistory, PAUSE, WAIT, type LedgerEntry } from '../services/game'
import { axisTicks } from '../features/chart/ticks'

const state = useGame.getState
let stop: (() => void) | undefined
let now = 0
const data = new Map<string, string>()
beforeEach(() => {
  now = 0
  data.clear()
  vi.stubGlobal('window', { setInterval: () => 1, clearInterval: () => {} })
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.stubGlobal('IDBKeyRange', IDBKeyRange)
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
    removeItem: (k: string) => data.delete(k),
  })
  useGame.setState(useGame.getInitialState(), true)
})
afterEach(() => {
  stop?.()
  stop = undefined
  vi.unstubAllGlobals()
})
async function boot(crash = 2) {
  const game = new LocalGame(
    () => crash,
    () => now,
  )
  stop = game.start()
  await vi.waitFor(() => expect(state().connection).toBe('ready'), { interval: 5 })
  return game
}
it('settles both slots exactly once, including the auto target at the crash point', async () => {
  const game = await boot()
  const roundId = state().round.id
  game.send({ kind: 'place', roundId, slot: 0, amount: 100, target: 2 })
  game.send({ kind: 'place', roundId, slot: 1, amount: 50 })
  expect(state().balance).toBe(9850)
  now = WAIT + 5000
  game.tick()
  game.tick()
  expect(state().balance).toBe(10050)
  expect(state().history).toHaveLength(1)
  expect(state().summary.rows[0].lost).toBe(true)
  expect(load().history[0].value).toBe(2)
  await vi.waitFor(() => expect(state().ledgerCount).toBe(4))
  expect((await game.ledger(4)).map((e) => e.delta)).toEqual([0, 200, -50, -100])
})
it('refuses stale commands, repeated cancellation and duplicate payment', async () => {
  const game = await boot()
  const roundId = state().round.id
  game.send({ kind: 'place', roundId, slot: 0, amount: 100 })
  const id = state().slots[0]!.id
  for (let i = 0; i < 2; i++) game.send({ kind: 'cancel', roundId, slot: 0, betId: id })
  expect(state().summary.total).toBe(0)
  expect(state().balance).toBe(10000)
  game.send({ kind: 'place', roundId, slot: 0, amount: 10 })
  const betId = state().slots[0]!.id
  now = WAIT + 1500
  game.send({ kind: 'place', roundId, slot: 1, amount: 100 })
  for (let i = 0; i < 2; i++) game.send({ kind: 'cashout', roundId, slot: 0, betId })
  expect(state().slots[1]).toBe(null)
  expect(state().balance).toBe(10002.43)
})
it('queues into the next round without affecting current totals or double charging', async () => {
  const game = await boot(1)
  now = WAIT
  game.tick()
  expect(state().round.phase).toBe('crashed')
  const next = state().round.bettingId
  game.send({ kind: 'place', roundId: next, slot: 1, amount: 50 })
  expect(state().summary.total).toBe(0)
  now += PAUSE
  game.tick()
  expect(state().round.id).toBe(next)
  expect(state().summary.total).toBe(50)
  expect(state().balance).toBe(9950)
})
const entry = (i: number): LedgerEntry => ({
  time: '12:00:00',
  type: '测试',
  detail: '',
  balanceAfter: i,
  delta: 1,
})
it('imports the legacy ledger once, pages by key and survives nonzero keys after reset', async () => {
  const key = 'crash_hall_ledger_v2'
  data.set(key, JSON.stringify(Array.from({ length: 41 }, (_, i) => entry(41 - i))))
  const log = new Ledger()
  await log.init()
  expect(data.has(key)).toBe(false)
  expect(log.count).toBe(41)
  expect(await log.page(41)).toHaveLength(20)
  await log.change(entry(42))
  expect((await log.page(21))[0].balanceAfter).toBe(21)
  await log.change()
  await log.change(entry(43))
  log.close()
  const next = new Ledger()
  await next.init()
  expect(next.count).toBe(1)
  expect(await next.page(1)).toEqual([entry(43)])
  next.close()
})
it('bounds memory when IndexedDB is denied', async () => {
  vi.stubGlobal('indexedDB', undefined)
  const log = new Ledger()
  await log.init()
  for (let i = 1; i <= 150; i++) await log.change(entry(i))
  expect(log.available).toBe(100)
  expect(await log.page(150)).toHaveLength(20)
  expect(await log.page(50)).toHaveLength(0)
})
it('retains 100 unique rounds and never accepts a bad cached result', () => {
  const samples = Array.from({ length: 140 }, (_, i) => ({ id: String(i), value: 1, at: i + 1 }))
  const rows = mergeHistory([samples[129]], samples)
  expect(rows).toHaveLength(100)
  expect(rows.at(-1)?.at).toBe(41)
  data.set('aviator_multipliers_v1', '[{"value":2.89,"at":42},{"value":200,"at":94}]')
  data.set('crash_hall_balance_v2', '987.65')
  expect(load()).toMatchObject({ balance: 987.65, history: [{ value: 2.89, at: 42 }] })
})
it('always spans the multiplier on linear and logarithmic axes', () => {
  for (const log of [true, false])
    for (const max of [1, 1.01, 1.99, 2.01, 5, 5.12, 12, 72, 100]) {
      const ticks = axisTicks(max, log)
      expect(ticks[0]).toBe(1)
      expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(max)
      expect(ticks[ticks.length - 1]).toBeGreaterThan(1)
    }
})
it('keeps both automatic targets independent when changing the demo controls during flight', async () => {
  const game = await boot(10)
  const roundId = state().round.id
  game.send({ kind: 'place', slot: 0, roundId, amount: 10 })
  game.send({ kind: 'place', slot: 1, roundId, amount: 50, target: 1.2 })
  now = WAIT + 10
  game.tick()
  game.editTarget(0, 1.2)
  game.editTarget(1, undefined)
  now = WAIT + 1500
  game.tick()
  expect(state().slots[0]?.cashed).toBe(1.2)
  expect(state().slots[1]?.cashed).toBeUndefined()
})
