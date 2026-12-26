import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ResetBalance } from '../../components/Feedback'
import { PAGE, useService, type LedgerEntry } from '../../services/game'
import { useGame } from '../../stores/game'
import { signed, tone } from './amount'

export function LedgerDialog({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const service = useService()
  const count = useGame((s) => s.ledgerCount)
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="ledger-dialog"
      aria-labelledby="ledger-title"
      onCancel={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className="ledger-content">
        <div className="ledger-heading">
          <h2 id="ledger-title">我的资金变动记录</h2>
          <span className="tabular">{count} 笔</span>
          <button type="button" aria-label="关闭资金变动记录" onClick={close}>
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M4 4l10 10M14 4 4 14" />
            </svg>
          </button>
        </div>
        <Ledger count={count} />
        {service.reset && (
          <div className="ledger-footer">
            <ResetBalance
              onConfirm={() => {
                close()
                void service.reset?.()
              }}
            />
          </div>
        )}
      </div>
    </dialog>
  )
}

function Ledger({ count }: { count: number }) {
  const service = useService()
  const revision = useGame((s) => s.ledgerRevision)
  const warning = useGame((s) => s.ledgerWarning)
  const [anchor, setAnchor] = useState<number | null>(null)
  const [rows, setRows] = useState<LedgerEntry[]>([])
  const [error, setError] = useState(false)
  const scroll = useRef<HTMLDivElement>(null)
  const offset = anchor === null ? 0 : Math.min(Math.max(0, count - 1), Math.max(0, revision - anchor))
  const empty = count === 0
  const end = count - offset
  const high = revision - offset
  useEffect(() => {
    if (empty) setAnchor(null)
    const controller = new AbortController()
    setError(false)
    if (end === 0) setRows([])
    else
      service
        .ledger(end, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) setRows(data)
        })
        .catch(() => {
          if (!controller.signal.aborted) setError(true)
        })
    return () => controller.abort()
  }, [service, end, high, empty])
  function page(target: number) {
    setAnchor(target >= revision ? null : target)
    if (scroll.current) scroll.current.scrollTop = 0
  }
  return (
    <>
      <div id="ledger-warning" role="status">
        {warning}
      </div>
      <nav className="ledger-pager" aria-label="资金记录翻页" hidden={count <= PAGE}>
        <span id="ledger-range" className="tabular" aria-live="polite">
          {offset + 1}–{Math.min(count, offset + PAGE)} / {count}
        </span>
        <button disabled={!offset} onClick={() => page(revision)}>
          最新
        </button>
        <button disabled={!offset} onClick={() => page(high + PAGE)}>
          上一页
        </button>
        <button disabled={end <= PAGE} onClick={() => page(high - PAGE)}>
          下一页
        </button>
      </nav>
      <div className="ledger-scroll" ref={scroll}>
        <table className="data-table" aria-labelledby="ledger-title">
          <thead>
            <tr>
              <th>时间</th>
              <th>类型</th>
              <th>详情</th>
              <th>资金变动</th>
              <th>变动后余额</th>
            </tr>
          </thead>
          <tbody>
            {error || !rows.length ? (
              <tr>
                <td className="empty" colSpan={5}>
                  {error ? '暂时无法读取，请重新打开资金记录' : count ? '加载中…' : '暂无资金变动记录'}
                </td>
              </tr>
            ) : (
              rows.map((r, i) => (
                <tr key={high - i} className="tabular">
                  <td>{r.time}</td>
                  <td>{r.type}</td>
                  <td>
                    {String(r.detail ?? '')
                      .replace(/^第\s*.*?局\s*@?\s*/, '')
                      .replace(/^[（(]?面板\s*(\d+)[)）]?$/, '下注 $1') || '—'}
                  </td>
                  <td className={tone(r.delta)}>{signed(Number(r.delta))}</td>
                  <td>{Number(r.balanceAfter).toFixed(2)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  )
}
