import { useEffect, useRef } from 'react'
import { useGame, type Notice } from '../stores/game'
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
export function ResetBalance({ onConfirm }: { onConfirm: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button
        type="button"
        className="btn-reset"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        重置余额与账单
      </button>
      <dialog
        ref={dialog}
        className="modal-card"
        role="alertdialog"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-desc"
        onCancel={(event) => event.stopPropagation()}
      >
        <div id="confirm-title" className="modal-title">
          确认重置余额与账单？
        </div>
        <div id="confirm-desc" className="modal-desc">
          此操作将清空所有本地保存的「我的资金变动记录」，并将余额恢复为 <strong>10,000.00</strong>。
        </div>
        <div className="modal-actions">
          <button className="modal-btn modal-cancel" onClick={() => dialog.current?.close()}>
            取消
          </button>
          <button
            className="modal-btn modal-confirm"
            onClick={() => {
              dialog.current?.close()
              onConfirm()
            }}
          >
            确认重置
          </button>
        </div>
      </dialog>
    </>
  )
}
