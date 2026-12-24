import { useEffect, useRef } from 'react'
import { useGame } from '../../stores/game'
import { startRenderer } from '../../engine/render'
import styles from './Stage.module.css'

export function Stage() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const number = useRef<HTMLDivElement>(null)
  const countdown = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const { phase, result } = useGame((s) => s.round)
  const connection = useGame((s) => s.connection)
  useEffect(
    () =>
      startRenderer(
        canvas.current!,
        number.current!,
        bar.current!,
        countdown.current!,
        () => useGame.getState().round,
      ),
    [],
  )
  const ready = connection === 'ready'
  const label =
    connection === 'connecting'
      ? '正在连接…'
      : connection === 'reconnecting'
        ? '连接中断，正在恢复…'
        : '服务暂不可用，正在重试…'
  return (
    <div id="canvas-wrapper" className={phase === 'crashed' ? 'screen-shake' : ''}>
      <canvas id="game-canvas" ref={canvas} aria-label="飞行轨迹" />
      <div id="mult-overlay">
        <div className="waiting-box" hidden={ready && phase !== 'waiting' && phase !== 'settling'}>
          <div className="waiting-title">
            {!ready ? label : phase === 'settling' ? '正在结算…' : 'Aviator · 等待下注'}
          </div>
          <div className={styles.countdown} hidden={!ready || phase !== 'waiting'}>
            <div className="progress-track">
              <div className="progress-fill" ref={bar} />
            </div>
            <div className="waiting-sub tabular" ref={countdown} />
          </div>
        </div>
        <div id="overlay-flying" hidden={!ready || phase !== 'flying'}>
          <div id="mult-display" className="multiplier-text tabular" ref={number} />
        </div>
        {ready && phase === 'crashed' && (
          <div className={styles.crash}>
            <div className="crash-label">已飞走!</div>
            <div className="multiplier-text tabular">{result?.toFixed(2)}x</div>
          </div>
        )}
      </div>
    </div>
  )
}
