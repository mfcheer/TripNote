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
    <main className="h-full overflow-y-auto bg-bg text-text">
      <div className="relative isolate min-h-full">
        <picture className="pointer-events-none absolute inset-0 -z-20">
          <source
            media="(max-width: 767px) and (max-aspect-ratio: 4/5)"
            srcSet={`${import.meta.env.BASE_URL}trip-home-daylight-portrait.webp`}
          />
          <img
            src={`${import.meta.env.BASE_URL}trip-home-daylight.webp`}
            alt=""
            fetchPriority="high"
            className="h-full w-full object-cover object-[58%_center] md:object-center"
          />
        </picture>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(180deg,transparent_26%,color-mix(in_srgb,var(--color-bg)_58%,transparent)_47%,color-mix(in_srgb,var(--color-bg)_52%,transparent)_65%,transparent_88%)] md:bg-linear-to-r md:from-bg/80 md:via-bg/20 md:to-transparent" />
        <div className="mx-auto grid min-h-dvh max-w-[75rem] grid-rows-[auto_1fr] px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,calc(env(safe-area-inset-bottom)+1.25rem))] md:px-12 md:pt-10 md:pb-16">
          <header className="flex items-center gap-2.5">
            <LogoIcon size={32} />
            <span className="text-[17px] font-semibold tracking-tight">TripNote</span>
          </header>
          <section aria-labelledby="trip-home-title" className="mt-6 w-full min-w-0 max-w-[23rem] self-center md:mt-12">
            <h1 id="trip-home-title" className="text-[23px] leading-snug font-semibold [overflow-wrap:anywhere] md:text-[28px]">
              {recentTrip?.name ?? '开始一趟旅行'}
            </h1>
            {recentTrip && <p className="mt-1.5 text-sm leading-relaxed text-text-muted">
              {tripDateRange(recentTrip)} · {recentTrip.days.length} 天
            </p>}
            <button type="button" onClick={() => recentTrip ? onContinue(recentTrip.id) : onStart()} className="mt-5 min-h-11 w-full rounded-xl bg-action px-5 py-2 text-[15px] font-semibold text-white transition-colors hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-action md:max-w-64">
              {recentTrip ? '继续规划' : '开始规划'}
            </button>
            <div className="mt-1 flex flex-wrap justify-center gap-x-2 md:-ml-2.5 md:justify-start">
              {example && <button type="button" onClick={() => onContinue(example.id)} className="min-h-11 rounded-lg px-2.5 text-[13px] font-medium text-text-muted hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-action">
                示例行程
              </button>}
              <button type="button" onClick={onRestore} className="min-h-11 rounded-lg px-2.5 text-[13px] font-medium text-text-muted hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-action">
                恢复备份
              </button>
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}
