import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { crowdLevel } from './crowd.js'
import { buildCues } from './narration.js'
import { drawFrame, getLayout, TEAM_COLORS } from './render.js'
import { createSound, findVoice, onVoicesChanged } from './sound.js'
import { buildTimeline, findProblem, revealedAt, scoreOf, segmentAt } from './timeline.js'
import './simulation.css'

const SPEEDS = [1, 2, 4]
const EVENT_NAMES = {
  goal: 'שער',
  yellow_card: 'כרטיס צהוב',
  red_card: 'כרטיס אדום',
  injury: 'פציעה',
  substitution: 'חילוף',
}

function describe(event, byId) {
  const name = byId.get(event.playerId).name
  const related = event.relatedId && byId.get(event.relatedId).name
  if (event.type === 'goal') return related ? `${name} (בישול: ${related})` : name
  if (event.type === 'substitution') return `נכנס ${related}, יוצא ${name}`
  return name
}

// game: משחק שהסתיים, במבנה של GET /api/games/:id
export default function MatchSimulation({ game }) {
  const problem = findProblem(game)
  if (problem) return <p className="sim-message">{problem}</p>
  return <Player key={game._id} game={game} />
}

function Player({ game }) {
  const timeline = useMemo(() => buildTimeline(game), [game])
  const cues = useMemo(
    () => buildCues(timeline, { home: game.homeTeam.name, away: game.awayTeam.name }, game._id),
    [game, timeline],
  )
  const [sound] = useState(createSound)
  const [soundOn, setSoundOn] = useState(true)
  const hasVoice = useSyncExternalStore(onVoicesChanged, () => findVoice() !== null)
  const canvasRef = useRef(null)
  const sliderRef = useRef(null)
  const timeRef = useRef(0)
  const drawRef = useRef(() => {})
  // לפני שלוחצים על משהו בעמוד הדפדפן חוסם קול, ולכן מחכים ללחיצה על "הפעל"
  const [playing, setPlaying] = useState(() => navigator.userActivation?.hasBeenActive ?? false)
  const [speed, setSpeed] = useState(1)
  // מה שמוצג מחוץ ל-canvas. מתעדכן רק כשהדקה או מספר האירועים משתנים
  const [view, setView] = useState({ minute: 0, shown: 0, ended: false })

  const revealed = timeline.segments.filter((s) => s.event).slice(0, view.shown)
  const score = scoreOf(revealed)
  const teams = { home: game.homeTeam.name, away: game.awayTeam.name }

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const total = scoreOf(timeline.segments.filter((s) => s.event))
    const info = {
      teamNames: { home: game.homeTeam.name, away: game.awayTeam.name },
      finalText: `${game.homeTeam.name} ${total.home}, ${game.awayTeam.name} ${total.away}`,
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    }
    let layout = null

    function draw() {
      if (!layout) return
      const t = timeRef.current
      drawFrame(ctx, layout, timeline, t, info)
      if (sliderRef.current) sliderRef.current.value = t

      const minute = segmentAt(timeline, t).minute
      const shown = revealedAt(timeline, t).length
      const ended = t >= timeline.duration
      setView((v) => (v.minute === minute && v.shown === shown && v.ended === ended ? v : { minute, shown, ended }))
    }
    drawRef.current = draw

    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width
      if (!width) return
      layout = getLayout(width)
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(layout.width * ratio)
      canvas.height = Math.round(layout.height * ratio)
      canvas.style.height = `${layout.height}px`
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      draw()
    })
    observer.observe(canvas.parentElement)
    return () => observer.disconnect()
  }, [game, timeline])

  useEffect(() => () => sound.close(), [sound])

  useEffect(() => {
    if (!playing) return
    if (soundOn) sound.unlock()
    let last = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      // הגבלה של הצעד, כדי שהמשחק לא יקפוץ אחרי חזרה מלשונית אחרת
      const step = Math.min(0.1, Math.max(0, (now - last) / 1000)) * speed
      last = now
      const before = timeRef.current
      timeRef.current = Math.min(timeline.duration, before + step)
      if (soundOn) {
        for (const cue of cues) {
          if (cue.t > before && cue.t <= timeRef.current) sound.play(cue, speed)
        }
        sound.crowd(crowdLevel(timeline, timeRef.current))
      }
      drawRef.current()
      if (timeRef.current >= timeline.duration) setPlaying(false)
      else frame = requestAnimationFrame(tick)
    })
    // בלשונית מוסתרת האנימציה נעצרת, אז גם הקהל צריך להשתתק
    const hush = () => document.hidden && sound.crowd(0)
    document.addEventListener('visibilitychange', hush)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', hush)
      sound.crowd(0)
    }
  }, [playing, speed, timeline, cues, sound, soundOn])

  function seek(t) {
    sound.stop()
    timeRef.current = t
    drawRef.current()
  }
  function togglePlay() {
    if (view.ended) seek(0)
    if (playing) sound.stop()
    else if (soundOn) sound.unlock()
    setPlaying(!playing)
  }
  function toggleSound() {
    if (soundOn) sound.stop()
    else sound.unlock()
    setSoundOn(!soundOn)
  }

  return (
    <section className="sim" dir="rtl" aria-label={`סימולציה: ${teams.home} נגד ${teams.away}`}>
      <header className="sim-score">
        <TeamName side="home" name={teams.home} />
        <div className="sim-result">
          <span className="sim-goals">{score.home}</span>
          <span className="sim-clock">דקה {view.minute}</span>
          <span className="sim-goals">{score.away}</span>
        </div>
        <TeamName side="away" name={teams.away} />
      </header>

      <div className="sim-pitch">
        <canvas ref={canvasRef} role="img" aria-label="מגרש המשחק. האירועים כתובים ברשימה שמתחת" />
      </div>

      <div className="sim-controls">
        <button type="button" className="sim-play" onClick={togglePlay}>
          {playing ? 'השהה' : view.ended ? 'הפעל שוב' : 'הפעל'}
        </button>
        <input
          ref={sliderRef}
          type="range"
          min="0"
          max={timeline.duration}
          step="0.1"
          defaultValue="0"
          aria-label="מיקום במשחק"
          aria-valuetext={`דקה ${view.minute}`}
          onChange={(e) => seek(Number(e.target.value))}
        />
        <button type="button" aria-pressed={soundOn} onClick={toggleSound}>
          קול
        </button>
        <div className="sim-speeds" role="group" aria-label="מהירות">
          {SPEEDS.map((s) => (
            <button key={s} type="button" aria-pressed={speed === s} onClick={() => setSpeed(s)}>
              <span dir="ltr">{s}×</span>
            </button>
          ))}
        </div>
      </div>

      {soundOn && !hasVoice && (
        <p className="sim-note">
          אין בדפדפן הזה קול באנגלית לקריין, ולכן יישמעו רק השריקות. אפשר לפתוח את העמוד ב־Chrome או ב־Edge.
        </p>
      )}

      <ol className="sim-events" aria-live="polite">
        {revealed.length === 0 && <li className="sim-empty">עוד לא היו אירועים</li>}
        {revealed.toReversed().map((s) => (
          <li key={s.start}>
            <span className="sim-minute">{s.minute}′</span>
            <TeamDot side={s.event.side} />
            <strong>{EVENT_NAMES[s.kind]}</strong>
            <span>{describe(s.event, timeline.byId)}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function TeamDot({ side }) {
  const { shirt, edge } = TEAM_COLORS[side]
  return <i className="sim-dot" style={{ background: shirt, borderColor: edge }} aria-hidden="true" />
}

function TeamName({ side, name }) {
  return (
    <h2 className={`sim-team sim-team-${side}`}>
      <TeamDot side={side} />
      {name}
    </h2>
  )
}
