import { URL } from 'node:url'
import { readdir, readFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

async function scripts(directory) {
  const path = new URL('../' + directory + '/assets/', import.meta.url)
  const names = await readdir(path)
  return (
    await Promise.all(
      names.filter((n) => n.endsWith('.js')).map((n) => readFile(new URL(n, path), 'utf8')),
    )
  ).join('')
}
const online = await scripts('dist')
const demo = await scripts('dist-demo')
for (const token of ['aviator-ledger', 'crash_hall_balance_v2', 'Alex_88']) {
  assert(!online.includes(token), 'Local simulation leaked into online build: ' + token)
  assert(demo.includes(token), 'Missing demo capability: ' + token)
}
assert(online.includes('aviator.pb.v1'))
assert(!demo.includes('aviator.pb.v1'))
