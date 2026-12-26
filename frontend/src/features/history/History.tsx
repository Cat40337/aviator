import { useState, useEffect, useRef, type ReactNode } from 'react'
import logo from '../../assets/aviator.svg'
import { formatAmount, timeLabel, type Result } from '../../services/game'
import { useGame } from '../../stores/game'
import { Trend } from '../chart/Trend'
import { LedgerDialog } from '../ledger/LedgerDialog'

function Balance() {
  const balance = useGame((s) => s.balance)
  const [open, setOpen] = useState(false)
  const amount = balance === null ? '—' : formatAmount(balance)
  return (
    <>
      <button
        type="button"
        className="balance-box"
        title="查看我的资金变动记录"
        aria-label={`余额 ${amount}，查看我的资金变动记录`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <span className="balance-label">余额</span>
        <span id="balance-display" className="balance-val tabular">
          {amount}
        </span>
      </button>
      {open && <LedgerDialog close={() => setOpen(false)} />}
    </>
  )
}
export function History({ children }: { children: ReactNode }) {
  const history = useGame((s) => s.history)
  const source = useGame((s) => s.source)
  const [open, setOpen] = useState(() => new URLSearchParams(location.search).get('trend') === '1')
  const [limit, setLimit] = useState(30)
  const [pinned, pin] = useState<string | null>(null)
  const [log, setLog] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const examples = import.meta.env.MODE === 'demo' && !history.length
  const data: Result[] = examples
    ? [1.42, 2.85, 1.08, 12.4, 1.93, 3.12, 1.15, 6.7, 2.04, 1.56, 24.8, 1.0].map((value, i) => ({
        value,
        id: 'example-' + i,
        at: 0,
      }))
    : history
  function show(i?: number) {
    if (i !== undefined && i >= limit) setLimit(30)
    pin(i === undefined ? null : data[i].id)
    setOpen(true)
    window.scrollTo(0, 0)
  }
  function close() {
    setOpen(false)
    button.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (list.current) list.current.scrollLeft = 0
  }, [history])
  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      // Paging may disable the focused button, leaving the key event on the document.
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])
  return (
    <>
      <header>
        <div className="header-inner">
          <img className="aviator-logo" src={logo} width="172" height="40" alt="Aviator" />
          <div className="history-inner">
            <button
              type="button"
              ref={button}
              className="history-title"
              onClick={() => (open ? close() : show())}
              aria-expanded={open}
              aria-controls="trend"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinejoin="round"
                strokeLinecap="round"
                aria-hidden
              >
                <path d="M1.5 2v11.5h13M4 10l3-4 3 2.5 4-6" />
              </svg>
              历史倍率
            </button>
            <div id="history-bar" className="history-list" ref={list}>
              {examples && <span className="history-example">示例</span>}
              {data.slice(0, 24).map(({ value: v, id, at }, i) => (
                <button
                  key={id}
                  title={timeLabel(at) + ' · 查看走势'}
                  className={
                    'hist-badge tabular hist-' +
                    (v >= 10 ? 'high' : v >= 5 ? 'hot' : v >= 2 ? 'mid' : 'low')
                  }
                  onClick={() => show(i)}
                >
                  {v.toFixed(2)}x
                </button>
              ))}
            </div>
          </div>
          <Balance />
        </div>
      </header>
      <main>
        {open &&
          (data.length ? (
            <Trend
              rows={data.slice(0, limit).reverse()}
              limit={limit}
              log={log}
              setLog={setLog}
              source={examples ? '示例数据' : source}
              close={close}
              setLimit={setLimit}
              pinned={pinned}
              pin={pin}
            />
          ) : (
            <section className="trend" id="trend">
              暂无已完成的对局 <button onClick={close}>收起</button>
            </section>
          ))}
        {children}
      </main>
    </>
  )
}
