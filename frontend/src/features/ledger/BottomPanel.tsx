import { useGame } from '../../stores/game'
import { signed, tone } from './amount'

function RoundTable() {
  const rows = useGame((s) => s.summary.rows)
  const phase = useGame((s) => s.round.phase)
  return (
    <div id="tab-round-bets">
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

export function BottomPanel() {
  const players = useGame((s) => s.summary.players)
  const total = useGame((s) => s.summary.total)
  return (
    <section className="bottom-panel">
      <h2 className="round-heading tabular">
        本局全员下注 ({players}人 · 总池 {Math.round(total).toLocaleString()})
      </h2>
      <RoundTable />
    </section>
  )
}
