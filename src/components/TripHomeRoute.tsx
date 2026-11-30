import { activitiesByDay } from '../store'
import type { Trip } from '../types'

const WIDTH = 344
const HEIGHT = 166
const MIN_SPAN = 0.001

function clamp(value: number, low: number, high: number) {
  return Math.max(low, Math.min(high, value))
}

function previewPoints(trip: Trip) {
  let previousLongitude: number | undefined
  return trip.days.flatMap((day) => activitiesByDay(trip, day.id).flatMap((activity) => {
    const geo = activity.geo
    if (!geo || !Number.isFinite(geo.lat) || !Number.isFinite(geo.lng) || Math.abs(geo.lat) > 90 || Math.abs(geo.lng) > 180) return []
    const longitude = previousLongitude === undefined
      ? geo.lng
      : geo.lng + 360 * Math.round((previousLongitude - geo.lng) / 360)
    previousLongitude = longitude
    const lat = clamp(geo.lat, -85, 85) * Math.PI / 180
    return [{
      x: longitude,
      y: -Math.log(Math.tan(Math.PI / 4 + lat / 2)) * 180 / Math.PI,
      name: activity.title.trim() || activity.location?.trim() || '已定位地点',
      dayName: day.place.trim(),
      dayId: day.id,
    }]
  }))
}

export default function TripHomeRoute({ trip }: { trip: Trip }) {
  const points = previewPoints(trip)
  if (!points.length) return null

  const minX = Math.min(...points.map(({ x }) => x))
  const maxX = Math.max(...points.map(({ x }) => x))
  const minY = Math.min(...points.map(({ y }) => y))
  const maxY = Math.max(...points.map(({ y }) => y))
  const scale = Math.min((WIDTH - 76) / Math.max(maxX - minX, MIN_SPAN), (HEIGHT - 52) / Math.max(maxY - minY, MIN_SPAN))
  const centerX = (minX + maxX) / 2
  const centerY = (minY + maxY) / 2
  const gridUnit = 10 ** Math.round(Math.log10(36 / scale))
  const gridSpacing = gridUnit * scale
  const gridLines = (size: number, center: number) => {
    const offset = ((size / 2 - center * scale) % gridSpacing + gridSpacing) % gridSpacing
    return Array.from({ length: Math.ceil(size / gridSpacing) }, (_, index) => offset + index * gridSpacing).filter((line) => line < size)
  }
  const projected = points.map((point) => ({
    ...point,
    x: WIDTH / 2 + (point.x - centerX) * scale,
    y: HEIGHT / 2 + (point.y - centerY) * scale,
  }))
  const firstByDay = projected.filter((point, index) => index === 0 || point.dayId !== projected[index - 1].dayId)
  const useDayNames = firstByDay.length > 1
  let candidates = useDayNames ? firstByDay : projected
  if (useDayNames) {
    // A return to the starting area needs only one label, not a second stop on top of it.
    const usedNames = new Set<string>()
    candidates = candidates.filter(({ dayName }) => {
      if (!dayName || dayName === '待定') return true
      if (usedNames.has(dayName)) return false
      usedNames.add(dayName)
      return true
    })
  }
  if (candidates.length > 4) {
    const last = candidates.length - 1
    candidates = [candidates[0], candidates[Math.round(last / 3)], candidates[Math.round(last * 2 / 3)], candidates[last]]
  }
  const stops = candidates.filter((stop, index) =>
    candidates.slice(0, index).every((previous) => Math.hypot(stop.x - previous.x, stop.y - previous.y) >= 18),
  )
  const occupied: Array<{ x: number; y: number; width: number; height: number }> =
    stops.map(({ x, y }) => ({ x: x - 10, y: y - 10, width: 20, height: 20 }))
  const labeledStops = stops.map((stop) => {
    const name = useDayNames && stop.dayName && stop.dayName !== '待定' ? stop.dayName : stop.name
    const chars = Array.from(name)
    const label = chars.length > 7 ? chars.slice(0, 6).join('') + '…' : name
    const width = Array.from(label).reduce((sum, char) => sum + (/^[\x00-\x7f]$/.test(char) ? 8 : 13), 2)
    const { x, y } = stop
    const left = clamp(x - width / 2, 5, WIDTH - width - 5)
    const boxes = [
      { x: left, y: y - 27, width, height: 15 },
      { x: x + 13, y: y - 8, width, height: 15 },
      { x: left, y: y + 12, width, height: 15 },
      { x: x - width - 13, y: y - 8, width, height: 15 },
    ]
    const box = boxes.find((b) => b.x >= 4 && b.y >= 4 && b.x + b.width <= WIDTH - 4 && b.y + b.height <= HEIGHT - 4
      && occupied.every((o) => b.x + b.width + 2 <= o.x || o.x + o.width + 2 <= b.x || b.y + b.height + 2 <= o.y || o.y + o.height + 2 <= b.y),
    )
    if (box) occupied.push(box)
    return { ...stop, name, label, box }
  })
  const route = projected.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')

  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 text-[13px] font-medium text-text-muted">路线预览</figcaption>
      <svg
        role="img"
        aria-label={`按行程顺序连接已定位地点，仅作示意。代表地点：${labeledStops.map(({ name }) => name).join('、')}`}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="block w-full rounded-xl border border-[#c7dbe3] bg-linear-to-br from-[#f5f8f3] to-[#e8f1f5]"
      >
        <g stroke="#7698a5" strokeWidth={0.65} opacity={0.20} aria-hidden="true">
          {gridLines(WIDTH, centerX).map((x) => <line key={x} x1={x} x2={x} y1={0} y2={HEIGHT} />)}
          {gridLines(HEIGHT, centerY).map((y) => <line key={y} x1={0} x2={WIDTH} y1={y} y2={y} />)}
        </g>
        {points.length > 1 && (
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <polyline points={route} stroke="white" strokeWidth={7} />
            <polyline points={route} stroke="var(--color-action)" strokeWidth={3.2} />
          </g>
        )}
        {labeledStops.map(({ x, y, label, box }, index) => (
          <g key={index}>
            <circle cx={x} cy={y} r={index ? 7.2 : 7.6} fill={index ? 'var(--color-action)' : 'white'} stroke={index ? 'white' : 'var(--color-action)'} strokeWidth={index ? 1.8 : 2.4} />
            {index > 0 && <text x={x} y={y + 0.3} dominantBaseline="central" textAnchor="middle" fill="white" fontSize={9} fontWeight={700}>{index + 1}</text>}
            {box && <text x={box.x} y={box.y + box.height / 2} dominantBaseline="central" fill="var(--color-text)" stroke="white" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke" fontSize={12} fontWeight={600}>{label}</text>}
          </g>
        ))}
      </svg>
    </figure>
  )
}
