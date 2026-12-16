// Quick Plan: draws a simple, scaled floor plan from a walk-through list
// of doors — for sites that have no floor plan and no evacuation map.
//
// The plan is a straight corridor with rooms down each side. Walking the
// corridor left-to-right, "Left" doors are on the top side of the picture
// and "Right" doors on the bottom. Rooms are packed side by side in the
// order they were added, so the order you walk in is the order they appear.
//
// The result is an ordinary PNG, so it goes through the same upload path
// as any scanned plan and everything else (devices, scale, heat maps,
// PDF export, georeferencing) works on it unchanged. Drawn at a fixed
// scale, which the editor is told about, so measurements are real feet.

export const QUICK_PLAN_PX_PER_FT = 10

const MARGIN_FT = 6
const MIN_LENGTH_FT = 30
const FOOTER_FT = 6
const DOOR_FT = 3

const sumWidths = list => list.reduce((t, r) => t + (Number(r.widthFt) || 0), 0)

// Everything in feet, so the drawing and the preview agree.
export function planGeometry(spec) {
  const corridorW = Number(spec.corridorWidthFt) || 8
  const depth = Number(spec.roomDepthFt) || 14
  const left = spec.left || []
  const right = spec.right || []

  const lengthFt = Math.max(sumWidths(left), sumWidths(right), MIN_LENGTH_FT)
  const topDepth = left.length ? depth : 0
  const botDepth = right.length ? depth : 0
  const widthFt = lengthFt + MARGIN_FT * 2
  const heightFt = topDepth + corridorW + botDepth + MARGIN_FT * 2 + FOOTER_FT

  const corridor = { x: MARGIN_FT, y: MARGIN_FT + topDepth, w: lengthFt, h: corridorW }
  const rooms = []
  let x = MARGIN_FT
  left.forEach(r => {
    const w = Number(r.widthFt) || 0
    if (w > 0) rooms.push({ side: 'left', x, y: MARGIN_FT, w, h: depth, label: r.label })
    x += w
  })
  x = MARGIN_FT
  right.forEach(r => {
    const w = Number(r.widthFt) || 0
    if (w > 0) rooms.push({ side: 'right', x, y: MARGIN_FT + topDepth + corridorW, w, h: depth, label: r.label })
    x += w
  })
  return { widthFt, heightFt, corridor, rooms, lengthFt }
}

export function planPixelSize(spec) {
  const g = planGeometry(spec)
  return {
    width: Math.round(g.widthFt * QUICK_PLAN_PX_PER_FT),
    height: Math.round(g.heightFt * QUICK_PLAN_PX_PER_FT),
  }
}

// Draws the plan onto a canvas, resizing the canvas to fit.
export function drawQuickPlan(canvas, spec) {
  const S = QUICK_PLAN_PX_PER_FT
  const g = planGeometry(spec)
  const { width, height } = planPixelSize(spec)
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)

  const WALL = 4 // px — wall line weight

  // Corridor
  ctx.fillStyle = '#f3f2ee'
  ctx.fillRect(g.corridor.x * S, g.corridor.y * S, g.corridor.w * S, g.corridor.h * S)

  // Rooms
  g.rooms.forEach(r => {
    ctx.fillStyle = '#fbfbf9'
    ctx.fillRect(r.x * S, r.y * S, r.w * S, r.h * S)
  })

  // Walls
  ctx.strokeStyle = '#2b2b2b'
  ctx.lineWidth = WALL
  ctx.lineJoin = 'miter'
  ctx.strokeRect(g.corridor.x * S, g.corridor.y * S, g.corridor.w * S, g.corridor.h * S)
  g.rooms.forEach(r => ctx.strokeRect(r.x * S, r.y * S, r.w * S, r.h * S))

  // Doors: a gap in the wall facing the corridor plus a light swing arc.
  g.rooms.forEach(r => {
    const doorW = Math.min(DOOR_FT, r.w * 0.6) * S
    const cx = (r.x + r.w / 2) * S
    const wallY = (r.side === 'left' ? r.y + r.h : r.y) * S
    ctx.fillStyle = '#f3f2ee'
    ctx.fillRect(cx - doorW / 2, wallY - WALL, doorW, WALL * 2)
    // swing into the room
    const dir = r.side === 'left' ? -1 : 1
    ctx.strokeStyle = '#b9b8b0'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(cx - doorW / 2, wallY)
    ctx.lineTo(cx - doorW / 2, wallY + dir * doorW)
    ctx.arc(cx - doorW / 2, wallY, doorW, dir * Math.PI / 2, 0, dir > 0)
    ctx.stroke()
  })

  // Room labels
  ctx.fillStyle = '#1a1a18'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  g.rooms.forEach(r => {
    const text = String(r.label || '').trim()
    if (!text) return
    const maxPx = r.w * S - 10
    let size = 2.6 * S
    ctx.font = `600 ${size}px system-ui, -apple-system, Helvetica, Arial, sans-serif`
    const measured = ctx.measureText(text).width
    if (measured > maxPx) size = Math.max(1.2 * S, size * (maxPx / measured))
    ctx.font = `600 ${size}px system-ui, -apple-system, Helvetica, Arial, sans-serif`
    ctx.fillText(text, (r.x + r.w / 2) * S, (r.y + r.h * (r.side === 'left' ? 0.4 : 0.6)) * S, r.w * S - 6)
  })

  // Corridor caption
  ctx.fillStyle = '#b9b8b0'
  ctx.font = `500 ${1.5 * S}px system-ui, -apple-system, Helvetica, Arial, sans-serif`
  ctx.fillText('CORRIDOR', (g.corridor.x + g.corridor.w / 2) * S, (g.corridor.y + g.corridor.h / 2) * S)

  // Scale bar (10 ft) so the picture is readable on its own
  const barX = MARGIN_FT * S, barY = height - (FOOTER_FT / 2) * S
  ctx.strokeStyle = '#555'
  ctx.fillStyle = '#555'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(barX, barY); ctx.lineTo(barX + 10 * S, barY)
  ctx.moveTo(barX, barY - 5); ctx.lineTo(barX, barY + 5)
  ctx.moveTo(barX + 10 * S, barY - 5); ctx.lineTo(barX + 10 * S, barY + 5)
  ctx.stroke()
  ctx.textAlign = 'left'
  ctx.font = `500 ${1.4 * S}px system-ui, -apple-system, Helvetica, Arial, sans-serif`
  ctx.fillText('10 ft', barX + 10 * S + 10, barY)
  ctx.fillStyle = '#999'
  ctx.textAlign = 'right'
  ctx.fillText('Walk-through plan — layout is schematic', width - MARGIN_FT * S, barY)
}

export function quickPlanToFile(spec) {
  const canvas = document.createElement('canvas')
  drawQuickPlan(canvas, spec)
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) { reject(new Error('Could not create the plan image.')); return }
      resolve(new File([blob], 'quick-plan.png', { type: 'image/png' }))
    }, 'image/png')
  })
}

// "101" -> "103" when counting by 2, keeping zero-padding ("007" -> "009").
// Labels that don't end in a number are left alone ("Nurse Station").
export function nextLabel(label, step) {
  const m = String(label || '').match(/^(.*?)(\d+)$/)
  if (!m) return label
  const n = parseInt(m[2], 10) + step
  if (n < 0) return label
  return m[1] + String(n).padStart(m[2].length, '0')
}
