import type { Trip } from '../types'

function displayDate(value?: string, format: 'compact' | 'month-day' = 'compact') {
  const match = value?.match(/^\d{4}-(\d{2})-(\d{2})$/)
  if (!match) return value && value !== '待定' ? value : ''
  const month = Number(match[1])
  const day = Number(match[2])
  return format === 'month-day' ? `${month}月${day}日` : `${month}.${day}`
}

export function tripDateRange(trip: Trip, format: 'compact' | 'month-day' = 'compact') {
  const start = displayDate(trip.days[0]?.date, format)
  const end = displayDate(trip.days.at(-1)?.date, format)
  if (start && end && start !== end) return format === 'month-day' ? `${start}–${end}` : `${start} — ${end}`
  return start || end || '日期待定'
}

export function tripPlanningProgress(trip: Trip) {
  if (!trip.days.length) return 0
  return Math.round(tripPlannedDayCount(trip) / trip.days.length * 100)
}

export function tripPlannedDayCount(trip: Trip) {
  const scheduledDayIds = new Set(trip.activities.map((activity) => activity.dayId))
  return trip.days.filter((day) => scheduledDayIds.has(day.id)).length
}

export function tripTagline(trip: Trip) {
  const places = trip.days.map((day) => (day.place || '').trim()).filter((place) => place && place !== '待定')
  if (places.length >= 3 && places[0] === places.at(-1) && places.some((place) => place !== places[0])) {
    return `${places[0]}起止环线`
  }
  const unique = places.filter((place, index) => places.indexOf(place) === index)
  if (unique.length >= 2) return `从 ${unique[0]} 到 ${unique.at(-1)}`
  return unique[0] ? `${unique[0]}，慢慢展开` : `${trip.searchRegion || '下一站'}，从想去开始`
}
