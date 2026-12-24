import { useEffect, useState, useRef } from 'react'
import { PAGE, useService, type LedgerEntry } from '../../services/game'
import { useGame } from '../../stores/game'
import { Confirm } from '../../components/Feedback'

const tone = (n: number) => (n > 0 ? 'text-win' : n < 0 ? 'text-loss' : 'text-wait')
const signed = (n: number) => (n > 0 ? '+' : '') + n.toFixed(2)
function RoundTable() {
  const rows = useGame((s) => s.summary.rows)
  const phase = useGame((s) => s.round.phase)
  return (
    <div className="tab-content active" id="tab-round-bets">
      <table className="data-table">
        <thead>
          <tr>
            <th>玩家</th>
            <th>下注金额</th>
            <th>兑现倍数</th>
            <th>本局盈亏</th>
          </tr>
        </thead>
        <tbody>
          {!rows.length ? (
            <tr>
              <td colSpan={4} className="empty">
                等待玩家下注中...
              </td>
            </tr>
          ) : (
            rows.map((r) => {
              const profit = (r.cashed ?? 0) * r.amount - r.amount
              return (
                <tr key={r.id} className={r.mine ? 'row-me' : ''}>
                  <td>
                    {r.mine ? '⭐ ' : ''}
                    {r.name}
                  </td>
                  <td className="tabular">{r.amount.toFixed(2)}</td>
                  <td className={r.cashed ? 'text-win' : r.lost ? 'text-loss' : 'text-wait'}>
                    {r.cashed
                      ? r.cashed.toFixed(2) + 'x'
                      : r.lost
                        ? '未逃出'
                        : phase === 'waiting'
                          ? '等待起飞'
                          : '飞行中...'}
                  </td>
                  <td className={r.cashed || r.lost ? tone(profit) : 'text-wait'}>
                    {r.cashed || r.lost ? signed(profit) : '--'}
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
function Ledger() {
  const service = useService()
  const count = useGame((s) => s.ledgerCount)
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
    <div id="tab-my-ledger" className="tab-content active">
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
        <table className="data-table">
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
    </div>
  )
}
export function BottomPanel() {
  const service = useService()
  const [ledger, setLedger] = useState(false)
  const [modal, setModal] = useState(false)
  const count = useGame((s) => s.ledgerCount)
  const players = useGame((s) => s.summary.players)
  const total = useGame((s) => s.summary.total)
  return (
    <section className="bottom-panel">
      <div className="panel-tabs">
        <button className={'tab-btn' + (!ledger ? ' active' : '')} onClick={() => setLedger(false)}>
          本局全员下注 (<span className="tabular">{players}</span>人 · 总池{' '}
          <span className="tabular">{Math.round(total).toLocaleString()}</span>)
        </button>
        <button className={'tab-btn' + (ledger ? ' active' : '')} onClick={() => setLedger(true)}>
          我的资金变动记录 (<span className="tabular">{count}</span>笔)
        </button>
        {service.reset && (
          <button className="btn-reset tab-reset-btn" onClick={() => setModal(true)}>
            重置余额与账单
          </button>
        )}
      </div>
      {ledger ? <Ledger /> : <RoundTable />}
      {modal && <Confirm close={() => setModal(false)} />}
    </section>
  )
}
