import {
  WAIT,
  PAUSE,
  multiplierAt,
  statusOf,
  mergeHistory,
  formatAmount,
  type Bet,
  type Command,
  type GameService,
  type Player,
  type Slot,
  type Slots,
  type Summary,
} from '../services/game'
import { useGame, notify } from '../stores/game'
import { Ledger, INITIAL, load, save } from './storage'
const names = [
  'Alex_88',
  'LunaFly',
  'CryptoK',
  'NovaX',
  'Viper99',
  'Sora_JP',
  'MarcoBR',
  'Toby_UK',
  'ZaraSky',
  'Kaito',
  'Leo_PRO',
  'Mina_SG',
  'RexJet',
  'Echo7',
  'Flash21',
  'Niko_DE',
  'Iris_VN',
  'MaxOut',
]
const targets = [1.2, 1.5, 2, 3, 5, 10]
const pick = <T>(rows: T[]) => rows[Math.floor(Math.random() * rows.length)]
const cents = (n: number) => Math.round(n * 100) / 100
const id = () => crypto.randomUUID()
type SimPlayer = Player & { target: number }
const { getState: state, setState: patch } = useGame

function crashPoint() {
  const r = Math.random()
  return r < 0.03 ? 1 : Math.min(100, Math.max(1, Math.floor(97 / (1 - r)) / 100))
}

function summarize(rows: SimPlayer[]): Summary {
  const tiers = targets.map((target) => ({ target, count: 0, amount: 0 }))
  let total = 0
  for (const row of rows) {
    const index = [1.35, 1.75, 2.5, 4, 7.5].findIndex((limit) => row.target <= limit)
    const tier = tiers[index < 0 ? 5 : index]
    tier.count++
    tier.amount += row.amount
    total += row.amount
  }
  return { rows, tiers, total, players: rows.length }
}

export class LocalGame implements GameService {
  private storage = new Ledger()
  private rows: SimPlayer[] = []
  private crash = 1
  private nextId = id()
  private nextBot = 0
  private ended = 0
  private closed = false
  constructor(
    private draw = crashPoint,
    private clock = () => performance.now(),
  ) {}
  start() {
    let timer: number | undefined
    void this.storage.init().then(() => {
      if (this.closed) {
        this.storage.close()
        return
      }
      patch({
        ...load(),
        source: '本机记录',
        connection: 'ready',
        ledgerWarning: this.storage.warning,
        ledgerCount: this.storage.available,
        ledgerRevision: this.storage.count,
      })
      this.wait(this.clock())
      timer = window.setInterval(() => this.tick(), 25)
    })
    return () => {
      this.closed = true
      window.clearInterval(timer)
      this.storage.close()
    }
  }
  private wait(now: number) {
    const round = {
      id: this.nextId,
      bettingId: this.nextId,
      start: now + WAIT,
      phase: 'waiting' as const,
    }
    this.nextId = id()
    this.nextBot = now + 290
    const slots: Slots = [null, null]
    this.rows = []
    state().slots.forEach((b, i) => {
      if (b?.roundId === round.id) {
        slots[i] = b
        this.rows.push(this.self(b, i))
      }
    })
    patch({ round, slots, summary: summarize(this.rows) })
  }
  private self(b: Bet, i: number): SimPlayer {
    return {
      id: b.id,
      mine: true,
      amount: b.amount,
      name: '我 (下注 ' + (i + 1) + ')',
      target: b.target ?? (i === 0 ? 2 : 5),
    }
  }
  private addBot(test = false) {
    const name = pick(names),
      target = pick(targets)
    const amount = test
      ? pick([1000, 1500, 2000, 3000])
      : Math.random() < 0.08
        ? pick([1000, 1500, 2000])
        : pick([20, 40, 50, 100, 150, 200, 300])
    const row = { id: id(), name: test ? name + ' [大户]' : name, target, amount }
    this.rows = test ? [row, ...this.rows] : [...this.rows, row]
    patch({ summary: summarize(this.rows) })
    if (test)
      notify(
        '大额玩家 ' + name + ' 在 ' + target.toFixed(2) + 'x 下注 ' + amount.toLocaleString() + '！',
        'warn',
      )
  }
  simulate() {
    if (this.rows.length < 100) this.addBot(true)
  }
  editTarget(slot: Slot, target?: number) {
    const { round, slots } = state()
    const bet = slots[slot]
    if (!bet || !['active', 'queued'].includes(statusOf(round, bet))) return
    const updated = { ...bet, target }
    this.rows = this.rows.map((row) =>
      row.id === bet.id ? { ...row, target: target ?? (slot === 0 ? 2 : 5) } : row,
    )
    this.update(slot, updated)
  }
  tick(now = this.clock()) {
    let { round } = state()
    if (round.phase === 'crashed') {
      if (now >= this.ended + PAUSE) this.wait(now)
      return
    }
    if (round.phase === 'waiting') {
      if (now < round.start) {
        if (now >= this.nextBot && this.rows.length < 28) {
          this.nextBot = now + 290
          this.addBot()
        }
        return
      }
      this.crash = this.draw()
      round = { ...round, phase: 'flying', bettingId: this.nextId }
      patch({ round })
    }
    if (round.phase !== 'flying') return
    const mult = multiplierAt(round, now)
    const limit = Math.min(this.crash, mult)
    for (const i of [0, 1] as const) {
      const b = state().slots[i]
      if (b?.target && statusOf(round, b) === 'active' && b.target <= limit) this.cash(i, b, b.target)
    }
    const isDue = (r: SimPlayer) => !r.mine && !r.cashed && r.target <= limit
    if (this.rows.some(isDue)) {
      this.rows = this.rows.map((r) => (isDue(r) ? { ...r, cashed: r.target } : r))
      patch({ summary: summarize(this.rows) })
    }
    if (mult < this.crash) return
    this.ended = now
    state().slots.forEach((b, i) => {
      if (statusOf(round, b) === 'active')
        this.book('未兑现爆仓', '下注 ' + (i + 1) + ' · ' + this.crash.toFixed(2) + 'x', 0)
    })
    this.rows = this.rows.map((r) => (r.cashed ? r : { ...r, lost: true }))
    const history = mergeHistory([{ value: this.crash, at: Date.now(), id: round.id }], state().history)
    const persistent = save('history', history)
    patch({
      round: { ...round, phase: 'crashed', result: this.crash },
      summary: summarize(this.rows),
      history,
      source: persistent ? '本机记录' : '本次记录',
    })
  }
  private book(type: string, detail: string, delta: number) {
    const balance = cents((state().balance ?? 0) + delta)
    patch({ balance })
    save('balance', balance)
    const time = new Date().toTimeString().slice(0, 8)
    void this.storage
      .change({ type, detail, delta, time, balanceAfter: balance })
      .then(() => {
        if (!this.closed)
          patch({
            ledgerCount: this.storage.available,
            ledgerWarning: this.storage.warning,
            ledgerRevision: this.storage.count,
          })
      })
      .catch(() => {
        const message = '本次变动未能保存，请检查本地存储空间。'
        patch({ ledgerWarning: message })
        notify(message, 'warn')
      })
  }
  private update(slot: Slot, b: Bet | null) {
    const slots: Slots = [...state().slots]
    slots[slot] = b
    patch({ slots, summary: summarize(this.rows) })
  }
  private cash(slot: Slot, b: Bet, mult: number) {
    const payout = cents(b.amount * mult),
      cashed = cents(mult)
    this.book('成功兑现', '下注 ' + (slot + 1) + ' · ' + cashed.toFixed(2) + 'x', payout)
    this.rows = this.rows.map((r) => (r.id === b.id ? { ...r, cashed } : r))
    this.update(slot, { ...b, cashed })
    notify(
      '下注 ' + (slot + 1) + ' 兑现成功 ' + cashed.toFixed(2) + 'x (+' + formatAmount(payout) + ')',
      'success',
    )
  }
  send(c: Command) {
    const now = this.clock()
    this.tick(now)
    const { round, slots, balance } = state()
    const b = slots[c.slot],
      status = statusOf(round, b)
    if (c.kind === 'place') {
      if (round.bettingId !== c.roundId || !['lost', 'idle', 'cashed'].includes(status)) return
      if (!Number.isSafeInteger(c.amount) || c.amount < 1 || c.amount > (balance ?? 0)) {
        notify('余额不足！', 'error')
        return
      }
      const next = { id: id(), roundId: c.roundId, amount: c.amount, target: c.target }
      if (c.roundId === round.id) this.rows = [this.self(next, c.slot), ...this.rows]
      this.book('下注扣款', '下注 ' + (c.slot + 1), -c.amount)
      this.update(c.slot, next)
    } else if (b && b.id === c.betId && b.roundId === c.roundId) {
      if (c.kind === 'cancel' && status === 'queued') {
        this.rows = this.rows.filter((r) => r.id !== b.id)
        this.book('取消下注', '下注 ' + (c.slot + 1), b.amount)
        this.update(c.slot, null)
        notify('下注 ' + (c.slot + 1) + ' 已取消')
      } else if (c.kind === 'cashout' && status === 'active') {
        this.cash(c.slot, b, Math.min(this.crash, multiplierAt(round, now)))
      }
    }
  }
  ledger(end: number) {
    return this.storage.page(end + this.storage.count - this.storage.available)
  }
  async reset() {
    try {
      await this.storage.change()
      patch({ balance: INITIAL, ledgerCount: 0, ledgerRevision: 0, ledgerWarning: this.storage.warning })
      save('balance', INITIAL)
      notify('余额已重置为 10,000.00，账单已清空', 'success')
    } catch {
      notify('无法清空本地账单。', 'error')
    }
  }
}
