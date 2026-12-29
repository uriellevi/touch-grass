// הופך משחק שהסתיים (כמו שחוזר מ-GET /api/games/:id) ל"תסריט" מלא של הסימולציה:
// קטעי זמן, מי על המגרש, מסלול הכדור ותנועות מיוחדות.
// הכול מחושב מראש, ולכן אפשר לעצור, לקפוץ לכל נקודה ולקבל תמיד אותה תמונה.
//
// קואורדינטות: u לאורך המגרש (0 = השער של קבוצת הבית, 1 = השער של החוץ), v לרוחב.
import {
  EVENT_SECONDS,
  FINAL_SECONDS,
  KICKOFF_SECONDS,
  MATCH_MINUTES,
  QUIET_MINUTE_SECONDS,
} from './timing.js'
import { addTracks } from './motion.js'

const SIDES = ['home', 'away']
const LINE_DEPTH = { DEF: 0.21, MID: 0.4, FWD: 0.6 }
const CENTER = { u: 0.5, v: 0.5 }

const idOf = (ref) => (ref == null ? null : String(ref._id ?? ref))
const other = (side) => (side === 'home' ? 'away' : 'home')

// מחולל אקראי עם זרע, כדי שאותו משחק ייראה תמיד אותו דבר
function createRandom(seedText) {
  let h = 2166136261
  for (const c of seedText) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let x = Math.imul(h ^ (h >>> 15), 1 | h)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

// מחזיר הודעה אם אי אפשר להציג את המשחק, או null אם הכול תקין
export function findProblem(game) {
  if (game?.status !== 'finished') return 'המשחק עוד לא הסתיים, ולכן אין מה להציג.'
  const known = new Set()
  for (const side of SIDES) {
    const lineup = game.lineups?.[side]
    if (!lineup?.starters?.length) return 'אין הרכבים שמורים למשחק הזה.'
    for (const p of [...lineup.starters, ...(lineup.bench ?? [])]) {
      if (p?.name) known.add(idOf(p))
    }
  }
  const missing = (ref) => !known.has(idOf(ref))
  const broken =
    SIDES.some((side) => game.lineups[side].starters.some(missing)) ||
    (game.events ?? []).some(
      (e) =>
        !(e.type in EVENT_SECONDS) ||
        missing(e.playerId) ||
        (e.relatedPlayerId ? missing(e.relatedPlayerId) : e.type === 'substitution'),
    )
  return broken ? 'חלק משחקני המשחק כבר לא נמצאים במסד, ולכן אי אפשר להציג אותו.' : null
}

// מיקום הבסיס של כל משבצת בהרכב. משבצת 0 היא השוער
function buildFormation(starters, side) {
  const rows = { DEF: [], MID: [], FWD: [] }
  starters.slice(1).forEach((p, i) => (rows[p.position] ?? rows.MID).push(i + 1))

  const slots = [{ u: 0.035, v: 0.5 }]
  for (const [line, row] of Object.entries(rows)) {
    row.forEach((slot, i) => {
      slots[slot] = { u: LINE_DEPTH[line], v: (i + 1) / (row.length + 1) }
    })
  }
  return side === 'home' ? slots : slots.map(({ u, v }) => ({ u: 1 - u, v: 1 - v }))
}

export function buildTimeline(game) {
  const random = createRandom(idOf(game) ?? 'match')
  const between = (min, max) => min + random() * (max - min)
  const pick = (items) => items[Math.floor(random() * items.length)]

  const players = new Map()
  const formation = {}
  const onPitch = {} // מזהי השחקנים שעל המגרש, באותו סדר כמו במנוע
  const slotOf = new Map() // המשבצת האחרונה של כל שחקן

  for (const side of SIDES) {
    const { starters: list, bench = [] } = game.lineups[side]
    const keeper = list.find((p) => p.position === 'GK') ?? list[0]
    const starters = [keeper, ...list.filter((p) => p !== keeper)]
    formation[side] = buildFormation(starters, side)
    onPitch[side] = starters.map(idOf)

    ;[...starters, ...bench.filter(Boolean)].forEach((p, i) => {
      const id = idOf(p)
      const starting = i < starters.length
      players.set(id, {
        id,
        side,
        name: p.name,
        position: p.position,
        number: i + 1,
        phase: random() * 100,
        slots: starting ? [{ t: -Infinity, slot: i }] : [],
        enter: starting ? -Infinity : Infinity,
        exit: Infinity,
        moves: [],
      })
      if (starting) slotOf.set(id, i)
    })
  }

  const referee = { name: game.refereeId?.name ?? '', moves: [] }
  const segments = []
  const ball = [] // תחנות הכדור: אצל שחקן (id) או בנקודה (point)
  let now = 0
  let holder = null
  let possession = random() < 0.5 ? 'home' : 'away'

  const basePoint = (id) => formation[players.get(id).side][slotOf.get(id)]
  const attackDir = (side) => (side === 'home' ? 1 : -1)
  const outfield = (side, except = []) =>
    onPitch[side].filter((id) => slotOf.get(id) !== 0 && !except.includes(id))

  function ballToPlayer(t, id, flight = 0.45, focus = null) {
    const base = basePoint(id)
    const u = Math.min(0.9, Math.max(0.1, base.u + attackDir(players.get(id).side) * 0.12))
    ball.push({ t, id, flight, focus: focus ?? { u, v: base.v } })
    holder = id
    possession = players.get(id).side
  }
  function ballToPoint(t, point, flight = 0.4, focus = point) {
    ball.push({ t, point, flight, focus })
    holder = null
  }
  // מזיז שחקן (או שופט) לנקודה בין start ל-end, ואז מחזיר אותו לעמדה
  function move(target, start, end, point, { easeIn = 0.8, easeOut = 0.8, down = null } = {}) {
    target.moves.push({ start, end, point, easeIn, easeOut, down })
  }

  function leave(id, t) {
    const player = players.get(id)
    if (!onPitch[player.side].includes(id)) return
    onPitch[player.side] = onPitch[player.side].filter((x) => x !== id)
    player.exit = t
  }
  function setSlot(id, slot, t) {
    slotOf.set(id, slot)
    players.get(id).slots.push({ t, slot })
  }

  function passAround(start, duration) {
    const passes = Math.max(1, Math.round(duration / 0.75))
    for (let i = 0; i < passes; i++) {
      if (holder && random() < 0.2) possession = other(possession)
      const options = outfield(possession, [holder])
      const next = options.length ? pick(options) : onPitch[possession][0]
      if (next) ballToPlayer(start + ((i + 0.65) * duration) / passes, next)
    }
  }

  function playGoal(event, t, duration) {
    const { side } = event
    const dir = attackDir(side)
    const goalU = side === 'home' ? 1 : 0
    const v = between(0.38, 0.62)
    const shotFrom = { u: goalU - dir * 0.12, v }
    const assistFrom = { u: goalU - dir * 0.24, v: v < 0.5 ? 0.74 : 0.26 }
    const scorer = players.get(event.playerId)

    const starter = outfield(side, [event.playerId, event.relatedId])[0]
    if (starter) ballToPlayer(t + 0.9, starter)
    if (event.relatedId) {
      move(players.get(event.relatedId), t, t + 4.2, assistFrom, { easeIn: 0.6 })
      ballToPlayer(t + 1.9, event.relatedId, 0.5, assistFrom)
    }
    move(scorer, t, t + 4.3, shotFrom, { easeIn: 0.6 })
    ballToPlayer(t + 2.9, event.playerId, 0.5, shotFrom)

    const net = { u: goalU + dir * 0.018, v: 0.5 + (v < 0.5 ? 0.045 : -0.045) }
    ballToPoint(t + 4, net, 0.4, shotFrom)

    const keeper = onPitch[other(side)].find((id) => slotOf.get(id) === 0)
    if (keeper) {
      // השוער קופץ לצד הלא נכון
      const dive = { u: goalU - dir * 0.02, v: 1 - net.v }
      move(players.get(keeper), t + 3.55, t + 5.6, dive, { easeIn: 0.4, down: t + 3.9 })
    }

    const corner = { u: goalU - dir * 0.1, v: 0.87 }
    move(scorer, t + 4.1, t + duration - 0.4, corner, { easeIn: 1.5, easeOut: 1.1 })
    outfield(side, [event.playerId]).forEach((id, i) => {
      const angle = (i / 4) * Math.PI * 1.2 - 0.3
      const point = { u: corner.u - dir * 0.055 * Math.cos(angle), v: corner.v - 0.085 * Math.sin(angle) - 0.02 }
      move(players.get(id), t + 4.4 + i * 0.12, t + duration - 0.4, point, { easeIn: 1.8, easeOut: 1.1 })
    })

    ballToPoint(t + duration, CENTER, 1.1)
    possession = other(side) // הקבוצה שספגה פותחת מהאמצע
    return { reveal: t + 4, point: shotFrom }
  }

  // עבירה או פציעה קורית ליד העמדה של השחקן
  function incidentPoint(id) {
    const { u, v } = basePoint(id)
    return { u: Math.min(0.72, Math.max(0.28, u)), v: Math.min(0.75, Math.max(0.42, v)) }
  }

  let lastFoul = null
  function playCard(event, t, duration) {
    const offender = players.get(event.playerId)
    // אדום שבא מיד אחרי צהוב של אותו שחקן הוא על אותה עבירה
    const secondYellow =
      event.type === 'red_card' && lastFoul?.id === event.playerId && lastFoul.minute === event.minute
    const point = secondYellow ? lastFoul.point : incidentPoint(event.playerId)

    if (!secondYellow) {
      const victimId = pick(outfield(other(event.side)))
      if (victimId) {
        move(players.get(victimId), t, t + 3.4, point, { down: t + 0.9 })
        ballToPlayer(t + 0.6, victimId, 0.45, point)
      }
      ballToPoint(t + 1, { u: point.u + 0.03, v: point.v + 0.05 }, 0.3)
    }
    const reveal = t + (secondYellow ? 0.4 : 1.6)
    const end = t + duration
    move(offender, t, end, { u: point.u - 0.045, v: point.v }, { easeIn: secondYellow ? 0.1 : 0.9 })
    move(referee, t + (secondYellow ? 0 : 0.8), end, { u: point.u - 0.05, v: point.v - 0.12 }, {
      easeIn: secondYellow ? 0.1 : 0.7,
    })
    if (event.type === 'red_card') leave(event.playerId, t + duration - 2.6)

    lastFoul = { id: event.playerId, minute: event.minute, point }
    return { reveal, point, secondYellow }
  }

  function playInjury(event, t, duration) {
    const player = players.get(event.playerId)
    const point = incidentPoint(event.playerId)
    const exitAt = t + duration - 1.5
    move(player, t, t + duration, point, { down: t + 0.9 })
    ballToPlayer(t + 0.6, event.playerId, 0.45, point)
    ballToPoint(t + 1.1, { u: point.u + 0.06, v: 0.97 }, 0.5, point)
    move(referee, t + 0.9, t + duration, { u: point.u - 0.05, v: point.v - 0.1 })
    leave(event.playerId, exitAt)
    return { reveal: t + 1, point }
  }

  function playSubstitution(event, t) {
    const incoming = players.get(event.relatedId)
    ballToPoint(t + 0.5, { u: 0.62, v: 0.98 }, 0.5, { u: 0.55, v: 0.65 })
    leave(event.playerId, t + 0.9)

    let slot = slotOf.get(event.playerId)
    const noKeeper = !onPitch[event.side].some((id) => slotOf.get(id) === 0)
    if (noKeeper && incoming.position === 'GK') slot = 0 // שוער מחליף אחרי הרחקת השוער
    setSlot(event.relatedId, slot, -Infinity)
    onPitch[event.side].push(event.relatedId)
    incoming.enter = t + 2.2
    return { reveal: t + 0.6, point: { u: 0.5, v: 1 } }
  }

  // בלי שוער ובלי חילוף, השחקן הראשון ברשימה עובר לשער, כמו במנוע
  function ensureKeeper(side, t) {
    const team = onPitch[side]
    if (team.length && !team.some((id) => slotOf.get(id) === 0)) setSlot(team[0], 0, t)
  }

  function addSegment(kind, minute, duration, extra = {}) {
    segments.push({ kind, minute, start: now, end: now + duration, ...extra })
    now += duration
  }

  const homeId = idOf(game.homeTeam)
  const events = (game.events ?? []).map((e) => ({
    type: e.type,
    minute: e.minute,
    side: idOf(e.teamId) === homeId ? 'home' : 'away',
    playerId: idOf(e.playerId),
    relatedId: idOf(e.relatedPlayerId),
  }))

  ballToPoint(0, CENTER, 0)
  addSegment('kickoff', 0, KICKOFF_SECONDS, { reveal: 0.3, point: CENTER })

  for (let minute = 1; minute <= MATCH_MINUTES; minute++) {
    const inMinute = events.filter((e) => e.minute === minute)
    if (inMinute.length === 0) {
      passAround(now, QUIET_MINUTE_SECONDS)
      addSegment('quiet', minute, QUIET_MINUTE_SECONDS)
      continue
    }

    inMinute.forEach((event, i) => {
      const duration = EVENT_SECONDS[event.type]
      const play = {
        goal: playGoal,
        yellow_card: playCard,
        red_card: playCard,
        injury: playInjury,
        substitution: playSubstitution,
      }[event.type]
      const info = play(event, now, duration)
      addSegment(event.type, minute, duration, { event, ...info })

      const next = inMinute[i + 1]
      if (!(next?.type === 'substitution' && next.side === event.side)) ensureKeeper(event.side, now)
    })
  }

  ballToPoint(now + 0.6, CENTER, 0.6)
  addSegment('final', MATCH_MINUTES, FINAL_SECONDS, { reveal: now + 0.3, point: CENTER })

  const timeline = { segments, players: [...players.values()], byId: players, formation, ball, referee, duration: now }
  addTracks(timeline)
  return timeline
}

export function segmentAt(timeline, t) {
  return timeline.segments.find((s) => t < s.end) ?? timeline.segments.at(-1)
}

// האירועים שכבר נחשפו לצופה עד הזמן t
export function revealedAt(timeline, t) {
  return timeline.segments.filter((s) => s.event && t >= s.reveal)
}

export function scoreOf(revealed) {
  const score = { home: 0, away: 0 }
  for (const s of revealed) if (s.kind === 'goal') score[s.event.side]++
  return score
}
