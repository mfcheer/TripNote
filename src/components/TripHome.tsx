import { seedTrip } from '../data/seed'
import { useTripStore } from '../store'
import type { Trip } from '../types'
import { tripDateRange } from '../utils/tripPresentation'
import { LogoIcon } from './Icons'

// A modified example is a personal trip; it must remain available as the resume target.
export const LAST_PERSONAL_TRIP_KEY = 'tripnote-last-personal-trip'

export function isOriginalExample(trip: Trip) {
  if (trip.id !== seedTrip.id || trip.name !== seedTrip.name) return false
  const stableJson = (value: Trip) => JSON.stringify(value, (_key, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]]))
      : item,
  )
  return stableJson(trip) === stableJson(seedTrip)
}

export default function TripHome({ onStart, onContinue, onRestore }: {
  onStart: () => void
  onContinue: (tripId: string) => void
  onRestore: () => void
}) {
  const trips = useTripStore((state) => state.trips)
  const activeTripId = useTripStore((state) => state.activeTripId)
  const example = trips.find(isOriginalExample)
  const userTrips = trips.filter((trip) => trip.id !== example?.id)
  const lastPersonalTripId = localStorage.getItem(LAST_PERSONAL_TRIP_KEY)
  const recentTrip = userTrips.find((trip) => trip.id === activeTripId)
    ?? userTrips.find((trip) => trip.id === lastPersonalTripId)
    ?? userTrips.at(-1)

  return (
    <main className="h-full overflow-y-auto bg-bg">
      <div className="mx-auto max-w-[32rem] px-[22px] pt-[max(2.875rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))] md:max-w-[66rem] md:px-10 md:pt-[clamp(3.5rem,12vh,8rem)]">
        <header className="flex items-center gap-2.5">
          <LogoIcon size={32} />
          <span className="text-[17px] font-semibold tracking-tight text-text">TripNote</span>
        </header>
        <section aria-labelledby="trip-home-title" className="mt-[27px] grid min-w-0 gap-[17px] md:mt-10 md:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] md:items-center md:gap-[clamp(2rem,5vw,4.5rem)]">
          <img
            src={`${import.meta.env.BASE_URL}trip-home-mountain.webp`}
            alt=""
            width={752}
            height={434}
            fetchPriority="high"
            className="aspect-[752/434] w-full rounded-[18px] object-cover md:rounded-[clamp(18px,3vw,28px)]"
          />
          <div className="min-w-0 px-0.5 md:px-0">
            <div className="min-w-0">
              <h1 id="trip-home-title" className="text-[20px] leading-snug font-semibold text-text [overflow-wrap:anywhere] md:text-2xl">
                {recentTrip?.name ?? '开始一趟旅行'}
              </h1>
              {recentTrip && <p className="mt-1.5 text-sm leading-relaxed text-text-muted">
                {tripDateRange(recentTrip)} · {recentTrip.days.length} 天
              </p>}
            </div>
            <button type="button" onClick={() => recentTrip ? onContinue(recentTrip.id) : onStart()} className="mt-[22px] min-h-11 w-full rounded-xl bg-action px-5 py-2 text-[15px] font-semibold text-white transition-colors hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
              {recentTrip ? '继续规划' : '开始规划'}
            </button>
            <div className="mt-1.5 -ml-1 flex flex-wrap gap-x-5">
              {example && <button type="button" onClick={() => onContinue(example.id)} className="min-h-11 rounded-lg px-1 text-[13px] font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">
                示例行程
              </button>}
              <button type="button" onClick={onRestore} className="min-h-11 rounded-lg px-1 text-[13px] font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">
                恢复备份
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}
