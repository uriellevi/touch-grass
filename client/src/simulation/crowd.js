// רעש הקהל. נוצר ב-Web Audio מרעש אקראי מסונן, בלי קובצי קול.
import { ballAt } from './motion.js'
import { segmentAt } from './timeline.js'

const MAX_VOLUME = 0.3 // נמוך יותר = הקריין ברור יותר
const LOOP_SECONDS = 6
const CALM = 0.15

const clamp = (x) => Math.min(1, Math.max(0, x))

// כמה הקהל רועש ברגע t, מ-0 עד 1
export function crowdLevel(timeline, t) {
  const { kind, reveal, end } = segmentAt(timeline, t)
  const since = t - reveal
  if (since >= 0) {
    if (kind === 'goal') return 1 - 0.6 * clamp((since - 2) / (end - reveal - 2)) // התפרצות, ואז דעיכה
    if (kind === 'final') return 0.85
    if (kind === 'kickoff') return 0.5
    if (kind === 'red_card') return 0.6
    if (kind === 'yellow_card') return 0.35
    if (kind === 'injury') return 0.05 // הקהל משתתק
    if (kind === 'substitution') return 0.2
  }
  const { u } = ballAt(timeline, t)
  const nearGoal = clamp((Math.abs(u - 0.5) - 0.1) / 0.3)
  // בהתקפה שנגמרת בגול הקהל קם על הרגליים
  return CALM + nearGoal * (kind === 'goal' ? 0.6 : 0.4)
}

function createNoise(ctx) {
  const rate = ctx.sampleRate
  const length = LOOP_SECONDS * rate
  const fade = rate / 2
  const raw = new Float32Array(length + fade)
  let low = 0
  for (let i = 0; i < raw.length; i++) {
    low = low * 0.9 + (Math.random() * 2 - 1) * 0.3
    raw[i] = low
  }
  const buffer = ctx.createBuffer(1, length, rate)
  const out = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    // הסוף מתמזג בהתחלה, כדי שלא יישמע "קליק" בכל סיבוב
    const p = Math.min(1, i / fade)
    const sample = p < 1 ? raw[i] * Math.sqrt(p) + raw[length + i] * Math.sqrt(1 - p) : raw[i]
    // גלים איטיים, כמו קהל אמיתי. מספר שלם של גלים בכל סיבוב
    const turn = (i / length) * Math.PI * 2
    out[i] = sample * (1 + 0.15 * Math.sin(turn * 3) + 0.12 * Math.sin(turn * 7 + 1))
  }
  return buffer
}

export function createCrowd(ctx) {
  const source = ctx.createBufferSource()
  source.buffer = createNoise(ctx)
  source.loop = true
  const volume = ctx.createGain()
  volume.gain.value = 0
  volume.connect(ctx.destination)

  // שני תחומי צליל שדומים לצעקות "אה" של הרבה אנשים יחד
  const filters = [[520, 0.8], [1150, 1.2]].map(([frequency, q]) => {
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = frequency
    filter.Q.value = q
    source.connect(filter).connect(volume)
    return { filter, frequency }
  })
  source.start()

  let current = 0
  return function setLevel(level) {
    if (level === current || (level > 0 && Math.abs(level - current) < 0.02)) return
    // מתלהב מהר, נרגע לאט, ונעצר כמעט מיד
    const seconds = level === 0 ? 0.1 : level > current ? 0.15 : 0.7
    current = level
    volume.gain.setTargetAtTime(level * MAX_VOLUME, ctx.currentTime, seconds)
    for (const { filter, frequency } of filters) {
      filter.frequency.setTargetAtTime(frequency * (0.85 + level * 0.4), ctx.currentTime, seconds)
    }
  }
}
