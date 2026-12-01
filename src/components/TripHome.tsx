import { seedTrip } from '../data/seed'
import { useTripStore } from '../store'
import type { Trip } from '../types'
import { tripDateRange, tripPlannedDayCount } from '../utils/tripPresentation'
import { ChevronRightIcon, LogoIcon } from './Icons'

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

function representativeStops(trip: Trip) {
  const places = trip.days
    .map((day) => day.place.trim())
    .filter((place) => place && place !== '待定' && place !== '待定地点')
    .filter((place, index, all) => index === 0 || place !== all[index - 1])
  if (places.length <= 4) return places

  // Keep the start and finish (including a return to the starting city).
  const last = places.length - 1
  return [places[0], places[Math.round(last / 3)], places[Math.round(last * 2 / 3)], places[last]]
}

const mainActionClass = 'min-h-11 w-full rounded-xl bg-action px-5 py-2 text-[15px] font-semibold text-white transition-colors hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-action'
const secondaryActionClass = 'min-h-11 rounded-lg px-2.5 text-[13px] font-medium text-text-muted hover:text-accent hover:underline focus-visible:outline-2 focus-visible:outline-action'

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
  const plannedDays = recentTrip ? tripPlannedDayCount(recentTrip) : 0
  const stops = recentTrip && plannedDays ? representativeStops(recentTrip) : []

  return (
    <main className="h-full overflow-y-auto bg-[#fcfdfe] text-text">
        <div className="mx-auto grid min-h-full grid-rows-[auto_1fr] bg-[linear-gradient(180deg,#d4eafa_0%,#edf6fd_52%,#fcfdfe_100%)] px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,calc(env(safe-area-inset-bottom)+1.25rem))] md:px-12 md:pt-10 md:pb-16">
          <header className="mx-auto flex w-full max-w-[64rem] items-center gap-2.5">
            <LogoIcon size={32} />
            <span className="text-[17px] font-semibold tracking-tight">TripNote</span>
          </header>
          {recentTrip ? (
            <section aria-labelledby="trip-home-title" className="mx-auto mt-[clamp(2.5rem,12dvh,7rem)] w-full min-w-0 max-w-[30rem] self-start md:mt-8 md:max-w-[34rem] md:self-center">
              <h1 id="trip-home-title" className="mb-3.5 text-[16px] leading-snug font-medium">最近的旅行</h1>
              <button type="button" onClick={() => onContinue(recentTrip.id)} className="flex w-full items-center gap-3 rounded-[14px] border border-border bg-white px-4 py-3.5 text-left transition-colors hover:border-action/35 hover:bg-surface active:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-action md:px-5 md:py-4">
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] leading-snug font-semibold [overflow-wrap:anywhere] md:text-[18px]">{recentTrip.name}</span>
                  <span className="mt-1 block text-[13px] leading-5 text-text-muted">
                    <span className="inline-block">{tripDateRange(recentTrip, 'month-day')} · {recentTrip.days.length} 天</span>{' '}
                    <span className="inline-block">· {plannedDays ? `${plannedDays} 天已安排` : '还没安排行程'}</span>
                  </span>
                  {stops.length > 0 && (
                    <span className="mt-1 block truncate text-[13px] leading-5 text-text-muted" title={stops.join(' → ')}>
                      {stops.join(' → ')}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <span className="sr-only text-[13px] font-medium text-text-muted md:not-sr-only">继续规划</span>
                  <ChevronRightIcon size={16} aria-hidden="true" className="text-text-muted" />
                </span>
              </button>
              <div className="mt-3 flex flex-wrap justify-center gap-x-2">
                {example && <button type="button" onClick={() => onContinue(example.id)} className={secondaryActionClass}>示例行程</button>}
                <button type="button" onClick={onRestore} className={secondaryActionClass}>恢复备份</button>
              </div>
            </section>
          ) : (
          <section aria-labelledby="trip-home-title" className="mx-auto mt-[clamp(2.5rem,14dvh,8rem)] grid w-full min-w-0 max-w-[27rem] gap-y-6 self-start md:mt-8 md:max-w-[54rem] md:grid-cols-[minmax(0,.8fr)_minmax(0,1fr)] md:items-center md:gap-x-12 md:gap-y-5 md:self-center">
            <div className="min-w-0 md:col-start-1">
              <h1 id="trip-home-title" className="text-[24px] leading-snug font-semibold [overflow-wrap:anywhere] md:text-[28px]">
                开始一趟旅行
              </h1>
            </div>
            <button type="button" onClick={onStart} className={`${mainActionClass} md:col-start-1 md:max-w-64`}>
              开始规划
            </button>
            {example && (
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
              <button type="button" onClick={onRestore} className={secondaryActionClass}>
                恢复备份
              </button>
            </div>
          </section>
          )}
        </div>
    </main>
  )
}
