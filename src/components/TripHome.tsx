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
      <div className="mx-auto max-w-[860px] px-5 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))] md:px-8 md:pt-[clamp(4rem,18vh,12rem)]">
        <header className="flex items-center gap-2.5">
          <LogoIcon size={32} />
          <span className="text-base font-semibold tracking-tight text-text">TripNote</span>
        </header>
        <section aria-labelledby="trip-home-title" className="mt-9 grid gap-x-10 md:mt-12 md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] md:items-center">
          <img src={`${import.meta.env.BASE_URL}trip-home-route.webp`} alt="" width={768} height={218} className="mb-6 w-full md:col-start-2 md:row-span-2 md:row-start-1 md:mb-0" />
          <div className="flex min-w-0 flex-col gap-5 rounded-2xl border border-border/80 bg-white p-4 md:col-start-1 md:row-start-1 md:p-5">
            <div className="min-w-0">
              <h1 id="trip-home-title" className="break-words text-lg leading-snug font-semibold text-text md:text-xl">
                {recentTrip?.name ?? '开始一趟旅行'}
              </h1>
              {recentTrip && <p className="mt-1 text-[13px] leading-relaxed text-text-muted">
                {tripDateRange(recentTrip)} · {recentTrip.days.length} 天
              </p>}
            </div>
            <button type="button" onClick={() => recentTrip ? onContinue(recentTrip.id) : onStart()} className="min-h-11 shrink-0 rounded-xl bg-action px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
              {recentTrip ? '继续规划' : '开始规划'}
            </button>
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-x-4 md:col-start-1 md:row-start-2">
            {example && <button type="button" onClick={() => onContinue(example.id)} className="min-h-11 rounded-lg px-2 text-[13px] font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">
              示例行程
            </button>}
            <button type="button" onClick={onRestore} className="min-h-11 rounded-lg px-2 text-[13px] font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">
              恢复备份
            </button>
          </div>
        </section>
      </div>
    </main>
  )
}
