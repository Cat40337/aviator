import { useCallback, useEffect, useRef, useState } from 'react'
import { observeFrames } from '../../engine/frame'
import { formatAmount, statusOf, useService, type Slot } from '../../services/game'
import { notify, useGame } from '../../stores/game'
import { TakeoffGlow } from '../game/TakeoffGlow'
import css from './Betting.module.css'

const presets = [10, 50, 100, 500]

function Panel({ slot, shown, show }: { slot: Slot; shown: boolean; show: (value: boolean) => void }) {
  const service = useService()
  const [input, setInput] = useState(slot === 0 ? '100' : '50')
  const [target, setTarget] = useState(slot === 0 ? '2.00' : '5.00')
  const [autoBet, setAutoBet] = useState(false)
  const [autoCash, setAutoCash] = useState(false)
  const round = useGame((s) => s.round)
  const ready = useGame((s) => s.connection === 'ready')
  const pending = useGame((s) => s.pending[slot])
  const b = useGame((s) => s.slots[slot])
  const status = statusOf(round, b)
  const actionValue = useRef<HTMLSpanElement>(null)
  const lastRound = useRef('')
  const cashing = status === 'active'
  const cancel = status === 'queued'
  const paid = status === 'cashed' && round.phase === 'flying'
  const amount = Math.max(1, Math.floor(Number(input) || 1))
  const autoTarget = autoCash ? Number(target) : undefined
  const maxTarget = service.editTarget ? 1000 : 100
  function changeAutoCash(enabled: boolean, next: string) {
    setAutoCash(enabled)
    setTarget(next)
    const v = Number(next)
    service.editTarget?.(
      slot,
      enabled && v >= 1.01 && v <= maxTarget ? Math.round(v * 100) / 100 : undefined,
    )
  }
  const setAmount = (v: number) => setInput(String(Math.max(1, v)))
  const label = '下注 ' + (slot + 1)
  const place = useCallback(
    (automatic = false) => {
      if (!Number.isSafeInteger(amount) || amount > 1_000_000) {
        notify('请输入 1 至 1,000,000 的整数', 'warn')
        return
      }
      if (
        autoTarget !== undefined &&
        (!Number.isFinite(autoTarget) || autoTarget < 1.01 || autoTarget > maxTarget)
      ) {
        notify('自动兑现倍率应在 1.01x 和 ' + maxTarget.toFixed(2) + 'x 之间', 'warn')
        return
      }
      if (amount > (useGame.getState().balance ?? 0)) {
        if (automatic) setAutoBet(false)
        notify(automatic ? label + ' 余额不足，已关闭自动下注' : '余额不足！', 'error')
        return
      }
      service.send({
        kind: 'place',
        slot,
        roundId: round.bettingId,
        amount,
        target: autoTarget ? Math.round(autoTarget * 100) / 100 : undefined,
      })
    },
    [amount, autoTarget, label, round.bettingId, service, slot, maxTarget],
  )
  useEffect(() => {
    // Only a transition into a new waiting phase can trigger automatic placement.
    if (!ready) {
      lastRound.current = ''
      return
    }
    if (!round.id || lastRound.current === round.id) return
    const first = lastRound.current === ''
    lastRound.current = round.id
    if (round.phase === 'waiting' && !first && autoBet && !pending && !b && (slot === 0 || shown))
      place(true)
  }, [round, ready, autoBet, pending, b, slot, shown, place])
  useEffect(() => {
    if (!cashing || !b) return
    let last = ''
    return observeFrames((_, mult) => {
      const text = (b.amount * mult).toFixed(2)
      if (actionValue.current && text !== last) {
        actionValue.current.textContent = text
        last = text
      }
    })
  }, [cashing, b])
  function action() {
    if ((cashing || cancel) && b) {
      service.send({ kind: cashing ? 'cashout' : 'cancel', slot, roundId: b.roundId, betId: b.id })
    } else place()
  }
  const state = cashing ? 'cashout' : cancel ? 'cancel' : paid ? 'cashed' : 'bet'
  const visible = slot === 0 || shown
  const title = pending
    ? '处理中…'
    : cashing
      ? '兑现'
      : cancel
        ? '取消'
        : paid
          ? '已兑现'
          : round.phase === 'waiting'
            ? '下注'
            : '下局排队'
  const sub =
    paid && b?.cashed
      ? b.cashed.toFixed(2) + 'x (+' + formatAmount(b.amount * b.cashed) + ')'
      : formatAmount((cancel || cashing) && b ? b.amount : amount)
  const locked = !!pending || cashing || cancel
  const confirmed = !!b && !service.editTarget && (cashing || cancel)
  const toggle = () => {
    if (slot === 1 && locked) {
      notify('下注 2 尚未结算，请先取消或等待结算', 'warn')
      return
    }
    if (slot === 1) setAutoBet(false)
    show(slot === 0)
  }
  return (
    <div
      className={css['bet-panel']}
      data-panel={slot}
      hidden={!visible}
      id={slot ? 'second-panel' : 'first-panel'}
      role="group"
      aria-label={label}
      tabIndex={-1}
    >
      {visible && ready && round.phase === 'waiting' && (
        <TakeoffGlow start={round.start} className={css.panelGlow} />
      )}
      <div className={css['panel-header']}>
        {label}
        <button
          type="button"
          hidden={!slot && shown}
          id={slot ? 'remove-panel' : 'add-panel'}
          aria-controls="second-panel"
          aria-label={slot ? '收起下注 2' : '添加下注 2'}
          onClick={toggle}
          className={css['panel-toggle'] + (slot ? ' ' + css.collapse : '')}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden
          >
            <path d={slot ? 'M2 8H14' : 'M2 8H14 M8 2V14'} />
          </svg>
        </button>
      </div>
      <div className={css['panel-body']}>
        <div className={css['amount-col']}>
          <div className={css['stepper-row']}>
            <button className={css['step-btn']} onClick={() => setAmount(amount - 10)}>
              −
            </button>
            <input
              aria-label={label + ' 金额'}
              className={css['amount-input']}
              type="number"
              min="1"
              step="1"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onBlur={() => setAmount(amount)}
            />
            <button className={css['step-btn']} onClick={() => setAmount(amount + 10)}>
              +
            </button>
          </div>
          <div className={css['quick-grid']}>
            {presets.map((n) => (
              <button className={css['quick-btn']} key={n} onClick={() => setAmount(n)}>
                {n}
              </button>
            ))}
            <button className={css['quick-btn']} onClick={() => setAmount(amount + 100)}>
              +100
            </button>
          </div>
        </div>
        <div className={css['action-col']}>
          <button
            id={'action-btn-' + slot}
            className={css['action-btn'] + ' ' + css['btn-state-' + state]}
            disabled={!ready || !!pending || paid || round.phase === 'settling'}
            onClick={action}
          >
            <span className={css['action-title']}>{title}</span>
            <span key={state} ref={actionValue} className={css['action-sub'] + ' tabular'}>
              {sub}
            </span>
          </button>
        </div>
      </div>
      <div className={css['auto-row']}>
        <label className={css['switch-label']}>
          <input type="checkbox" checked={autoBet} onChange={(e) => setAutoBet(e.target.checked)} />{' '}
          自动下注（每局跟）
        </label>
        <div
          className={css['target-wrap']}
          title={service.editTarget ? '可调整自动兑现目标' : '自动兑现设置在下注时确认'}
        >
          <label className={css['switch-label']}>
            <input
              type="checkbox"
              checked={confirmed ? !!b?.target : autoCash}
              disabled={locked && !service.editTarget}
              onChange={(e) => changeAutoCash(e.target.checked, target)}
            />{' '}
            自动兑现
          </label>
          <input
            className={css['target-input']}
            aria-label={label + ' 自动兑现倍率'}
            type="number"
            step="0.01"
            min="1.01"
            max={maxTarget}
            disabled={locked && !service.editTarget}
            value={confirmed && b?.target ? b.target.toFixed(2) : target}
            onChange={(e) => changeAutoCash(autoCash, e.target.value)}
          />
          x
        </div>
      </div>
    </div>
  )
}
export function Betting() {
  const [shown, setShown] = useState(false)
  const active = useGame(
    (s) => !!s.slots[1] && !s.slots[1].cashed && statusOf(s.round, s.slots[1]) !== 'lost',
  )
  useEffect(() => {
    if (active) setShown(true)
  }, [active])
  function change(v: boolean) {
    setShown(v)
    requestAnimationFrame(() => {
      const target = document.getElementById(v ? 'second-panel' : 'add-panel')
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'nearest' })
    })
  }
  return (
    <div className={css['bet-panels-grid']}>
      <Panel slot={0} shown={shown} show={change} />
      <Panel slot={1} shown={shown} show={change} />
    </div>
  )
}
