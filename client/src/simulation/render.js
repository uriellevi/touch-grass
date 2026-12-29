// ציור הסימולציה על canvas. מצייר תמונה אחת לפי הזמן t.
import { ballAt, isDown, isVisible, playerPosition, refereePosition } from './motion.js'
import { segmentAt } from './timeline.js'

const LENGTH = 100
const WIDTH = 64
const MARGIN = { along: 6, near: 4, far: 8 } // far: הצד של הספסלים

export const TEAM_COLORS = {
  home: { shirt: '#2146d0', text: '#ffffff', edge: '#0d1f66' },
  away: { shirt: '#ffffff', text: '#1b2430', edge: '#5b6675' },
}
const FONT = "system-ui, 'Segoe UI', Roboto, sans-serif"

// במסך צר המגרש עומד, כדי שהשחקנים לא יהיו קטנים מדי
export function getLayout(width) {
  const portrait = width < 640
  const along = LENGTH + MARGIN.along * 2
  const across = WIDTH + MARGIN.near + MARGIN.far
  const scale = width / (portrait ? across : along)
  return { portrait, scale, width, height: scale * (portrait ? along : across) }
}

function createView(ctx, layout) {
  const { portrait, scale } = layout
  // מימין לשמאל: השער של קבוצת הבית בצד ימין (או למעלה, במגרש עומד)
  const project = ({ u, v }) => {
    const along = (MARGIN.along + (portrait ? u : 1 - u) * LENGTH) * scale
    const across = (MARGIN.near + v * WIDTH) * scale
    return portrait ? { x: across, y: along } : { x: along, y: across }
  }
  return { ctx, layout, scale, project, radius: Math.max(1.9 * scale, 9.5) }
}

function pitchRect({ ctx, project }, u0, v0, u1, v1) {
  const a = project({ u: u0, v: v0 })
  const b = project({ u: u1, v: v1 })
  ctx.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y))
}

function drawPitch(view) {
  const { ctx, layout, scale, project } = view
  ctx.fillStyle = '#2c6b3a'
  ctx.fillRect(0, 0, layout.width, layout.height)
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 ? '#3a8248' : '#357a43'
    ctx.beginPath()
    pitchRect(view, i / 10, 0, (i + 1) / 10, 1)
    ctx.fill()
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.8)'
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  ctx.lineWidth = Math.max(1.2, scale * 0.28)
  ctx.beginPath()
  pitchRect(view, 0, 0, 1, 1)
  pitchRect(view, 0, 0.24, 0.14, 0.76)
  pitchRect(view, 1, 0.24, 0.86, 0.76)
  const top = project({ u: 0.5, v: 0 })
  const bottom = project({ u: 0.5, v: 1 })
  ctx.moveTo(top.x, top.y)
  ctx.lineTo(bottom.x, bottom.y)
  ctx.stroke()

  const c = project({ u: 0.5, v: 0.5 })
  ctx.beginPath()
  ctx.arc(c.x, c.y, 8 * scale, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(c.x, c.y, 0.6 * scale, 0, Math.PI * 2)
  ctx.fill()

  for (const [line, back] of [[0, -0.032], [1, 1.032]]) {
    ctx.beginPath()
    pitchRect(view, line, 0.42, back, 0.58)
    ctx.fillStyle = 'rgba(255,255,255,0.22)'
    ctx.fill()
    ctx.stroke()
  }
}

function drawLabel({ ctx, layout, radius }, text, x, y) {
  ctx.font = `600 ${Math.max(11, radius * 0.72)}px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const width = ctx.measureText(text).width + 10
  const height = Math.max(16, radius * 1.05)
  const cx = Math.min(layout.width - width / 2 - 2, Math.max(width / 2 + 2, x))
  ctx.fillStyle = 'rgba(12,20,16,0.78)'
  ctx.beginPath()
  ctx.roundRect(cx - width / 2, y - height / 2, width, height, 4)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.fillText(text, cx, y + 0.5)
}

function drawFigure(view, position, previous, colors, { number = null, down = false, keeper = false, t }) {
  const { ctx, radius } = view
  const { x, y } = view.project(position)
  const before = view.project(previous)
  const speed = Math.hypot(x - before.x, y - before.y)
  const angle = speed > 0.05 ? Math.atan2(y - before.y, x - before.x) : Math.PI / 2

  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.beginPath()
  ctx.ellipse(x + radius * 0.2, y + radius * 0.35, radius * (down ? 1.5 : 1.05), radius * 0.9, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.save()
  ctx.translate(x, y)
  ctx.save()
  ctx.rotate(down ? 0 : angle)
  // רגליים: נעות קדימה ואחורה לפי המהירות
  const stride = down ? 0 : Math.sin(t * 13 + (number ?? 0)) * Math.min(1, speed / 2) * radius * 0.75
  ctx.fillStyle = '#18202b'
  for (const [dir, offset] of [[-1, stride], [1, -stride]]) {
    ctx.beginPath()
    ctx.ellipse(down ? radius * 1.2 : offset, dir * radius * 0.45, radius * 0.6, radius * 0.27, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, Math.PI * 2)
  ctx.fillStyle = colors.shirt
  ctx.fill()
  ctx.lineWidth = keeper ? radius * 0.3 : radius * 0.14
  ctx.strokeStyle = keeper ? '#f2a516' : colors.edge
  ctx.stroke()
  if (number !== null) {
    ctx.fillStyle = colors.text
    ctx.font = `700 ${radius * 1.05}px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(number), 0, radius * 0.06)
  }
  ctx.restore()
  return { x, y }
}

function drawBall({ ctx, project, radius }, ball) {
  const { x, y } = project(ball)
  const r = radius * 0.42
  const lift = ball.height * radius * 0.9
  ctx.fillStyle = 'rgba(0,0,0,0.3)'
  ctx.beginPath()
  ctx.ellipse(x + 1, y + 2, r, r * 0.75, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(x, y - lift, r, 0, Math.PI * 2)
  ctx.fillStyle = '#fffbe8'
  ctx.fill()
  ctx.lineWidth = Math.max(1.2, r * 0.25)
  ctx.strokeStyle = '#14181f'
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(x, y - lift, r * 0.35, 0, Math.PI * 2)
  ctx.fillStyle = '#14181f'
  ctx.fill()
}

const CARD_COLORS = { yellow_card: '#ffd21f', red_card: '#e0202f' }

function drawCard({ ctx }, x, y, height, color) {
  ctx.fillStyle = color
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.roundRect(x - height * 0.35, y - height / 2, height * 0.7, height, height * 0.1)
  ctx.fill()
  ctx.stroke()
}

function drawConfetti({ ctx, layout, radius }, age, colors) {
  ctx.save()
  ctx.globalAlpha = Math.max(0, Math.min(1, (4 - age) / 1.2))
  for (let i = 0; i < 70; i++) {
    const seed = Math.abs(Math.sin(i * 91.7) * 43758.5) % 1
    const x = ((i * 0.618) % 1) * layout.width + Math.sin(age * 2 + i) * radius
    const y = (age * 0.34 - seed * 0.9) * layout.height
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(age * 3 + i)
    ctx.fillStyle = [colors.shirt, '#ffd21f', '#ffffff'][i % 3]
    ctx.fillRect(-radius * 0.25, -radius * 0.14, radius * 0.5, radius * 0.28)
    ctx.restore()
  }
  ctx.restore()
}

// הטקסט של כרזת האירוע
function bannerText(segment, timeline, info) {
  const name = (id) => timeline.byId.get(id)?.name ?? ''
  const { event } = segment
  switch (segment.kind) {
    case 'kickoff':
      return { title: 'שריקת פתיחה', lines: timeline.referee.name ? [`שופט: ${timeline.referee.name}`] : [] }
    case 'final':
      return { title: 'סיום המשחק', lines: [info.finalText] }
    case 'goal':
      return {
        title: 'שער!',
        lines: [name(event.playerId), ...(event.relatedId ? [`בישול: ${name(event.relatedId)}`] : [])],
      }
    case 'yellow_card':
      return { title: 'כרטיס צהוב', lines: [name(event.playerId)] }
    case 'red_card':
      return { title: segment.secondYellow ? 'צהוב שני, אדום' : 'כרטיס אדום', lines: [name(event.playerId)] }
    case 'injury':
      return { title: 'פציעה', lines: [name(event.playerId)] }
    case 'substitution':
      return { title: 'חילוף', lines: [`נכנס: ${name(event.relatedId)}`, `יוצא: ${name(event.playerId)}`] }
    default:
      return null
  }
}

function drawBanner(view, segment, timeline, info, t) {
  const age = t - segment.reveal
  const text = bannerText(segment, timeline, info)
  if (!text || age < 0) return
  const { ctx, layout } = view

  const goal = segment.kind === 'goal'
  const size = Math.max(14, Math.min(22, layout.width / 44))
  const titleSize = size * (goal ? 2 : 1.35)
  ctx.save()
  ctx.direction = 'rtl'
  ctx.font = `800 ${titleSize}px ${FONT}`
  const titleWidth = ctx.measureText(text.title).width
  ctx.font = `500 ${size}px ${FONT}`
  const team = segment.event ? info.teamNames[segment.event.side] : null
  const lines = team ? [...text.lines, team] : text.lines
  const textWidth = Math.max(titleWidth, ...lines.map((l) => ctx.measureText(l).width))
  const width = Math.min(layout.width - 16, textWidth + size * 3.4)
  const height = titleSize * 1.25 + lines.length * size * 1.4 + size * 1.1

  // הכרזה בצד הרחוק מהאירוע, כדי לא להסתיר אותו
  const atBottom = layout.portrait && segment.point.u < 0.5
  const enter = Math.min(1, age / 0.25)
  const x = (layout.width - width) / 2
  const y = atBottom ? layout.height - height - 12 : 12
  ctx.globalAlpha = Math.max(0, Math.min(enter, (segment.end - t) / 0.3))
  ctx.translate(0, (1 - enter) * (atBottom ? 14 : -14))

  ctx.fillStyle = 'rgba(12,20,16,0.88)'
  ctx.beginPath()
  ctx.roundRect(x, y, width, height, 8)
  ctx.fill()
  if (segment.event) {
    const c = TEAM_COLORS[segment.event.side]
    ctx.fillStyle = c.shirt
    ctx.strokeStyle = c.edge
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(x + width - size * 0.95, y + height / 2, size * 0.42, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  if (CARD_COLORS[segment.kind]) {
    drawCard(view, x + size * 0.95, y + height / 2, size * 1.5, CARD_COLORS[segment.kind])
  }

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const cx = layout.width / 2
  let ty = y + size * 0.5 + titleSize * 0.65
  ctx.fillStyle = goal ? '#ffd21f' : '#fff'
  ctx.font = `800 ${titleSize}px ${FONT}`
  ctx.fillText(text.title, cx, ty, width - size * 3)
  ty += titleSize * 0.65 + size * 0.7
  lines.forEach((line, i) => {
    const isTeam = team && i === lines.length - 1
    ctx.fillStyle = isTeam ? '#b9c7bd' : '#fff'
    ctx.font = `${isTeam ? 400 : 600} ${isTeam ? size * 0.85 : size}px ${FONT}`
    ctx.fillText(line, cx, ty, width - size * 3)
    ty += size * 1.4
  })
  ctx.restore()
}

export function drawFrame(ctx, layout, timeline, t, info) {
  const view = createView(ctx, layout)
  const segment = segmentAt(timeline, t)
  const revealed = segment.event && t >= segment.reveal
  const ball = ballAt(timeline, t)

  drawPitch(view)

  const ref = refereePosition(timeline.referee, t)
  const refSpot = drawFigure(
    view, ref, refereePosition(timeline.referee, t - 0.05),
    { shirt: '#14181f', text: '#fff', edge: '#d8ff3e' }, { t },
  )

  const labels = []
  for (const player of timeline.players) {
    if (!isVisible(player, t)) continue
    const slot = player.slots.findLast((s) => s.t <= t) ?? player.slots[0]
    const down = isDown(player, t)
    const spot = drawFigure(
      view, playerPosition(player, t), playerPosition(player, t - 0.05),
      TEAM_COLORS[player.side], { number: player.number, down, keeper: slot.slot === 0, t },
    )
    const inEvent = revealed && [segment.event.playerId, segment.event.relatedId].includes(player.id)
    if (inEvent || ball.holder === player.id) labels.push([player.name, spot])
    if (inEvent && down && segment.kind === 'injury') {
      const s = view.radius * 0.42
      const y = spot.y - view.radius * 1.9
      ctx.fillStyle = '#fff'
      ctx.fillRect(spot.x - s * 2, y - s * 2, s * 4, s * 4)
      ctx.fillStyle = '#e0202f'
      ctx.fillRect(spot.x - s * 0.5, y - s * 1.5, s, s * 3)
      ctx.fillRect(spot.x - s * 1.5, y - s * 0.5, s * 3, s)
    }
  }

  drawBall(view, ball)
  ctx.direction = 'rtl'
  for (const [name, spot] of labels) drawLabel(view, name, spot.x, spot.y + view.radius * 1.85)

  if (revealed && CARD_COLORS[segment.kind]) {
    drawCard(view, refSpot.x + view.radius, refSpot.y - view.radius * 1.5, view.radius * 1.9, CARD_COLORS[segment.kind])
  }
  if (revealed && segment.kind === 'goal' && !info.reducedMotion && t - segment.reveal < 4) {
    drawConfetti(view, t - segment.reveal, TEAM_COLORS[segment.event.side])
  }
  drawBanner(view, segment, timeline, info, t)
}
