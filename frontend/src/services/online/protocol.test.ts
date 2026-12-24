import { expect, it } from 'vitest'
import { create, fromBinary } from '@bufbuild/protobuf'
import { AccountSchema, ClientEnvelopeSchema, Phase, RoundSchema } from '../../generated/v1/game_pb'
import { encode, decode, operation, readAccount, readRound } from './protocol'
it('sends binary placement in hundredths with one-based slot, stable id and exact seq', () => {
  const data = encode(
    'session',
    9007199254740993n,
    operation({ kind: 'place', slot: 1, amount: 50, target: 1.15, roundId: 'round' }),
    'key',
  )
  const msg = fromBinary(ClientEnvelopeSchema, data)
  expect(msg.clientSeq).toBe(9007199254740993n)
  expect(msg.command).toMatchObject({ case: 'place', value: { amount: 5000n, autoX100: 115, slot: 2 } })
  expect(msg.requestId).toBe('key')
})
it('does not accept unsafe amounts or invalid slot numbers', () => {
  expect(() => readAccount(create(AccountSchema, { balance: 2n ** 60n }))).toThrow()
  expect(() => readAccount(create(AccountSchema, { bets: [{ slot: 3 }] }))).toThrow()
  expect(() => decode(new ArrayBuffer(300000))).toThrow()
})
it('converts server timestamps to local animation time and hides unannounced results', () => {
  const round = create(RoundSchema, {
    id: 'one',
    phase: Phase.FLYING,
    startsAt: 17000n,
    resultX100: 200,
  })
  expect(readRound(round, 18000n, 4500)).toMatchObject({
    start: 3500,
    phase: 'flying',
    result: undefined,
  })
})
