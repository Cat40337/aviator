import { HISTORY_LIMIT, PAGE, type LedgerEntry, type Result } from '../services/game'

const BALANCE = 'crash_hall_balance_v2'
const LEGACY = 'crash_hall_ledger_v2'
const HISTORY = 'aviator_multipliers_v1'
export const INITIAL = 10000
const LIMIT = 100

function read(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
export function save(key: 'balance' | 'history', value: number | Result[]) {
  try {
    if (key === 'balance') localStorage.setItem(BALANCE, Number(value).toFixed(2))
    else localStorage.setItem(HISTORY, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
export function load() {
  const n = parseFloat(read(BALANCE) ?? '')
  const balance = Number.isFinite(n) && n >= 0 ? n : INITIAL
  const history: Result[] = []
  try {
    const old = JSON.parse(read(HISTORY) ?? '[]')
    if (Array.isArray(old))
      for (const [i, row] of old.slice(0, HISTORY_LIMIT).entries()) {
        if (
          Number.isFinite(row?.value) &&
          row.value >= 1 &&
          row.value <= 100 &&
          Number.isSafeInteger(row.at) &&
          row.at > 0 &&
          row.at <= 8640000000000000
        )
          history.push({
            id: typeof row.id === 'string' ? row.id : 'old-' + row.at + '-' + i,
            value: row.value,
            at: row.at,
          })
      }
  } catch {
    /* Ignore a corrupt history, leaving the balance intact. */
  }
  return { balance, history }
}

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('aviator-ledger', 1)
    let legacy: string | null = null
    request.onupgradeneeded = () => {
      const entries = request.result.createObjectStore('entries', { autoIncrement: true })
      legacy = read(LEGACY)
      if (!legacy) return
      try {
        const old = JSON.parse(legacy)
        if (!Array.isArray(old)) throw new Error('Invalid ledger')
        for (let i = old.length - 1; i >= 0; i--) entries.add(old[i])
      } catch {
        request.transaction?.abort()
      }
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      if (legacy && read(LEGACY) === legacy)
        try {
          localStorage.removeItem(LEGACY)
        } catch {
          /* keep backup */
        }
      resolve(db)
    }
  })
}
function complete(tx: IDBTransaction) {
  return new Promise<void>((ok, fail) => {
    tx.oncomplete = () => ok()
    tx.onabort = () => fail(tx.error)
  })
}
// Index by absolute entry number. Even after a full reset, IndexedDB keeps incrementing keys.
export class Ledger {
  private db?: IDBDatabase
  private recent: LedgerEntry[] = []
  private last = 0
  count = 0
  warning = ''
  async init() {
    try {
      this.db = await open()
      const tx = this.db.transaction('entries')
      const store = tx.objectStore('entries')
      const first = store.openKeyCursor()
      const last = store.openKeyCursor(null, 'prev')
      await complete(tx)
      this.last = Number(last.result?.key ?? 0)
      this.count = first.result ? this.last - Number(first.result.key) + 1 : 0
    } catch {
      this.close()
      try {
        const rows = JSON.parse(read(LEGACY) ?? '[]')
        if (Array.isArray(rows)) this.recent = rows.slice(0, LIMIT)
      } catch {
        /* private browsing */
      }
      this.count = this.recent.length
      this.warning = '本地数据库不可用，仅在本次打开期间显示最近 100 笔。'
    }
  }
  async change(entry?: LedgerEntry) {
    if (this.db) {
      const tx = this.db.transaction('entries', 'readwrite')
      const entries = tx.objectStore('entries')
      const request = entry ? entries.add(entry) : entries.clear()
      await complete(tx)
      this.last = Number(request.result ?? 0)
    } else if (entry) {
      this.recent.unshift(entry)
      this.recent.length = Math.min(LIMIT, this.recent.length)
    } else this.recent = []
    this.count = entry ? this.count + 1 : 0
    if (!entry)
      try {
        localStorage.removeItem(LEGACY)
      } catch {
        /* restricted storage */
      }
  }
  get available() {
    return this.db ? this.count : this.recent.length
  }
  async page(end: number) {
    if (end <= 0) return []
    const offset = Math.max(0, this.count - end)
    if (!this.db) return this.recent.slice(offset, offset + PAGE)
    const tx = this.db.transaction('entries')
    const high = this.last - offset
    if (high <= 0) return []
    const read = tx
      .objectStore('entries')
      .getAll(IDBKeyRange.bound(Math.max(1, high - PAGE + 1), high), PAGE)
    await complete(tx)
    return (read.result as LedgerEntry[]).reverse()
  }
  close() {
    this.db?.close()
    this.db = undefined
  }
}
