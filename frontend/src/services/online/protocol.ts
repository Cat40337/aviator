import { create, toBinary, fromBinary, type MessageInitShape } from '@bufbuild/protobuf'
import * as wire from '../../generated/v1/game_pb'
import { timeLabel, type Command, type Round, type Result, type Slots, type Summary } from '../game'

export const SUBPROTOCOL = 'aviator.pb.v1'
export type Operation = NonNullable<MessageInitShape<typeof wire.ClientEnvelopeSchema>['command']>
export function operation(c: Command): Operation {
  if (c.kind === 'place')
    return {
      case: 'place',
      value: {
        slot: c.slot + 1,
        roundId: c.roundId,
        amount: BigInt(Math.round(c.amount * 100)),
        autoX100: c.target === undefined ? undefined : Math.round(c.target * 100),
      },
    }
  const value = { roundId: c.roundId, betId: c.betId }
  return c.kind === 'cashout' ? { case: 'cashout', value } : { case: 'cancel', value }
}
export function encode(connectionId: string, clientSeq: bigint, command: Operation, requestId = '') {
  const envelope = create(wire.ClientEnvelopeSchema, { connectionId, clientSeq, requestId, command })
  return toBinary(wire.ClientEnvelopeSchema, envelope)
}
export function decode(data: ArrayBuffer) {
  if (!(data instanceof ArrayBuffer) || data.byteLength > 256 * 1024)
    throw new Error('消息大小或类型无效')
  return fromBinary(wire.ServerEnvelopeSchema, new Uint8Array(data))
}
export function integer(n: bigint) {
  const value = Number(n)
  if (!Number.isSafeInteger(value)) throw new Error('数值超出有效范围')
  return value
}
function amount(n: bigint) {
  return integer(n) / 100
}
const phases = [null, 'waiting', 'flying', 'settling', 'crashed'] as const
export function readRound(data: wire.Round, serverTime: bigint, now: number): Round {
  const phase = phases[data.phase]
  if (!data.id || !phase || !serverTime || !data.startsAt || (phase === 'crashed' && !data.resultX100))
    throw new Error('对局数据不完整')
  return {
    id: data.id,
    bettingId: data.bettingRoundId,
    phase,
    start: now + integer(data.startsAt - serverTime),
    result: phase === 'crashed' ? data.resultX100! / 100 : undefined,
  }
}
export function readResult(r: wire.Result): Result {
  if (!r.roundId || !r.endedAt || r.multiplierX100 < 100 || r.multiplierX100 > 10000)
    throw new Error('无效的终局记录')
  return { id: r.roundId, value: r.multiplierX100 / 100, at: integer(r.endedAt) }
}
export function readSummary(s: wire.Summary): Summary {
  return {
    players: s.players,
    total: amount(s.total),
    tiers: s.tiers.map((t) => ({
      count: t.count,
      target: t.targetX100 / 100,
      amount: amount(t.amount),
    })),
    rows: s.recent.slice(0, 100).map((r) => ({
      id: r.id,
      name: r.name,
      amount: amount(r.amount),
      cashed: r.cashedX100 ? r.cashedX100 / 100 : undefined,
      lost: r.lost,
    })),
  }
}
export function readAccount(a: wire.Account) {
  const slots: Slots = [null, null]
  for (const b of a.bets) {
    const slot = b.slot - 1
    if ((slot !== 0 && slot !== 1) || slots[slot]) throw new Error('无效的下注位')
    slots[slot] = {
      id: b.betId,
      roundId: b.roundId,
      amount: amount(b.amount),
      target: b.autoX100 ? b.autoX100 / 100 : undefined,
      cashed: b.cashedX100 ? b.cashedX100 / 100 : undefined,
    }
  }
  return {
    slots,
    balance: amount(a.balance),
    ledgerCount: integer(a.ledgerCount),
    ledgerRevision: integer(a.revision),
  }
}
export function readEntry(e: wire.LedgerEntry) {
  return {
    time: timeLabel(integer(e.at)),
    type: e.kind,
    detail: e.detail,
    delta: amount(e.delta),
    balanceAfter: amount(e.balanceAfter),
  }
}
