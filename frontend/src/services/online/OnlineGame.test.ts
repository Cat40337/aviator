import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { create, fromBinary, toBinary, type MessageInitShape } from '@bufbuild/protobuf'
import {
  ClientEnvelopeSchema,
  ServerEnvelopeSchema,
  Phase,
  ReceiptSchema,
} from '../../generated/v1/game_pb'
import { useGame } from '../../stores/game'
import { OnlineGame } from './OnlineGame'
import { api } from './http'
import { SUBPROTOCOL } from './protocol'

class Socket {
  static OPEN = 1
  static current: Socket
  readyState = 1
  protocol = SUBPROTOCOL
  onmessage?: (event: { data: ArrayBufferLike }) => void
  onclose?: () => void
  sent: ReturnType<typeof parse>[] = []
  constructor() {
    Socket.current = this
  }
  send(bytes: Uint8Array) {
    this.sent.push(parse(bytes))
  }
  close() {
    if (this.readyState !== 3) {
      this.readyState = 3
      this.onclose?.()
    }
  }
  push(message: MessageInitShape<typeof ServerEnvelopeSchema>['message'], seq = 0n) {
    const data = toBinary(
      ServerEnvelopeSchema,
      create(ServerEnvelopeSchema, { epoch: 'test', seq, serverTime: 1000n, message }),
    ).slice().buffer
    this.onmessage?.({ data })
  }
  join(id: string, seq = 0n) {
    this.push({ case: 'welcome', value: { connectionId: id } })
    this.push(
      {
        case: 'snapshot',
        value: {
          round: { id: 'room1', phase: Phase.WAITING, bettingRoundId: 'room1', startsAt: 6000n },
          summary: {},
          account: { balance: 1000000n, revision: 1n },
        },
      },
      seq,
    )
  }
}
function parse(bytes: Uint8Array) {
  return fromBinary(ClientEnvelopeSchema, bytes)
}
const state = useGame.getState
let client: OnlineGame, stop: () => void
beforeEach(async () => {
  vi.useFakeTimers()
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('document', new EventTarget())
  vi.stubGlobal('location', new URL('https://example.test/'))
  vi.stubGlobal('WebSocket', Socket)
  vi.spyOn(api, 'session').mockResolvedValue()
  vi.spyOn(api, 'history').mockResolvedValue([])
  useGame.setState(useGame.getInitialState(), true)
  client = new OnlineGame()
  stop = client.start()
  await vi.advanceTimersByTimeAsync(1)
  Socket.current.join('a')
})
afterEach(() => {
  stop()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
it('resyncs on sequence gap and ignores late balances', () => {
  const ws = Socket.current
  ws.push({ case: 'summary', value: { players: 21 } }, 1n)
  ws.push({ case: 'summary', value: { players: 1 } }, 1n)
  expect(state().summary.players).toBe(21)
  ws.push({ case: 'account', value: { balance: 100n, revision: 3n } })
  ws.push({ case: 'account', value: { balance: 300n, revision: 2n } })
  expect(state().balance).toBe(1)
  ws.push({ case: 'summary', value: { players: 40 } }, 3n)
  expect(state().connection).toBe('reconnecting')
  expect(ws.sent.at(-1)?.command.case).toBe('sync')
  expect(state().summary.players).toBe(21)
})
it('checks the original receipt on reconnect without sending another mutation', async () => {
  const cmd = { kind: 'place', slot: 0, roundId: 'room1', amount: 50 } as const
  client.send(cmd)
  client.send(cmd)
  const first = Socket.current
  expect(first.sent.map((r) => r.command.case)).toEqual(['join', 'place'])
  expect(state().balance).toBe(10000)
  const requestId = state().pending[0]!
  const receipt = vi
    .spyOn(api, 'receipt')
    .mockResolvedValue(
      create(ReceiptSchema, { accepted: true, requestId, account: { balance: 995000n, revision: 2n } }),
    )
  first.close()
  await vi.advanceTimersByTimeAsync(1000)
  const next = Socket.current
  next.join('b')
  await vi.advanceTimersByTimeAsync(1)
  expect(receipt).toHaveBeenCalledWith(requestId, expect.any(AbortSignal))
  expect(next.sent.map((r) => r.command.case)).toEqual(['join'])
  expect(next.sent[0].clientSeq).toBe(1n)
  expect(state().balance).toBe(9950)
  expect(state().pending[0]).toBeUndefined()
})
it('merges delayed history with live round completion', async () => {
  let release!: (value: Awaited<ReturnType<typeof api.history>>) => void
  vi.spyOn(api, 'history').mockReturnValue(
    new Promise((r) => {
      release = r
    }),
  )
  const ws = Socket.current
  ws.push({
    case: 'snapshot',
    value: {
      round: { id: 'a', phase: Phase.FLYING, startsAt: 995n },
      account: { balance: 1234n },
      summary: {},
    },
  })
  ws.push(
    {
      case: 'change',
      value: {
        round: { id: 'a', phase: Phase.CRASHED, startsAt: 995n, resultX100: 238 },
        result: { roundId: 'a', multiplierX100: 238, endedAt: 2000n },
      },
    },
    1n,
  )
  release([
    { id: 'a', value: 2.38, at: 2000 },
    { id: 'b', value: 1.5, at: 1 },
  ])
  await vi.advanceTimersByTimeAsync(1)
  expect(state().history.map((r) => r.value)).toEqual([2.38, 1.5])
})
