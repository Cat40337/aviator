import type { Account, Receipt } from '../../generated/v1/game_pb'
import { notify, useGame } from '../../stores/game'
import { mergeHistory, type Command, type GameService, type Slot } from '../game'
import { api } from './http'
import {
  decode,
  encode,
  operation,
  readResult,
  readAccount,
  readRound,
  readSummary,
  SUBPROTOCOL,
  type Operation,
} from './protocol'

const { getState: state, setState: patch } = useGame
export class OnlineGame implements GameService {
  private socket?: WebSocket
  private lifetime = new AbortController()
  private connection = ''
  private out = 0n
  private seq = 0n
  private epoch = ''
  private revision = -1n
  private attempts = 0
  private synced = false
  private timeout = 0
  private heartbeat = 0
  private received = 0
  private outstanding = new Map<string, { slot: Slot; sent: number }>()
  ledger = api.ledger
  start() {
    void this.connect()
    const visible = () => {
      if (document.hidden) return
      if (this.socket?.readyState === WebSocket.OPEN) this.sync()
    }
    document.addEventListener('visibilitychange', visible)
    return () => {
      document.removeEventListener('visibilitychange', visible)
      this.lifetime.abort()
      clearTimeout(this.timeout)
      clearInterval(this.heartbeat)
      this.socket?.close()
    }
  }
  private async connect() {
    const { signal } = this.lifetime
    try {
      const url = new URL('/ws', location.origin)
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      if (url.protocol === 'ws:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
        throw new Error('需要安全连接')
      await api.session(signal)
      if (signal.aborted) return
      const ws = new WebSocket(url, SUBPROTOCOL)
      this.socket = ws
      ws.binaryType = 'arraybuffer'
      this.timeout = window.setTimeout(() => ws.close(), 10000)
      const scope = new AbortController()
      ws.onclose = () => {
        scope.abort()
        this.socket = undefined
        this.retry()
      }
      ws.onerror = () => ws.close()
      ws.onmessage = (e) => {
        if (signal.aborted || ws.readyState !== WebSocket.OPEN) return
        try {
          if (ws.protocol !== SUBPROTOCOL) throw new Error('协议不匹配')
          this.receive(decode(e.data), scope.signal)
        } catch {
          ws.close(4001, 'Invalid response')
        }
      }
    } catch {
      this.retry()
    }
  }
  private retry() {
    clearTimeout(this.timeout)
    clearInterval(this.heartbeat)
    this.synced = false
    this.connection = ''
    if (this.lifetime.signal.aborted) return
    patch({ connection: this.attempts > 2 ? 'offline' : 'reconnecting' })
    const ms = Math.min(15000, 500 * 2 ** Math.min(6, this.attempts++))
    this.timeout = window.setTimeout(() => void this.connect(), ms + Math.random() * 250)
  }
  private write(op: Operation, id = '') {
    const socket = this.socket
    if (!socket || socket.readyState !== WebSocket.OPEN || !this.connection) return false
    try {
      socket.send(encode(this.connection, ++this.out, op, id))
      return true
    } catch {
      socket.close()
      return false
    }
  }
  private sync() {
    if (!this.connection || !this.synced) return
    this.synced = false
    patch({ connection: 'reconnecting' })
    this.timeout = window.setTimeout(() => this.socket?.close(), 8000)
    this.write({ case: 'sync', value: {} })
  }
  private account(a: Account) {
    if (a.revision < this.revision) return
    patch(readAccount(a))
    this.revision = a.revision
  }
  private confirm(r: Receipt) {
    const pending = this.outstanding.get(r.requestId)
    if (!pending) return
    if (r.account) this.account(r.account)
    this.outstanding.delete(r.requestId)
    patch({ pending: { ...state().pending, [pending.slot]: undefined } })
    if (!r.accepted) notify(r.reason || '操作未通过', 'warn')
    else if (!r.account) this.sync()
  }
  private async history(signal: AbortSignal) {
    try {
      const rows = await api.history(signal)
      if (!signal.aborted) patch({ history: mergeHistory(state().history, rows), source: '房间记录' })
    } catch {
      if (!signal.aborted) patch({ source: '本次记录' })
    }
  }
  private receive(env: ReturnType<typeof decode>, signal: AbortSignal) {
    const msg = env.message
    this.received = performance.now()
    if (msg.case === 'welcome') {
      if (!msg.value.connectionId || this.connection) throw new Error('无效的连接')
      this.connection = msg.value.connectionId
      this.out = 0n
      this.write({ case: 'join', value: {} })
      return
    }
    if (!this.connection) throw new Error('连接未建立')
    if (msg.case === 'snapshot') {
      const { round, summary, account } = msg.value
      if (!round || !summary || !account || !env.epoch) throw new Error('快照不完整')
      this.epoch = env.epoch
      this.seq = env.seq
      this.revision = account.revision
      this.synced = true
      this.attempts = 0
      patch({
        ...readAccount(account),
        round: readRound(round, env.serverTime, this.received),
        summary: readSummary(summary),
        connection: 'ready',
        source: '房间记录',
      })
      clearTimeout(this.timeout)
      clearInterval(this.heartbeat)
      this.heartbeat = window.setInterval(() => {
        if (performance.now() - this.received > 12000) this.socket?.close()
        else {
          this.write({ case: 'ping', value: {} })
          for (const [id, item] of this.outstanding) {
            if (performance.now() - item.sent > 8000) {
              item.sent = performance.now()
              void this.recover(id, signal)
            }
          }
        }
      }, 4000)
      void this.history(signal)
      for (const id of this.outstanding.keys()) void this.recover(id, signal)
      return
    }
    if (msg.case === 'receipt') {
      this.confirm(msg.value)
      return
    }
    if (!this.synced || msg.case === 'pong') return
    if (msg.case === 'account') {
      this.account(msg.value)
      return
    }
    if (msg.case !== 'change' && msg.case !== 'summary') return
    if (env.epoch !== this.epoch) {
      this.sync()
      return
    }
    if (env.seq <= this.seq) return
    if (env.seq !== this.seq + 1n) {
      this.sync()
      return
    }
    this.seq = env.seq
    if (msg.case === 'summary') patch({ summary: readSummary(msg.value) })
    else {
      const { round, result, summary } = msg.value
      if (!round) throw new Error('对局数据不完整')
      const next = readRound(round, env.serverTime, this.received)
      if (next.phase === 'crashed' && (!result || result.roundId !== next.id)) {
        this.sync()
        return
      }
      const [first, second] = state().slots
      const rollover = next.id !== state().round.id
      patch({
        round: next,
        ...(rollover && {
          slots: [
            first?.roundId === next.id ? first : null,
            second?.roundId === next.id ? second : null,
          ],
        }),
        ...(summary && { summary: readSummary(summary) }),
        ...(result && { history: mergeHistory([readResult(result)], state().history) }),
      })
    }
  }
  private async recover(id: string, signal: AbortSignal) {
    try {
      const receipt = await api.receipt(id, signal)
      if (!signal.aborted && receipt.requestId === id) this.confirm(receipt)
    } catch {
      // A timeout or a missing receipt does not authorize repeating an operation.
      if (!signal.aborted && this.outstanding.has(id)) notify('正在核对上一次操作', 'warn')
    }
  }
  send(c: Command) {
    if (!this.synced || state().pending[c.slot]) return
    const id = crypto.randomUUID()
    if (!this.write(operation(c), id)) {
      notify('连接未就绪', 'warn')
      return
    }
    this.outstanding.set(id, { slot: c.slot, sent: performance.now() })
    patch({ pending: { ...state().pending, [c.slot]: id } })
  }
}
