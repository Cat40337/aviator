import { fromBinary, type DescMessage } from '@bufbuild/protobuf'
import { HistorySchema, LedgerPageSchema, ReceiptSchema } from '../../generated/v1/game_pb'
import { PAGE } from '../game'
import { readEntry, readResult } from './protocol'

async function request(path: string, signal: AbortSignal, method = 'GET') {
  const response = await fetch('/api/v1/' + path, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/protobuf' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  })
  if (!response.ok) throw new Error('请求失败 ' + response.status)
  return response
}
async function load<T extends DescMessage>(schema: T, path: string, signal: AbortSignal) {
  const response = await request(path, signal)
  const encoded = await response.text()
  if (encoded.length > 512 * 1024) throw new Error('响应过大')
  return fromBinary(
    schema,
    Uint8Array.from(atob(encoded.trim()), (c) => c.charCodeAt(0)),
  )
}
export const api = {
  async session(signal: AbortSignal) {
    const r = await request('session', signal, 'POST')
    if (r.status !== 204 && !r.headers.get('Content-Type')?.startsWith('application/protobuf'))
      throw new Error('会话不可用')
  },
  async history(signal: AbortSignal) {
    return (await load(HistorySchema, 'rounds/history?limit=100', signal)).rows.map(readResult)
  },
  async ledger(end: number, signal: AbortSignal) {
    return (await load(LedgerPageSchema, `me/ledger?end=${end}&limit=${PAGE}`, signal)).rows
      .slice(0, PAGE)
      .map(readEntry)
  },
  receipt(id: string, signal: AbortSignal) {
    return load(ReceiptSchema, 'me/commands/' + encodeURIComponent(id), signal)
  },
}
