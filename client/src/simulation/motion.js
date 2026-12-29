// מיקום השחקנים, השופט והכדור בכל רגע. פונקציות של הזמן בלבד, בלי מצב שמור.
const clamp = (x, min, max) => Math.min(max, Math.max(min, x))
const smooth = (x) => {
  const p = clamp(x, 0, 1)
  return p * p * (3 - 2 * p)
}
const lerp = (a, b, p) => ({ u: a.u + (b.u - a.u) * p, v: a.v + (b.v - a.v) * p })

const STEP = 0.05 // המסלולים מחושבים 20 פעם בשנייה
const MAX_SPEED = 15 // מטרים בשנייה. מהר ממציאות, כי 40 דקות נדחסות לשתי דקות
const LENGTH = 100
const WIDTH = 64
const touchline = (side) => ({ u: side === 'home' ? 0.46 : 0.54, v: 1.06 })

function stationIndex(ball, t) {
  let i = 0
  while (i + 1 < ball.length && ball[i + 1].t <= t) i++
  return i
}

// אזור המשחק הנוכחי. שתי הקבוצות זזות אחריו
function focusAt({ ball }, t) {
  const i = stationIndex(ball, t)
  const next = ball[i + 1]
  if (!next) return ball[i].focus
  return lerp(ball[i].focus, next.focus, smooth((t - ball[i].t) / (next.t - ball[i].t || 1)))
}

function applyMoves(position, moves, t) {
  let result = position
  for (const m of moves) {
    if (t <= m.start || t >= m.end) continue
    const weight = smooth((t - m.start) / m.easeIn) * smooth((m.end - t) / m.easeOut)
    result = lerp(result, m.point, weight)
  }
  return result
}

// לאן השחקן רוצה להגיע ברגע t
function playerTarget(timeline, player, t, focus) {
  if (t >= player.exit) return touchline(player.side)
  const slot = player.slots.findLast((s) => s.t <= t) ?? player.slots[0]
  const base = timeline.formation[player.side][slot.slot]
  const keeper = slot.slot === 0
  const wobble = keeper ? 0.004 : 0.014
  const position = {
    u: base.u + (focus.u - 0.5) * (keeper ? 0.05 : 0.42) + Math.sin(t * 1.1 + player.phase) * wobble,
    v: base.v + (focus.v - 0.5) * (keeper ? 0.12 : 0.3) + Math.cos(t * 0.9 + player.phase * 2) * wobble * 1.4,
  }
  return applyMoves({ u: clamp(position.u, 0.02, 0.98), v: clamp(position.v, 0.04, 0.96) }, player.moves, t)
}

function refereeTarget(referee, t, focus) {
  const position = {
    u: clamp(focus.u - 0.07 + Math.sin(t * 0.7) * 0.02, 0.05, 0.95),
    v: clamp(focus.v - 0.17 + Math.cos(t * 0.6) * 0.02, 0.06, 0.94),
  }
  return applyMoves(position, referee.moves, t)
}

// צעד אחד לכיוון המטרה, במהירות מוגבלת ועם האצה הדרגתית
function chase(runner, target) {
  let vx = (target.u - runner.u) * LENGTH * 4
  let vy = (target.v - runner.v) * WIDTH * 4
  const speed = Math.hypot(vx, vy)
  if (speed > MAX_SPEED) {
    vx *= MAX_SPEED / speed
    vy *= MAX_SPEED / speed
  }
  runner.vx += (vx - runner.vx) * 0.4
  runner.vy += (vy - runner.vy) * 0.4
  runner.u += (runner.vx * STEP) / LENGTH
  runner.v += (runner.vy * STEP) / WIDTH
}

// מחשב מראש את המסלול של כל שחקן ושל השופט, ומוסיף אותם ל-timeline
export function addTracks(timeline) {
  const { players, referee, duration } = timeline
  const focus = { ...focusAt(timeline, 0) }
  const steps = Math.ceil(duration / STEP) + 1
  const refRunner = { ...refereeTarget(referee, 0, focus), vx: 0, vy: 0 }
  referee.track = []
  for (const p of players) {
    p.track = [] // מתחיל ב-trackStart
    p.trackStart = Math.max(0, p.enter)
    p.gone = Infinity // הרגע שבו שחקן שיצא הגיע לקו
  }
  const runners = new Map()

  for (let i = 0; i <= steps; i++) {
    const t = i * STEP
    const wanted = focusAt(timeline, t)
    focus.u += (wanted.u - focus.u) * STEP * 3
    focus.v += (wanted.v - focus.v) * STEP * 3

    chase(refRunner, refereeTarget(referee, t, focus))
    referee.track.push({ u: refRunner.u, v: refRunner.v })

    for (const p of players) {
      if (t < p.enter || p.gone < t) continue
      const target = playerTarget(timeline, p, t, focus)
      if (!runners.has(p.id)) {
        const from = p.enter > 0 ? touchline(p.side) : target
        runners.set(p.id, { ...from, vx: 0, vy: 0 })
        p.trackStart = t
      }
      const runner = runners.get(p.id)
      chase(runner, target)
      p.track.push({ u: runner.u, v: runner.v })
      if (t > p.exit && runner.v > 1.035) p.gone = t
    }
  }
}

function sample(track, x) {
  const i = clamp(x, 0, track.length - 1)
  const low = Math.floor(i)
  return lerp(track[low], track[Math.min(low + 1, track.length - 1)], i - low)
}

export const playerPosition = (player, t) => sample(player.track, (t - player.trackStart) / STEP)
export const refereePosition = (referee, t) => sample(referee.track, t / STEP)
export const isVisible = (player, t) => t >= player.enter && t <= player.gone

export const isDown = (player, t) =>
  t < player.exit && player.moves.some((m) => m.down !== null && t >= m.down && t < m.end - m.easeOut)

function stationPosition(timeline, station, t) {
  if (station.point) return station.point
  const player = timeline.byId.get(station.id)
  const { u, v } = playerPosition(player, t)
  return { u: u + (player.side === 'home' ? 0.02 : -0.02), v: v + 0.012 } // לפני הרגליים
}

export function ballAt(timeline, t) {
  const { ball } = timeline
  const i = stationIndex(ball, t)
  const from = ball[i]
  const next = ball[i + 1]
  if (next) {
    const flight = Math.min(next.flight, next.t - from.t)
    const depart = next.t - flight
    if (flight > 0 && t > depart) {
      const p = (t - depart) / flight
      const position = lerp(
        stationPosition(timeline, from, depart),
        stationPosition(timeline, next, next.t),
        p,
      )
      return { ...position, height: Math.sin(p * Math.PI), holder: null }
    }
  }
  return { ...stationPosition(timeline, from, t), height: 0, holder: from.id ?? null }
}
