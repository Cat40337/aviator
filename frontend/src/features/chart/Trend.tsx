import { useLayoutEffect, useState, useRef, type PointerEvent } from 'react'
import { timeLabel, type Result } from '../../services/game'
import { axisTicks } from './ticks'

type Props = {
  rows: Result[]
  source: string
  limit: number
  log: boolean
  pinned: string | null
  pin: (id: string | null) => void
  setLimit: (n: number) => void
  setLog: (value: boolean) => void
  close: () => void
}
const format = (n: number) => n.toFixed(2) + 'x'
export function Trend({ rows, source, limit, log, pinned, pin, setLimit, setLog, close }: Props) {
  const plot = useRef<SVGSVGElement>(null)
  const [{ width, height }, size] = useState({ width: 320, height: 176 })
  const [hover, setHover] = useState<string | null>(null)
  useLayoutEffect(() => {
    const el = plot.current!
    const resize = () => size({ width: el.clientWidth, height: el.clientHeight })
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    resize()
    return () => observer.disconnect()
  }, [])
  const count = rows.length,
    last = count - 1
  const values = rows.map((r) => r.value)
  const high = Math.max(...values),
    low = Math.min(...values)
  const mean = Math.round(values.reduce((s, v) => s + Math.round(v * 100), 0) / count) / 100
  const ticks = axisTicks(high, log),
    ceiling = ticks[ticks.length - 1]
  const left = 7,
    right = width - 61,
    bottom = height - 27,
    top = 13
  const x = (i: number) => (last ? left + ((right - left) * i) / last : right)
  const y = (v: number) =>
    bottom - (bottom - top) * (log ? Math.log(v) / Math.log(ceiling) : (v - 1) / (ceiling - 1))
  const intervals = Math.min(last, Math.max(1, Math.floor((right - left) / 112)))
  const path = 'M' + values.map((v, i) => x(i) + ',' + y(v)).join('L')
  const cursor = rows.findIndex((r) => r.id === (hover ?? pinned))
  const index = cursor < 0 ? last : cursor
  const row = rows[index]
  const cx = x(index),
    cy = y(row.value)
  function select(i: number) {
    setHover(null)
    pin(rows[Math.max(0, Math.min(i, last))].id)
  }
  function inspect(e: PointerEvent<SVGSVGElement>) {
    const fraction = (e.clientX - e.currentTarget.getBoundingClientRect().left - left) / (right - left)
    const i = Math.max(0, Math.min(last, Math.round(fraction * last)))
    if (e.type === 'pointerdown' || e.buttons) select(i)
    else setHover(rows[i].id)
  }
  return (
    <section className="trend" id="trend" aria-labelledby="trend-heading">
      <div className="trend-toolbar">
        <h2 id="trend-heading">倍率走势</h2>
        <div className="trend-range" role="group" aria-label="最近局数">
          {[10, 30, 100].map((n) => (
            <button
              key={n}
              aria-pressed={limit === n}
              onClick={() => {
                setLimit(n)
                pin(null)
                setHover(null)
              }}
            >
              {n} 局
            </button>
          ))}
        </div>
        <button id="trend-close" aria-label="收起倍率走势" onClick={close}>
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            aria-hidden
          >
            <path d="M3 3l10 10M3 13L13 3" />
          </svg>
        </button>
      </div>
      <dl className="trend-stats">
        <div>
          <dt>{index === last ? '最新倍率' : timeLabel(row.at)}</dt>
          <dd id="trend-value">{format(row.value)}</dd>
        </div>
        <div>
          <dt>最高</dt>
          <dd>{format(high)}</dd>
        </div>
        <div>
          <dt>最低</dt>
          <dd>{format(low)}</dd>
        </div>
        <div>
          <dt>平均</dt>
          <dd>{format(mean)}</dd>
        </div>
      </dl>
      <svg
        ref={plot}
        id="trend-plot"
        role="slider"
        tabIndex={0}
        aria-label="历史倍率，左右方向键查看相邻结果"
        aria-valuemin={1}
        aria-valuemax={count}
        aria-valuenow={index + 1}
        aria-valuetext={timeLabel(row.at) + ' ' + format(row.value)}
        viewBox={`0 0 ${width} ${height}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          inspect(e)
        }}
        onPointerMove={inspect}
        onPointerLeave={() => setHover(null)}
        onKeyDown={(e) => {
          const keys: Record<string, number> = {
            ArrowLeft: index - 1,
            ArrowRight: index + 1,
            Home: 0,
            End: last,
          }
          if (Object.hasOwn(keys, e.key)) {
            e.preventDefault()
            select(keys[e.key])
            if (e.key === 'End') pin(null)
          }
        }}
      >
        <defs>
          <linearGradient id="trend-shade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#22d3ee" stopOpacity=".3" />
            <stop offset="1" stopColor="#22d3ee" stopOpacity=".015" />
          </linearGradient>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <path d={`M${left} ${y(v)}H${right}`} stroke="#293345" />
            {Math.abs(y(v) - cy) >= 17 && (
              <text x={width - 4} y={y(v) + 4} textAnchor="end">
                {Number(v.toFixed(2))}x
              </text>
            )}
          </g>
        ))}
        {Array.from({ length: intervals + 1 }, (_, i) => {
          const k = intervals ? Math.round((i * last) / intervals) : 0
          const label = rows[k].at
            ? timeLabel(rows[k].at)
            : i === intervals
              ? '最新'
              : i === 0
                ? '较早'
                : ''
          return (
            <g key={i}>
              <path d={`M${x(k)} ${top}V${bottom}`} stroke="#263042" strokeDasharray="3 4" />
              <text
                x={x(k)}
                y={height - 7}
                textAnchor={i === intervals ? 'end' : i === 0 ? 'start' : 'middle'}
              >
                {label}
              </text>
            </g>
          )
        })}
        {last > 0 ? (
          <>
            <path d={path + `V${bottom}H${left}Z`} fill="url(#trend-shade)" />
            <path d={path} fill="none" stroke="#22d3ee" strokeLinejoin="round" strokeWidth="2" />
            {count <= 30 &&
              rows.map((r, i) => (
                <circle
                  key={r.id}
                  cx={x(i)}
                  cy={y(r.value)}
                  r="2.5"
                  fill="#101827"
                  stroke="#65e6f6"
                  strokeWidth="1.4"
                />
              ))}
          </>
        ) : (
          <text
            x={(left + right) / 2}
            y={cy < bottom / 2 ? bottom * 0.75 : bottom * 0.3}
            textAnchor="middle"
          >
            下一局结束后显示连线
          </text>
        )}
        <path
          d={`M${left} ${cy}H${right} M${cx} ${top}V${bottom}`}
          stroke="#65deed"
          strokeDasharray="4 4"
          opacity=".65"
          fill="none"
        />
        <circle cx={cx} cy={cy} r="8" fill="#22d3ee" opacity=".2" />
        <circle cx={cx} cy={cy} r="4" fill="#22d3ee" stroke="#e0faff" strokeWidth="1.6" />
        <rect x={right + 7} y={cy - 10} width="54" height="20" rx="4" fill="#54e1f3" />
        <text className="trend-tag" x={right + 34} y={cy + 4} textAnchor="middle">
          {format(row.value)}
        </text>
      </svg>
      <div className="trend-footer">
        <span id="trend-source">
          {source} · {count} 局
        </span>
        <button aria-pressed={log} onClick={() => setLog(!log)}>
          对数刻度
        </button>
        <button
          onClick={() => {
            pin(null)
            setHover(null)
          }}
        >
          回到最新
        </button>
      </div>
    </section>
  )
}
