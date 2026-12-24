import { create } from 'zustand'
import type { Round, Slots, Summary, Result, Slot } from '../services/game'
export type Notice = { text: string; tone: 'warn' | 'success' | 'error' | 'info'; id: number }
export interface GameState {
  connection: 'connecting' | 'ready' | 'reconnecting' | 'offline'
  round: Round
  balance: number | null
  slots: Slots
  pending: Partial<Record<Slot, string>>
  summary: Summary
  history: Result[]
  source: string
  ledgerRevision: number
  ledgerCount: number
  ledgerWarning: string
  notices: Notice[]
}
export const useGame = create<GameState>(() => ({
  connection: 'connecting',
  round: { id: '', bettingId: '', phase: 'waiting', start: 0 },
  balance: null,
  slots: [null, null],
  pending: {},
  summary: { players: 0, total: 0, rows: [], tiers: [] },
  history: [],
  source: '',
  ledgerRevision: 0,
  ledgerCount: 0,
  ledgerWarning: '',
  notices: [],
}))
let noticeId = 0
export function notify(text: string, tone: Notice['tone'] = 'info') {
  const msg = { id: ++noticeId, text, tone }
  useGame.setState((s) => ({ notices: [...s.notices.slice(-3), msg] }))
}
