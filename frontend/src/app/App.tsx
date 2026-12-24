import { lazy, Suspense } from 'react'
import { Stage } from '../features/game/Stage'
import { History } from '../features/history/History'
import { Betting } from '../features/betting/Betting'
import { LiveBets } from '../features/live-bets/LiveBets'
import { BottomPanel } from '../features/ledger/BottomPanel'
import { Toasts } from '../components/Feedback'

const monitor =
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) &&
  new URLSearchParams(location.search).get('perf') !== '0'
const Performance = lazy(() => import('../features/performance/Performance'))
export function App() {
  return (
    <>
      <Toasts />
      <History>
        <div className="stage-column">
          <Stage />
          <LiveBets />
          <Betting />
        </div>
        <BottomPanel />
      </History>
      {monitor && (
        <Suspense fallback={null}>
          <Performance />
        </Suspense>
      )}
    </>
  )
}
