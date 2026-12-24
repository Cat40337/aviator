import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = await mkdtemp(join(tmpdir(), 'aviator-proto-'))
const generated = 'src/generated'
const message = 'Protocol types are out of date. Run pnpm proto.'
try {
  execFileSync(
    'buf',
    ['generate', '../contracts/proto/public', '--template', 'buf.gen.yaml', '-o', dir],
    { stdio: 'inherit' },
  )
  const other = join(dir, generated)
  const list = async (root) =>
    (await readdir(root, { recursive: true })).filter((x) => x.endsWith('.ts')).sort()
  const files = await list(other)
  assert.deepEqual(files, await list(generated), message)
  for (const name of files)
    assert.equal(
      await readFile(join(other, name), 'utf8'),
      await readFile(join(generated, name), 'utf8'),
      message,
    )
} finally {
  await rm(dir, { recursive: true, force: true })
}
