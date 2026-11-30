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
      <div className="mx-auto flex min-h-full max-w-[744px] flex-col px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))] sm:px-8 sm:pt-[clamp(3rem,18vh,12rem)]">
        <header className="flex items-center gap-2.5">
          <LogoIcon size={34} />
          <span className="text-lg font-semibold tracking-tight text-text">TripNote</span>
        </header>
        <section aria-labelledby="trip-home-title" className="mt-14 sm:mt-16">
          <h1 id="trip-home-title" className="text-[28px] leading-[1.24] font-semibold tracking-[-0.035em] text-text sm:text-[clamp(28px,4vw,38px)]">
            把想去的地方，<br className="sm:hidden" />排成一趟旅行。
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-text-muted sm:text-[15px]">
            收藏地点、安排每天的行程，在地图上看清路线。
          </p>
          <div className="mt-7 flex flex-col gap-4 rounded-2xl border border-border/80 bg-white p-4 sm:mt-8 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="min-w-0">
              {recentTrip && <p className="text-xs text-text-muted">上次的旅行</p>}
              <h2 className={`break-words text-[17px] leading-snug font-semibold text-text sm:text-lg ${recentTrip ? 'mt-1' : ''}`}>
                {recentTrip?.name ?? '创建第一趟旅行'}
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-text-muted">
                {recentTrip ? `${tripDateRange(recentTrip)} · ${recentTrip.days.length} 天` : '选一个目的地，开始记录想去的地方。'}
              </p>
            </div>
            <button type="button" onClick={() => recentTrip ? onContinue(recentTrip.id) : onStart()} className="min-h-11 shrink-0 rounded-xl bg-action px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
              {recentTrip ? '继续规划' : '开始规划'}
            </button>
          </div>
          {example && (
            <div className="mt-2 text-center sm:text-left">
              <button type="button" onClick={() => onContinue(example.id)} className="min-h-11 rounded-lg text-[13px] font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">
                看看示例行程
              </button>
            </div>
          )}
        </section>
        <footer className="mt-auto flex flex-col items-center pt-12 text-xs text-text-muted sm:mt-0 sm:flex-row sm:gap-3 sm:pt-8">
          <span>无需注册 · 行程默认保存在此设备</span>
          <button type="button" onClick={onRestore} className="min-h-11 rounded-lg font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">
            从备份恢复
          </button>
        </footer>
      </div>
    </main>
  )
}
