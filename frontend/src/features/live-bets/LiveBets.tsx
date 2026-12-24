import { useRef, useState, useEffect } from 'react'
import { useService, type Tier } from '../../services/game'
import { useGame } from '../../stores/game'

function Card({ tier, max }: { tier: Tier; max: number }) {
  const prev = useRef(tier.amount)
  const card = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const change = tier.amount - prev.current
    prev.current = tier.amount
    if (change <= 0 || !card.current) return
    const el = card.current
    el.classList.remove('is-flashing', 'is-flashing-whale')
    const frame = requestAnimationFrame(() =>
      el.classList.add(change >= 1000 ? 'is-flashing-whale' : 'is-flashing'),
    )
    return () => cancelAnimationFrame(frame)
  }, [tier.amount])
  return (
    <div className="tier-card" ref={card}>
      <div className="tier-depth" style={{ width: (tier.amount / max) * 100 + '%' }} />
      <div className="tier-inner">
        <span className="tier-mult">
          {tier.target ? tier.target.toFixed(2).replace(/0$/, '') + 'x' : '手动'}
        </span>
        <span className="tier-count">{tier.count}</span>
        <span className="tier-pool">{Math.round(tier.amount).toLocaleString()}</span>
      </div>
    </div>
  )
}
function Board() {
  const service = useService()
  const { tiers, players } = useGame((s) => s.summary)
  const max = Math.max(1, ...tiers.map((t) => t.amount))
  return (
    <>
      <div className="tier-inner tier-labels">
        <span>档位</span>
        <span>人数</span>
        <span>金额</span>
      </div>
      <div className="tier-board">
        {tiers.map((t) => (
          <Card key={t.target} tier={t} max={max} />
        ))}
      </div>
      <div className="odds-footer">
        <span>
          共 <strong>{players}</strong> 人
        </span>
        {service.simulate && (
          <button className="btn-whale-test" onClick={() => service.simulate?.()}>
            模拟大额
          </button>
        )}
      </div>
    </>
  )
}
export function LiveBets() {
  const [open, set] = useState(false)
  const phase = useGame((s) => s.round.phase)
  const [tone, label] = {
    waiting: ['wait', '等待中'],
    flying: ['fly', '进行中'],
    settling: ['wait', '结算中'],
    crashed: ['boom', '已结束'],
  }[phase]
  return (
    <details
      className="odds-window"
      onToggle={(e) => set(e.currentTarget.open)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.currentTarget.open = false
          e.currentTarget.querySelector('summary')?.focus()
        }
      }}
    >
      <summary aria-label="实时下注">
        实时下注<span className={'phase-pill pill-' + tone}>{label}</span>
      </summary>
      {open && <Board />}
    </details>
  )
}
