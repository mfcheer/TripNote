import { seedTrip } from '../data/seed'
import { useTripStore } from '../store'
import type { Trip } from '../types'
import { tripDateRange } from '../utils/tripPresentation'
import { ChevronRightIcon, LogoIcon } from './Icons'
import TripHomeRoute from './TripHomeRoute'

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
    <main className="h-full overflow-y-auto bg-[#fcfdfe] text-text">
        <div className="mx-auto grid min-h-full grid-rows-[auto_1fr] bg-[linear-gradient(180deg,#d4eafa_0%,#edf6fd_52%,#fcfdfe_100%)] px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,calc(env(safe-area-inset-bottom)+1.25rem))] md:px-12 md:pt-10 md:pb-16">
          <header className="mx-auto flex w-full max-w-[64rem] items-center gap-2.5">
            <LogoIcon size={32} />
            <span className="text-[17px] font-semibold tracking-tight">TripNote</span>
          </header>
          <section aria-labelledby="trip-home-title" className={`mx-auto grid w-full min-w-0 max-w-[27rem] self-start md:mt-8 md:max-w-[54rem] md:grid-cols-[minmax(0,.8fr)_minmax(0,1fr)] md:items-center md:gap-x-12 md:gap-y-5 md:self-center ${recentTrip ? 'mt-[clamp(2.5rem,12dvh,7rem)] gap-y-4' : 'mt-[clamp(2.5rem,14dvh,8rem)] gap-y-6'}`}>
            <div className="min-w-0 md:col-start-1">
              {recentTrip && <p className="mb-2 text-[13px] font-medium text-text-muted">最近的旅行</p>}
              <h1 id="trip-home-title" className="text-[24px] leading-snug font-semibold [overflow-wrap:anywhere] md:text-[28px]">
                {recentTrip?.name ?? '开始一趟旅行'}
              </h1>
              {recentTrip && <p className="mt-1.5 text-sm leading-relaxed text-text-muted">
                {tripDateRange(recentTrip)} · {recentTrip.days.length} 天
              </p>}
            </div>
            {recentTrip && (
              <div className="empty:hidden md:col-start-2 md:row-span-3 md:row-start-1">
                <TripHomeRoute trip={recentTrip} />
              </div>
            )}
            <button type="button" onClick={() => recentTrip ? onContinue(recentTrip.id) : onStart()} className="min-h-11 w-full rounded-xl bg-action px-5 py-2 text-[15px] font-semibold text-white transition-colors hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-action md:col-start-1 md:max-w-64">
              {recentTrip ? '继续规划' : '开始规划'}
            </button>
            {!recentTrip && example && (
              <div className="mt-4 min-w-0 md:col-start-2 md:row-span-3 md:row-start-1 md:mt-0">
                <p className="mb-3 text-[13px] font-medium text-text-muted">也可以先看示例</p>
                <button
                  type="button"
                  onClick={() => onContinue(example.id)}
                  className="flex w-full items-center gap-3.5 rounded-xl border border-border bg-white p-2.5 text-left transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                >
                  <img
                    src={`${import.meta.env.BASE_URL}trip-home-northeast-example.webp`}
                    alt=""
                    width={76}
                    height={76}
                    className="size-[76px] shrink-0 rounded-[10px] object-cover"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold [overflow-wrap:anywhere]">{example.name}</span>
                    <span className="mt-1 block text-[13px] text-text-muted">{example.days.length} 天</span>
                  </span>
                  <ChevronRightIcon size={17} aria-hidden="true" className="shrink-0 text-text-faint" />
                </button>
              </div>
            )}
            <div className="-mt-1 flex flex-wrap justify-center gap-x-2 md:col-start-1 md:-ml-2.5 md:justify-start">
              {recentTrip && example && <button type="button" onClick={() => onContinue(example.id)} className="min-h-11 rounded-lg px-2.5 text-[13px] font-medium text-text-muted hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-action">
                示例行程
              </button>}
              <button type="button" onClick={onRestore} className="min-h-11 rounded-lg px-2.5 text-[13px] font-medium text-text-muted hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-action">
                恢复备份
              </button>
            </div>
          </section>
        </div>
    </main>
  )
}
