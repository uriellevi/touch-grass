// עמוד עצמאי לצפייה בסימולציה בזמן הפיתוח:
//   /simulation.html              משחק לדוגמה
//   /simulation.html?game=<id>    משחק אמיתי מהשרת
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import MatchSimulation from './MatchSimulation.jsx'
import demoGame from './demoGame.json'

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000'
const gameId = new URLSearchParams(window.location.search).get('game')

function SimulationPage() {
  const [game, setGame] = useState(gameId ? null : demoGame)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!gameId) return
    const controller = new AbortController()
    fetch(`${API_URL}/api/games/${encodeURIComponent(gameId)}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(res.status === 404 || res.status === 400 ? 'המשחק לא נמצא.' : 'השרת החזיר שגיאה.')
        return res.json()
      })
      .then(setGame)
      .catch((err) => {
        if (err.name === 'AbortError') return
        setError(err instanceof TypeError ? 'אין חיבור לשרת. בדקו שהוא דלוק.' : err.message)
      })
    return () => controller.abort()
  }, [])

  if (error) return <p className="sim-message" dir="rtl">{error}</p>
  if (!game) return <p className="sim-message" dir="rtl">טוען את המשחק…</p>
  return <MatchSimulation game={game} />
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SimulationPage />
  </StrictMode>,
)
