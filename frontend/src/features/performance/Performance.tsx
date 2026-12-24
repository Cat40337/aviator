import { useLayoutEffect, useEffect, useRef, useState } from 'react'
import { mobileQuery, observeFrames } from '../../engine/frame'
import { useGame } from '../../stores/game'
import css from './Performance.module.css'
type BrowserPerf = Performance & {
  memory?: { usedJSHeapSize: number; totalJSHeapSize: number }
  measureUserAgentSpecificMemory?: () => Promise<{ bytes: number }>
}
const perf = performance as BrowserPerf
const mib = (n: number) => (n / 1048576).toFixed(1)
type Drag = { x: number; y: number; right: number; bottom: number; moved: boolean }
const canMeasure = window.crossOriginIsolated && !!perf.measureUserAgentSpecificMemory
export default function Performance() {
  const host = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const positioned = useRef(false)
  const [open, toggle] = useState(true)
  const [stats, setStats] = useState({
    fps: 0,
    counts: '',
    heap: '',
    used: '',
    buffer: '',
    line: '',
    age: '',
  })
  const [page, setPage] = useState('')
  const [error, setError] = useState(false)
  useEffect(() => {
    let failed = false,
      active = true,
      start = 0,
      drawn = 0,
      lastMeasured = 0,
      next = 0
    const samples: number[] = []
    const canvas = document.querySelector('canvas')!
    async function measure() {
      next = Infinity
      try {
        const value = await perf.measureUserAgentSpecificMemory!()
        if (!active) return
        lastMeasured = performance.now()
        setPage(mib(value.bytes) + ' MiB')
        failed = false
        setError(false)
      } catch {
        if (active) {
          failed = true
          setError(true)
        }
      } finally {
        next = performance.now() + 10000
      }
    }
    function sample(now: number, fps: number) {
      if (canMeasure && now >= next) void measure()
      const mem = perf.memory
      if (mem) {
        samples.push(mem.usedJSHeapSize)
        if (samples.length > 60) samples.shift()
      }
      const scale = 25 / Math.max(1, ...samples)
      const line = samples
        .map(
          (n, i) =>
            (i ? 'L' : 'M') +
            (((60 - samples.length + i) * 200) / 59).toFixed(1) +
            ' ' +
            (27 - n * scale).toFixed(1),
        )
        .join('')
      setStats({
        fps,
        line,
        buffer: mib(canvas.width * canvas.height * 4) + ' MiB',
        used: mem ? mib(mem.usedJSHeapSize) + ' MiB' : '',
        heap: mem ? mib(mem.usedJSHeapSize) + ' / ' + mib(mem.totalJSHeapSize) + ' MiB' : '浏览器不支持',
        counts: document.getElementsByTagName('*').length + ' / ' + useGame.getState().ledgerCount,
        age: lastMeasured
          ? '回收后采样 · ' + Math.max(0, Math.floor((now - lastMeasured) / 1000)) + ' 秒前'
          : canMeasure && !failed
            ? '等待回收'
            : '',
      })
    }
    const stop = observeFrames((now) => {
      if (document.hidden) return
      if (!start) {
        start = now
        return
      }
      drawn++
      if (now - start >= 1000) {
        sample(now, Math.round((drawn * 1000) / (now - start)))
        drawn = 0
        start = now
      }
    })
    const reset = () => {
      drawn = 0
      start = 0
    }
    const media = matchMedia(mobileQuery)
    media.addEventListener('change', reset)
    document.addEventListener('visibilitychange', reset)
    return () => {
      active = false
      stop()
      media.removeEventListener('change', reset)
      document.removeEventListener('visibilitychange', reset)
    }
  }, [])
  function move(right: number, bottom: number) {
    const el = host.current!
    el.style.right =
      Math.max(8, Math.min(document.documentElement.clientWidth - el.offsetWidth - 8, right)) + 'px'
    el.style.bottom = Math.max(8, Math.min(innerHeight - el.offsetHeight - 8, bottom)) + 'px'
  }
  useLayoutEffect(() => {
    const el = host.current!
    const panels = document.getElementById('first-panel')!.parentElement!
    function layout() {
      const r = el.getBoundingClientRect()
      if (positioned.current) {
        move(document.documentElement.clientWidth - r.right, innerHeight - r.bottom)
        return
      }
      // Prefer the lower right. Make room for both controls on shorter screens.
      const panel = panels.getBoundingClientRect()
      const bottom = innerHeight - 12
      const overlaps = r.left < panel.right && bottom - r.height < panel.bottom && bottom > panel.top
      if (open && overlaps) {
        toggle(false)
        return
      }
      el.style.bottom =
        overlaps && panel.top > r.height + 16 ? Math.ceil(innerHeight - panel.top + 8) + 'px' : ''
    }
    function onScroll() {
      if (!positioned.current) layout()
    }
    const observer = new ResizeObserver(layout)
    observer.observe(panels)
    observer.observe(document.querySelector('main')!)
    observer.observe(el)
    layout()
    window.addEventListener('resize', layout)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', layout)
      window.removeEventListener('scroll', onScroll)
    }
  }, [open])
  return (
    <div ref={host} className={css.host} id="local-performance">
      <button
        aria-expanded={open}
        title="点击展开或收起，拖动可移动"
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return
          const r = host.current!.getBoundingClientRect()
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            right: document.documentElement.clientWidth - r.right,
            bottom: innerHeight - r.bottom,
            moved: false,
          }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return
          const x = d.x - e.clientX,
            y = d.y - e.clientY
          if (!d.moved && Math.hypot(x, y) < 4) return
          d.moved = true
          positioned.current = true
          move(d.right + x, d.bottom + y)
        }}
        onClick={(e) => {
          if (e.detail && drag.current?.moved) return
          positioned.current = true
          toggle(!open)
        }}
      >
        <span className={css.summary}>
          {open
            ? '本地性能'
            : page
              ? '整页估算 ' + page
              : stats.used
                ? 'JS 堆 ' + stats.used
                : '本地性能'}
        </span>
        <span className={css.fps}>{stats.fps ? stats.fps + ' FPS' : ''}</span>
      </button>
      <div className={css.details} hidden={!open}>
        <div
          className={css.row + ' ' + css.total}
          title="浏览器回收时估算，不含完整的进程和显存开销，各项不能相加。"
        >
          <div>
            整页内存估算<span className={css.age}>{stats.age}</span>
          </div>
          <b className={css.page + (page ? '' : ' ' + css.pending)}>
            {page ||
              (error
                ? '暂时不可用'
                : canMeasure
                  ? '测量中…'
                  : window.crossOriginIsolated
                    ? '浏览器不支持'
                    : '需本地服务')}
          </b>
        </div>
        <div className={css.row}>
          JS 堆 · 已用 / 分配<b>{stats.heap}</b>
        </div>
        {stats.line && (
          <svg viewBox="0 0 200 28" role="img" aria-label="最近 60 次 JS 堆用量">
            <path d="M0 1H200 M0 14H200 M0 27H200" stroke="#253249" strokeDasharray="3 3" />
            <path
              d={stats.line + 'V28H' + stats.line.slice(1).split(' ')[0] + 'Z'}
              fill="currentColor"
              opacity=".09"
            />
            <path
              d={stats.line}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
        )}
        <div className={css.row}>
          画布单缓冲估算<b>{stats.buffer}</b>
        </div>
        <div className={css.row}>
          DOM 元素 / 账单条数<b>{stats.counts}</b>
        </div>
      </div>
    </div>
  )
}
