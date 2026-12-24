import { useEffect, useRef } from 'react'
import { useGame, type Notice } from '../stores/game'
import { useService } from '../services/game'
function Toast({ msg }: { msg: Notice }) {
  useEffect(() => {
    const timer = setTimeout(
      () => useGame.setState((s) => ({ notices: s.notices.filter((x) => x !== msg) })),
      2850,
    )
    return () => clearTimeout(timer)
  }, [msg])
  return <div className={'toast-msg toast-' + msg.tone}>{msg.text}</div>
}
export function Toasts() {
  const messages = useGame((s) => s.notices)
  return (
    <div id="toast-container" role="status">
      {messages.map((msg) => (
        <Toast key={msg.id} msg={msg} />
      ))}
    </div>
  )
}
export function Confirm({ close }: { close: () => void }) {
  const service = useService()
  const cancel = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    cancel.current?.focus()
  }, [])
  return (
    <div
      id="confirm-modal"
      className="open"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close()
      }}
    >
      <div className="modal-card">
        <div id="confirm-title" className="modal-title">
          确认重置余额与账单？
        </div>
        <div className="modal-desc">
          此操作将清空所有本地保存的「我的资金变动记录」，并将余额恢复为 <strong>10,000.00</strong>。
        </div>
        <div className="modal-actions">
          <button ref={cancel} className="modal-btn modal-cancel" onClick={close}>
            取消
          </button>
          <button
            className="modal-btn modal-confirm"
            onClick={() => {
              close()
              void service.reset?.()
            }}
          >
            确认重置
          </button>
        </div>
      </div>
    </div>
  )
}
