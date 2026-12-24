import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ServiceContext, type GameService } from './services/game'
import { App } from './app/App'
import './styles/base.css'
import './features/balance/header.css'
import './features/chart/trend.css'
import './features/game/scene.css'
import './features/live-bets/board.css'
import './features/ledger/ledger.css'
import './components/feedback.css'

const service: GameService =
  import.meta.env.MODE === 'demo'
    ? new (await import('./mocks/LocalGame')).LocalGame()
    : new (await import('./services/online/OnlineGame')).OnlineGame()
// The transport belongs to the application, outside React's development remount cycle.
const stop = service.start()
const root = createRoot(document.getElementById('root')!)
root.render(
  <StrictMode>
    <ServiceContext.Provider value={service}>
      <App />
    </ServiceContext.Provider>
  </StrictMode>,
)
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    stop()
    root.unmount()
  })
