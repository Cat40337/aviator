import { createContext, useContext } from 'react'

export const PAGE = 20
export const HISTORY_LIMIT = 100
export const WAIT = 5000
export const PAUSE = 2800
export type Slot = 0 | 1
export type Round = {
  id: string
  bettingId: string
  phase: 'waiting' | 'flying' | 'settling' | 'crashed'
  start: number // normalized onto performance.now() for both transports
  result?: number
}
export function multiplierAt(round: Round, now: number) {
  if (round.result !== undefined) return round.result
  if (round.phase !== 'flying') return 1
  return Math.min(100, Math.exp(Math.max(0, now - round.start) * 0.000145))
}
export type Bet = { id: string; roundId: string; amount: number; cashed?: number; target?: number }
export type Slots = [Bet | null, Bet | null]
export function statusOf(round: Round, b: Bet | null) {
  if (!b) return 'idle'
  if (b.roundId !== round.id || round.phase === 'waiting') return 'queued'
  if (b.cashed) return 'cashed'
  if (round.phase === 'crashed') return 'lost'
  return 'active'
}
export type Player = {
  id: string
  name: string
  amount: number
  cashed?: number
  lost?: boolean
  mine?: boolean
}
export type Tier = { target: number; count: number; amount: number }
export type Summary = { players: number; total: number; rows: Player[]; tiers: Tier[] }
export type Result = { id: string; value: number; at: number }
export type LedgerEntry = {
  time: string
  type: string
  detail: string
  delta: number
  balanceAfter: number
}
export type Command =
  | { kind: 'place'; slot: Slot; roundId: string; amount: number; target?: number }
  | { kind: 'cancel' | 'cashout'; slot: Slot; roundId: string; betId: string }
export interface GameService {
  start(): () => void
  send(command: Command): void
  ledger(end: number, signal: AbortSignal): Promise<LedgerEntry[]>
  simulate?(): void
  editTarget?(slot: Slot, target?: number): void
  reset?(): Promise<void>
}
export const ServiceContext = createContext<GameService | null>(null)
export function useService() {
  const service = useContext(ServiceContext)
  if (!service) throw new Error('Missing game service')
  return service
}
export function formatAmount(value: number) {
  return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
export const timeLabel = (at: number) => (at ? new Date(at).toTimeString().slice(0, 8) : '示例')
export function mergeHistory(incoming: Result[], prev: Result[]) {
  const unique = new Map<string, Result>()
  for (const row of [...incoming, ...prev]) if (!unique.has(row.id)) unique.set(row.id, row)
  return [...unique.values()].sort((a, b) => b.at - a.at).slice(0, HISTORY_LIMIT)
}
