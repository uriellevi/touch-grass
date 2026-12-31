// השמעה: המשרוקית נוצרת ב-Web Audio, והקריין הוא קול אנגלי של הדפדפן. בלי קובצי קול.
// רעש הקהל נמצא ב-crowd.js.
import { createCrowd } from './crowd.js'

// כל שריקה היא רשימה של [התחלה, אורך] בשניות
const WHISTLES = {
  kickoff: [[0, 0.65]],
  card: [[0, 0.18], [0.24, 0.4]],
  final: [[0, 0.25], [0.35, 0.25], [0.7, 0.8]],
}
// קצב הדיבור לפי מהירות המשחק, ועליו נוספת ההתלהבות
const SPEECH_RATE = { 1: 1, 2: 1.25, 4: 1.5 }

// energy מ-0 עד 1: ככל שהקריין נלהב יותר הוא מדבר מהר, גבוה וחזק יותר
const voiceStyle = (energy, speed) => ({
  rate: (SPEECH_RATE[speed] ?? 1) * (1 + energy * 0.3),
  pitch: 0.95 + energy * 0.5,
  volume: 0.7 + energy * 0.3,
})

const synth = window.speechSynthesis

// הקולות הטבעיים של Edge ו-Google נשמעים הרבה פחות מלאכותיים מהקולות הישנים של המערכת.
// בין קולות באותה איכות מעדיפים מבטא בריטי וקול של גבר, כמו שדרן כדורגל
function voiceScore({ name, lang }) {
  return (
    (/natural/i.test(name) ? 8 : /google|premium|enhanced|siri/i.test(name) ? 4 : 0) +
    (/^en[-_]GB/i.test(lang) ? 2 : 0) +
    (/\bmale|ryan|thomas|daniel|guy|christopher/i.test(name) ? 1 : 0)
  )
}

export function findVoice() {
  const english = (synth?.getVoices() ?? []).filter((v) => /^en([-_]|$)/i.test(v.lang))
  return english.sort((a, b) => voiceScore(b) - voiceScore(a))[0] ?? null
}

// בחלק מהדפדפנים רשימת הקולות נטענת רק אחרי שהעמוד עלה
export function onVoicesChanged(callback) {
  synth?.addEventListener?.('voiceschanged', callback)
  return () => synth?.removeEventListener?.('voiceschanged', callback)
}

function blow(ctx, out, start, length) {
  const envelope = ctx.createGain()
  envelope.gain.setValueAtTime(0, start)
  envelope.gain.linearRampToValueAtTime(0.16, start + 0.02)
  envelope.gain.setValueAtTime(0.16, start + length - 0.05)
  envelope.gain.linearRampToValueAtTime(0, start + length)
  envelope.connect(out)

  // הרטט המהיר הוא הכדורית שבתוך המשרוקית
  const trill = ctx.createOscillator()
  const depth = ctx.createGain()
  trill.frequency.value = 38
  depth.gain.value = 130
  trill.connect(depth)

  const tones = [2750, 2990].map((frequency) => {
    const tone = ctx.createOscillator()
    tone.type = 'triangle'
    tone.frequency.value = frequency
    depth.connect(tone.frequency)
    tone.connect(envelope)
    return tone
  })
  for (const node of [trill, ...tones]) {
    node.start(start)
    node.stop(start + length)
  }
}

export function createSound() {
  let ctx = null
  let whistleOut = null
  let setCrowdLevel = null
  let utterances = [] // נשמרים כאן, כי יש דפדפנים שמפסיקים לדבר אם האובייקט נמחק מהזיכרון

  // דפדפנים מרשים קול רק אחרי לחיצה בעמוד, ולכן קוראים לזה גם מתוך הלחיצה על "הפעל"
  function unlock() {
    if (!window.AudioContext) return
    ctx ??= new AudioContext()
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
  }

  function whistle(kind) {
    unlock()
    if (!ctx) return
    const context = ctx
    const asked = performance.now()
    const out = context.createGain()
    out.connect(context.destination)
    whistleOut = out
    context
      .resume()
      .then(() => {
        // הקול אושר מאוחר מדי, או שעצרו בינתיים
        if (performance.now() - asked > 400 || whistleOut !== out) return
        for (const [start, length] of WHISTLES[kind]) blow(context, out, context.currentTime + start, length)
      })
      .catch(() => {})
  }

  function speak(cue, speed) {
    const voice = findVoice()
    if (!voice) return
    const busy = synth.speaking || synth.pending
    if (cue.level !== 'event' && speed > 1) return
    if (cue.level === 'filler' && busy) return
    if (busy) synth.cancel() // אירוע חדש קודם למשפט הקודם, כדי שהקריין לא יפגר אחרי המשחק
    utterances = cue.parts.map(({ text, energy }) =>
      Object.assign(new SpeechSynthesisUtterance(text), { voice, lang: voice.lang, ...voiceStyle(energy, speed) }),
    )
    for (const utterance of utterances) synth.speak(utterance)
  }

  // level מ-0 (שקט) עד 1 (גול)
  function crowd(level) {
    if (ctx?.state !== 'running') return
    setCrowdLevel ??= createCrowd(ctx)
    setCrowdLevel(level)
  }

  function stop() {
    synth?.cancel()
    crowd(0)
    whistleOut?.disconnect()
    whistleOut = null
  }

  return {
    unlock,
    crowd,
    stop,
    play(cue, speed) {
      if (cue.whistle) whistle(cue.whistle)
      else speak(cue, speed)
    },
    close() {
      stop()
      ctx?.close().catch(() => {})
      ctx = null
      setCrowdLevel = null
    },
  }
}
