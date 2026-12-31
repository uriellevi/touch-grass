// מה הקריין אומר (באנגלית) ומתי השופט שורק. רק טקסט וזמנים, בלי השמעה (ההשמעה ב-sound.js).
// בלי he/she, כי המגדר של השחקנים והשופטים לא ידוע.
import { MATCH_MINUTES } from './timing.js'
import { ballAt } from './motion.js'
import { toEnglish } from './names.js'

const AFTER_WHISTLE = 0.7 // הקריין מחכה שהשריקה תיגמר
const FINAL_WHISTLE = 1.6 // שריקת הסיום ארוכה יותר
const QUIET_GAP = 2 // משפט קישור פעם בכמה דקות שקטות
const LATE_MINUTE = 35

// כמה הקריין מתלהב, מ-0 (רגוע) עד 1 (צועק). sound.js הופך את זה למהירות, גובה ועוצמה
const ENERGY = {
  kickoff: 0.5,
  attack: 0.5,
  shot: 0.8,
  goal: 1,
  afterGoal: 0.6,
  yellow: 0.4,
  red: 0.85,
  injury: 0,
  substitution: 0.15,
  final: 0.8,
}
const DANGER = 0.45 // מרמה כזאת ומעלה הכדור קרוב לשער, והקריין עובר למשפטי מתח

// כדי להוסיף משפטים לקריין, מוסיפים אותם לרשימות האלה.
// n: שם השחקן, team: הקבוצה שלו, rival: היריבה
const LINES = {
  goal: [
    () => 'What a historic goal!',
    () => 'One thousand percent legal!',
    () => 'Oh, that is simply sensational!',
    () => 'The keeper had no chance!',
    () => 'You will be watching that one again tonight!',
    ({ team }) => `The ${team} fans are going wild!`,
    () => 'Ice cold in front of goal!',
  ],
  secondGoal: [({ n }) => `${n} has done it again!`, ({ n }) => `It's that name again, ${n}! Unstoppable!`],
  hatTrick: [({ n }) => `A hat-trick for ${n}! Take the match ball home!`],
  moreGoals: [({ n }) => `${n} again! This is getting ridiculous!`],
  equaliser: [() => 'We are level! Game on!', ({ team }) => `${team} are right back in it!`],
  lateGoal: [() => 'So late in the game! Absolute drama!', () => 'Would you believe it! At this stage of the match!'],
  attack: [
    ({ team }) => `Here come ${team}!`,
    ({ team }) => `${team} attack!`,
    ({ team }) => `Danger from ${team}!`,
  ],
  shot: [
    ({ n }) => `${n}! Shoots!`,
    ({ n }) => `${n} goes for goal!`,
    ({ n }) => `${n} hits it!`,
  ],
  yellow: [
    ({ n }) => `Yellow card for ${n}! No complaints there.`,
    ({ n }) => `That's a booking! ${n} was late, very late.`,
    ({ n }) => `Into the book goes ${n}! One thousand percent a yellow.`,
  ],
  red: [
    ({ n, team }) => `Red card! ${n} is off! Disaster for ${team}!`,
    ({ n }) => `It's a red! Off goes ${n}! Unbelievable scenes!`,
  ],
  secondYellow: [({ n }) => `And that's a second yellow! ${n} is off! What were you thinking?`],
  injury: [
    ({ n }) => `Oh no, ${n} is down. That does not look good.`,
    ({ n }) => `${n} is hurt. The whole ground has gone quiet.`,
  ],
  substitution: [
    ({ n, incoming, team }) => `Change for ${team}. ${incoming} replaces ${n}.`,
    ({ n, incoming }) => `Fresh legs! On comes ${incoming}, off goes ${n}.`,
  ],
  danger: [
    ({ n }) => `${n} is getting close!`,
    ({ n, team }) => `${team} pushing forward! ${n}!`,
    ({ n }) => `Look out, here's ${n}!`,
    ({ rival }) => `${rival} are under pressure here!`,
  ],
  quiet: [
    ({ n }) => `${n} on the ball.`,
    ({ n }) => `Lovely touch from ${n}!`,
    ({ score }) => `Still plenty to play for. ${score}.`,
    ({ n }) => `${n}, looking for options.`,
    ({ team }) => `Patient stuff from ${team}.`,
    ({ n }) => `Here's ${n}. Oh, I like that!`,
    ({ minute, score }) => `${minute} minutes gone. ${score}.`,
    () => 'You can feel the tension in the air!',
  ],
}

const NUMBERS = ['nil', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const inWords = (n) => NUMBERS[n] ?? String(n)
const other = (side) => (side === 'home' ? 'away' : 'home')
const upperFirst = (text) => text[0].toUpperCase() + text.slice(1)

// המספר של הקבוצה המובילה ראשון, כמו בשידור
function scoreText({ home, away }, teams) {
  if (home === away) return `${upperFirst(inWords(home))} ${home === 0 ? inWords(0) : 'all'}`
  const leader = home > away ? teams.home : teams.away
  return `${upperFirst(inWords(Math.max(home, away)))} ${inWords(Math.min(home, away))} to ${leader}`
}

// עובר על המשפטים לפי הסדר, כדי שלא יחזרו לפני שכולם נאמרו.
// ההתחלה תלויה במשחק, כדי שלא כל משחק יתחיל באותו משפט
function createPicker(seedText) {
  let seed = 0
  for (const c of seedText) seed = (seed * 31 + c.charCodeAt(0)) >>> 0
  const used = {}
  return (kind, data) => {
    const lines = LINES[kind]
    used[kind] = (used[kind] ?? seed) + 1
    return upperFirst(lines[used[kind] % lines.length](data))
  }
}

// מחזיר רשימה של { t, whistle } או { t, level, parts }.
// parts: משפטים שנאמרים ברצף, כל אחד עם { text, energy } משלו.
// level: event נאמר תמיד. buildup נאמר רק במהירות רגילה. filler גם מוותר אם הקריין באמצע משפט
export function buildCues(timeline, teamNames, gameId = '') {
  const cues = []
  const score = { home: 0, away: 0 }
  const goals = new Map() // כמה שערים כבש כל שחקן עד עכשיו
  const pick = createPicker(String(gameId))
  // הצבעים כמו ב-TEAM_COLORS
  const teams = { home: toEnglish(teamNames.home) ?? 'the blues', away: toEnglish(teamNames.away) ?? 'the whites' }
  const nameOf = (id) => {
    const player = timeline.byId.get(id)
    return toEnglish(player.name) ?? `number ${player.number}`
  }
  const whistle = (t, kind) => cues.push({ t, whistle: kind })
  const say = (t, energy, text) => cues.push({ t, level: 'event', parts: [{ text, energy }] })
  const fill = (t, energy, text) => cues.push({ t, level: 'filler', parts: [{ text, energy }] })
  let quiet = 0

  function quietMinute(segment, next) {
    quiet++
    if (segment.minute === MATCH_MINUTES / 2) {
      fill(segment.start + 0.1, 0.3, `Halfway through this one! ${scoreText(score, teams)}.`)
      quiet = 0
      return
    }
    // רק כשגם הדקה הבאה שקטה, כדי שיהיה זמן לסיים את המשפט
    if (quiet < QUIET_GAP || next?.kind !== 'quiet') return
    const touch = timeline.ball.find((b) => b.id && b.t >= segment.start && b.t < segment.end)
    if (!touch) return
    const { side } = timeline.byId.get(touch.id)
    // כמה הכדור קרוב לשער שאליו תוקפים: 0 באמצע המגרש, 1 ליד השער
    const { u } = ballAt(timeline, touch.t)
    const energy = Math.min(1, Math.max(0, ((side === 'home' ? u : 1 - u) - 0.5) / 0.4))
    const data = {
      n: nameOf(touch.id),
      team: teams[side],
      rival: teams[other(side)],
      minute: segment.minute,
      score: scoreText(score, teams),
    }
    fill(touch.t, energy, pick(energy >= DANGER ? 'danger' : 'quiet', data))
    quiet = 0
  }

  // התגובה לשער: קודם מה שמיוחד בו, ורק אם אין משהו כזה משפט כללי
  function goalReaction(event, minute, data) {
    const count = (goals.get(event.playerId) ?? 0) + 1
    goals.set(event.playerId, count)
    if (count === 3) return pick('hatTrick', data)
    if (count > 3) return pick('moreGoals', data)
    if (count === 2) return pick('secondGoal', data)
    if (score.home === score.away) return pick('equaliser', data)
    if (minute >= LATE_MINUTE) return pick('lateGoal', data)
    return pick('goal', data)
  }

  timeline.segments.forEach((segment, i) => {
    const { kind, reveal, event } = segment
    const data = event && {
      n: nameOf(event.playerId),
      team: teams[event.side],
      rival: teams[other(event.side)],
    }

    switch (kind) {
      case 'kickoff': {
        const referee = toEnglish(timeline.referee.name) ?? 'The referee'
        whistle(reveal, 'kickoff')
        say(reveal + AFTER_WHISTLE, ENERGY.kickoff, `${referee} gets us under way! ${upperFirst(teams.home)} against ${teams.away}. Here we go!`)
        break
      }
      case 'quiet':
        quietMinute(segment, timeline.segments[i + 1])
        break
      case 'goal': {
        score[event.side]++
        fill(segment.start + 0.05, ENERGY.attack, pick('attack', data))
        cues.push({ t: reveal - 2.1, level: 'buildup', parts: [{ text: pick('shot', data), energy: ENERGY.shot }] })
        const assist = event.relatedId ? ` Set up by ${nameOf(event.relatedId)}.` : ''
        // הבישול אחרון, כי הוא הכי פחות חשוב אם אירוע נוסף קוטע את המשפט
        cues.push({
          t: reveal,
          level: 'event',
          parts: [
            { text: `Goal! Goal! Goal! ${upperFirst(data.n)}!`, energy: ENERGY.goal },
            { text: goalReaction(event, segment.minute, data), energy: ENERGY.goal },
            { text: `${scoreText(score, teams)}!${assist}`, energy: ENERGY.afterGoal },
          ],
        })
        break
      }
      case 'yellow_card':
        whistle(reveal, 'card')
        say(reveal + AFTER_WHISTLE, ENERGY.yellow, pick('yellow', data))
        break
      case 'red_card':
        whistle(reveal, 'card')
        say(reveal + AFTER_WHISTLE, ENERGY.red, pick(segment.secondYellow ? 'secondYellow' : 'red', data))
        break
      case 'injury':
        say(reveal, ENERGY.injury, pick('injury', data))
        break
      case 'substitution':
        say(reveal, ENERGY.substitution, pick('substitution', { ...data, incoming: nameOf(event.relatedId) }))
        break
      case 'final': {
        const result =
          score.home === score.away
            ? `It finishes ${inWords(score.home)} ${score.home === 0 ? 'nil' : 'all'}. Nothing between them!`
            : `${scoreText(score, teams)}. What a match!`
        whistle(reveal, 'final')
        say(reveal + FINAL_WHISTLE, ENERGY.final, `And there's the final whistle! It's all over! ${result}`)
        break
      }
    }
  })
  return cues
}
