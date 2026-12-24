import { create } from 'zustand'
import type { Activity, AgentConversationTurn, AgentPlanDraft, Cost, DeletedTrip, Trip, TripDay, ViewKey, PlanTab, WishPlace } from './types'
import type { ActivityFormValues } from './components/ActivityForm'
import { seedTrip } from './data/seed'
import type { BackupData } from './utils/localBackup'
import {
  fetchRemoteState,
  markLegacyLocalStorageMigrated,
  readLegacyLocalStorage,
  replaceRemoteState,
  type PersistedTripState,
} from './utils/remoteStorage'

export interface TripCreateInput {
  name?: string
  destination?: string
  searchRegion?: string
  startDate?: string
  endDate?: string
  totalBudget?: number
}

interface TripState {
  trips: Trip[]
  deletedTrips: DeletedTrip[]
  activeTripId: string
  view: ViewKey
  planTab: PlanTab
  activeDayId: string
  selectedActivityId: string | null
  editingActivityId: string | null
  // 可选地图服务：Key 仅保存在当前浏览器；未配置时使用全球 OpenStreetMap。
  amapJsKey: string
  mapDisplayProvider: 'amap' | 'osm'
  mapRouteMode: 'direct' | 'walking'
  // Agent 模型密钥永远只配置在服务端；访问口令保存在浏览器，并进入完整备份。
  agentServiceUrl: string
  agentAccessToken: string
  /** 按旅行隔离的本机助手短会话；不进入备份，也不写入 NAS。 */
  agentConversations: Record<string, AgentConversationTurn[]>
  setAmapJsKey: (jsKey: string) => void
  setMapDisplayProvider: (provider: 'amap' | 'osm') => void
  setMapRouteMode: (mode: 'direct' | 'walking') => void
  setAgentServiceUrl: (url: string) => void
  setAgentAccessToken: (token: string) => void
  addAgentConversationTurn: (tripId: string, turn: Omit<AgentConversationTurn, 'id' | 'createdAt'>) => void
  clearAgentConversation: (tripId: string) => void
  // 编辑表单草稿（切换天/视图/旅程时暂存，回来恢复，避免丢输入）
  activityDraft: { activityId: string; values: ActivityFormValues } | null
  saveActivityDraft: (draft: { activityId: string; values: ActivityFormValues } | null) => void
  setView: (v: ViewKey) => void
  setPlanTab: (t: PlanTab) => void
  setActiveDay: (dayId: string) => void
  selectActivity: (id: string | null) => void
  setEditingActivity: (id: string | null) => void
  // 跳转定位到某条目（地图标记/预算明细点击）：展开详情并切回行程视图
  focusActivity: (id: string) => void
  // 多旅程
  switchTrip: (tripId: string) => void
  createTrip: (input: string | TripCreateInput) => string
  createTripFromAgentDraft: (draft: AgentPlanDraft) => string
  applyAgentDraftToCurrent: (draft: AgentPlanDraft, options?: { dayIndices?: number[] }) => void
  deleteTrip: (tripId: string) => void
  restoreDeletedTrip: (tripId: string) => void
  purgeDeletedTrip: (tripId: string) => void
  emptyTripTrash: () => void
  renameTrip: (tripId: string, name: string) => void
  setTripSearchRegion: (tripId: string, searchRegion: string) => void
  importTrip: (data: unknown) => boolean
  restoreBackup: (data: BackupData) => boolean
  resetAll: () => void
  // 删除撤销：恢复删除前的 trips 快照
  restoreTrips: (snapshot: Trip[], activeTripId: string) => void
  // 行程条目
  reorderActivity: (activityId: string, toDayId: string, toIndex: number) => void
  addActivity: (activity: Omit<Activity, 'id'>) => string
  removeActivity: (activityId: string) => void
  addDay: (afterDayId?: string) => void
  copyDay: (dayId: string) => void
  moveDay: (dayId: string, direction: -1 | 1) => void
  removeDay: (dayId: string) => void
  updateDay: (dayId: string, patch: Partial<Pick<TripDay, 'date' | 'place'>>) => void
  updateActivity: (id: string, patch: Partial<Activity>) => void
  addCost: (activityId: string, cost: Omit<Cost, 'id'>) => void
  updateCost: (activityId: string, costId: string, patch: Partial<Cost>) => void
  removeCost: (activityId: string, costId: string) => void
  setBudget: (amount: number) => void
  // 想去清单
  addWishPlace: (place: Omit<WishPlace, 'id'>) => string
  removeWishPlace: (placeId: string) => void
  reorderWishPlace: (placeId: string, targetPlaceId: string) => void
  scheduleWishPlace: (placeId: string, dayId: string, values: ActivityFormValues) => string | null
  cancelWishSchedule: (placeId: string, activityId: string) => void
  // 本地 SQLite 同步状态
  storageHydrated: boolean
  storageStatus: 'loading' | 'ready' | 'saving' | 'error'
  storageError: string | null
  storageDbPath: string | null
  lastSyncedAt: string | null
  hydrateFromRemote: (
    remote: PersistedTripState,
    meta: { dbPath?: string | null; updatedAt?: string | null },
  ) => void
  setStorageMeta: (
    patch: Partial<
      Pick<
        TripState,
        'storageHydrated' | 'storageStatus' | 'storageError' | 'storageDbPath' | 'lastSyncedAt'
      >
    >,
  ) => void
}

// 当前激活旅程（各视图统一从这里取数据）
export function useActiveTrip(): Trip {
  const trips = useTripStore((s) => s.trips)
  const activeTripId = useTripStore((s) => s.activeTripId)
  return trips.find((t) => t.id === activeTripId) ?? trips[0]
}

// 按天分组后排序工具
export const activitiesByDay = (trip: Trip, dayId: string) =>
  trip.activities
    .filter((a) => a.dayId === dayId)
    .sort((a, b) => a.time.localeCompare(b.time))

export function makeId(prefix: string) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function isDate(value?: string): value is string {
  return !!value && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

// 新建旅程：有起止日期时自动铺好每天，避免用户从一个完全空白的旅程开始
function blankTrip(input: string | TripCreateInput): Trip {
  const options: TripCreateInput = typeof input === 'string' ? { name: input } : input
  const destination = options.destination?.trim() ?? ''
  const searchRegion = options.searchRegion?.trim() || destination
  const startDate = isDate(options.startDate) ? options.startDate : undefined
  const endDate = isDate(options.endDate) && (!startDate || options.endDate >= startDate)
    ? options.endDate
    : startDate
  const daysCount = startDate && endDate
    ? Math.min(60, Math.floor((new Date(`${endDate}T00:00:00`).getTime() - new Date(`${startDate}T00:00:00`).getTime()) / 86400000) + 1)
    : 1
  const name = options.name?.trim() || (destination ? `${destination}之旅` : '新旅程')

  return {
    id: makeId('trip'),
    name,
    searchRegion,
    daysCount,
    days: Array.from({ length: daysCount }, (_, index) => ({
      id: makeId('day'),
      label: `第${index + 1}天`,
      date: startDate ? shiftDate(startDate, index) : '待定',
      place: destination,
    })),
    activities: [],
    wishPlaces: [],
    expenses: [],
    totalBudget: Number.isFinite(options.totalBudget) ? Math.max(0, options.totalBudget!) : 0,
  }
}

function agentDraftTrip(draft: AgentPlanDraft, id: string, previous?: Trip): Trip {
  const usedActivityIds = new Set<string>()
  const previousWishes = new Map(previous?.wishPlaces.map((wish) => [`${wish.title}\u0000${wish.location ?? ''}`.toLocaleLowerCase(), wish]) ?? [])
  const days = draft.days.map((day, index) => ({
    id: previous?.days[index]?.id ?? makeId('day'), label: `第${index + 1}天`, date: isDate(day.date) ? day.date : previous?.days[index]?.date ?? '待定', place: day.place.trim() || '待定地点',
  }))
  const wishByTitle = new Map<string, WishPlace>()
  const activities: Activity[] = draft.days.flatMap((day, dayIndex) => day.activities.map((activity) => {
    const title = activity.title.trim() || '待补充安排'
    const key = `${title}\u0000${activity.location ?? ''}`.toLocaleLowerCase()
    const knownActivity = previous?.activities.find((item) => !usedActivityIds.has(item.id) && item.id === activity.sourceActivityId)
      ?? previous?.activities.find((item) => !usedActivityIds.has(item.id) && item.dayId === previous.days[dayIndex]?.id && `${item.title}\u0000${item.location ?? ''}`.toLocaleLowerCase() === key)
    if (knownActivity) usedActivityIds.add(knownActivity.id)
    const knownWish = previousWishes.get(key)
    const geo = activity.geo ?? (knownActivity?.location === activity.location ? knownActivity?.geo : undefined) ?? knownWish?.geo
    const wish = wishByTitle.get(key) ?? {
      id: knownWish?.id ?? makeId('wish'), title, category: activity.category, location: activity.location, note: knownWish?.note ?? activity.note,
      geo, scheduledActivityIds: [],
    }
    const activityId = knownActivity?.id ?? makeId('activity')
    wish.scheduledActivityIds = [...wish.scheduledActivityIds!, activityId]
    wishByTitle.set(key, wish)
    return {
      ...knownActivity,
      id: activityId,
      dayId: days[dayIndex].id,
      time: /^\d{2}:\d{2}$/.test(activity.time) ? activity.time : '09:00',
      title,
      category: activity.category,
      location: activity.location,
      duration: activity.duration,
      durationMinutes: activity.durationMinutes,
      endTime: activity.durationMinutes != null
        ? toHHMM(toMinutes(activity.time) + activity.durationMinutes)
        : knownActivity?.endTime && activity.duration === knownActivity.duration
          ? toHHMM(toMinutes(activity.time) + schedulingDuration(knownActivity)) : undefined,
      note: knownActivity?.note ?? activity.note,
      geo,
      travelMode: activity.travelMode,
      sourceWishId: knownActivity?.sourceWishId ?? wish.id,
      costs: knownActivity ? knownActivity.costs : activity.estimatedCost && activity.estimatedCost > 0 ? [{ id: makeId('cost'), amount: activity.estimatedCost }] : [],
    }
  }))
  return {
    id,
    name: draft.tripName.trim() || 'AI 旅行草案',
    searchRegion: draft.searchRegion?.trim() || previous?.searchRegion,
    daysCount: days.length,
    days,
    activities,
    wishPlaces: previous ? [
      ...previous.wishPlaces.map((wish) => ({ ...wish, scheduledActivityId: undefined, scheduledActivityIds: activities.filter((activity) => activity.sourceWishId === wish.id).map((activity) => activity.id) })),
      ...[...wishByTitle.values()].filter((wish) => !previous.wishPlaces.some((existing) => existing.id === wish.id)),
    ] : [...wishByTitle.values()],
    expenses: [],
    totalBudget: previous?.totalBudget ?? (Number.isFinite(draft.totalBudget) ? Math.max(0, draft.totalBudget!) : 0),
  }
}

function isUneditedNortheastSample(trip: Trip): boolean {
  if (
    trip?.id !== 'trip-northeast-loop' ||
    trip.name !== '东北大环线（示例）' ||
    trip.days?.length !== 10 ||
    trip.days[5]?.place !== '漠河 · 北极村' ||
    trip.activities?.length !== 35
  ) return false

  // v13 内置样例的完整内容指纹，保留改过备注、预算或其他字段的同名行程。
  const json = JSON.stringify(trip, (_key, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]))
      : value,
  )
  let hash = 0xcbf29ce484222325n
  for (let i = 0; i < json.length; i++) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(json.charCodeAt(i))) * 0x100000001b3n)
  }
  return hash === 0x4695f7e05e2dff5dn
}

// 旧数据迁移：cost: number → costs: Cost[]；旧手动记账转移到占位条目
function migrateTrip(raw: unknown): Trip {
  const trip = raw as Omit<Trip, 'expenses'> & {
    expenses?: Array<{ id: string; category: string; title: string; amount: number; dayRef?: string }>
  }
  if (!trip || !Array.isArray(trip.activities)) return seedTrip
  const migrated: Trip = {
    ...trip,
    wishPlaces: Array.isArray((trip as Partial<Trip>).wishPlaces)
      ? (trip as Trip).wishPlaces.map(normalizeWishPlace)
      : [],
    expenses: [],
    activities: trip.activities.map((a, i) => {
      const legacy = a as Activity & { cost?: number }
      if (Array.isArray(legacy.costs)) return legacy
      return {
        ...legacy,
        costs: legacy.cost != null ? [{ id: `c-legacy-${i}`, amount: legacy.cost }] : [],
      }
    }),
  }
  const legacyExpenses = trip.expenses ?? []
  if (legacyExpenses.length > 0) {
    const firstDay = migrated.days[0]
    migrated.activities.push({
      id: 'a-legacy-expenses',
      dayId: firstDay.id,
      time: '23:59',
      title: '未分类支出（旧记账迁移）',
      category: 'shop',
      costs: legacyExpenses.map((e) => ({ id: `c-${e.id}`, title: e.title, amount: e.amount })),
    })
  }
  return migrated
}

// 校验导入数据是否为合法旅程
function normalizeImportedTrip(raw: unknown): Trip | null {
  type RawActivity = Partial<Activity> & { cost?: number }
  const t = raw as Partial<Trip> & { activities?: RawActivity[] }
  if (!t || !Array.isArray(t.days) || !Array.isArray(t.activities)) return null
  const rawActivities = t.activities as RawActivity[]
  return {
    ...blankTrip(String(t.name ?? '导入的旅程')),
    ...t,
    id: makeId('trip'),
    expenses: [],
    daysCount: t.days!.length,
    activities: rawActivities.map((a, i) => {
      if (Array.isArray(a.costs)) return a as Activity
      const withCosts = { ...a, costs: [] } as Activity
      if (a.cost != null) withCosts.costs = [{ id: `c-imp-${i}`, amount: a.cost }]
      return withCosts
    }),
    wishPlaces: Array.isArray(t.wishPlaces) ? t.wishPlaces.map(normalizeWishPlace) : [],
  } as Trip
}

function normalizeRestoredTrips(rawTrips: unknown[]): Trip[] {
  const usedIds = new Set<string>()
  return rawTrips.flatMap((raw) => {
    const trip = normalizeImportedTrip(raw)
    if (!trip) return []
    const rawId = (raw as Partial<Trip>)?.id
    const id = typeof rawId === 'string' && rawId && !usedIds.has(rawId) ? rawId : trip.id
    usedIds.add(id)
    return [{ ...trip, id }]
  })
}

function wishScheduledActivityIds(wish: WishPlace) {
  return Array.from(new Set([...(wish.scheduledActivityIds ?? []), ...(wish.scheduledActivityId ? [wish.scheduledActivityId] : [])]))
}

function normalizeWishPlace(wish: WishPlace): WishPlace {
  const ids = wishScheduledActivityIds(wish)
  const { scheduledActivityId: _legacyScheduledActivityId, ...rest } = wish
  return ids.length > 0 ? { ...rest, scheduledActivityIds: ids } : rest
}

function unlinkWishActivity(wish: WishPlace, activityId: string): WishPlace {
  const ids = wishScheduledActivityIds(wish).filter((id) => id !== activityId)
  const { scheduledActivityId: _legacyScheduledActivityId, ...rest } = wish
  return ids.length > 0 ? { ...rest, scheduledActivityIds: ids } : rest
}

// 天编号按位置重排（删除/插入后天数标签始终连续，避免重复编号）
function renumberDays(days: TripDay[]): TripDay[] {
  return days.map((d, i) => ({ ...d, label: `第${i + 1}天` }))
}

// "HH:MM" → 分钟
function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

// 分钟 → "HH:MM"
function toHHMM(min: number): string {
  const m = ((min % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

// 排序时用于顺延时间：优先使用结构化时长，兼容旧数据中的“2小时 / 50分钟”文本。
function schedulingDuration(activity: Activity): number {
  if (activity.endTime) {
    const end = toMinutes(activity.endTime)
    const start = toMinutes(activity.time)
    return end >= start ? end - start : end + 1440 - start
  }
  if (activity.durationMinutes && activity.durationMinutes > 0) return activity.durationMinutes
  const hours = activity.duration?.match(/(\d+(?:\.\d+)?)\s*小时/)
  const minutes = activity.duration?.match(/(\d+)\s*分钟/)
  const parsed = (hours ? Number(hours[1]) * 60 : 0) + (minutes ? Number(minutes[1]) : 0)
  return parsed > 0 ? parsed : 90
}

// 新增安排的建议时间：接在当天最后一个行程之后；空白天从 09:00 开始。
export function nextActivityTime(trip: Trip, dayId: string): string {
  const dayItems = activitiesByDay(trip, dayId)
  const last = dayItems[dayItems.length - 1]
  return last ? toHHMM(toMinutes(last.time) + schedulingDuration(last)) : '09:00'
}

// 天日期：标准格式 YYYY-MM-DD 时自动推算后续天（+1），非标准格式不动
export function shiftDate(dateStr: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr
  const d = new Date(dateStr + 'T00:00:00')
  d.setDate(d.getDate() + days)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

// 存储格式 → 显示格式：2026-10-01 → "10月1日 周三"
export function displayDate(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr
  const d = new Date(dateStr + 'T00:00:00')
  const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
  return `${d.getMonth() + 1}月${d.getDate()}日 ${week}`
}

export const useTripStore = create<TripState>()((set, get) => ({
      trips: [seedTrip],
      deletedTrips: [],
      activeTripId: seedTrip.id,
      view: 'plan',
      planTab: 'timeline',
      activeDayId: 'd1',
      selectedActivityId: null,
      editingActivityId: null,
      amapJsKey: '',
      mapDisplayProvider: 'osm',
      mapRouteMode: 'direct',
      agentServiceUrl: '',
      agentAccessToken: '',
      agentConversations: {},
      storageHydrated: false,
      storageStatus: 'loading',
      storageError: null,
      storageDbPath: null,
      lastSyncedAt: null,
      hydrateFromRemote: (remote, meta) =>
        set((s) => {
          const migrated = migratePersistedState(remote, 14)
          const trips = Array.isArray(migrated.trips) && migrated.trips.length > 0 ? migrated.trips : [seedTrip]
          const activeTrip =
            trips.find((t) => t.id === migrated.activeTripId) ??
            trips.find((t) => t.id === s.activeTripId) ??
            trips[0]
          const activeDayId = activeTrip.days.some((d) => d.id === s.activeDayId)
            ? s.activeDayId
            : activeTrip.days[0]?.id ?? ''
          return {
            trips,
            deletedTrips: Array.isArray(migrated.deletedTrips) ? migrated.deletedTrips : [],
            activeTripId: activeTrip.id,
            activeDayId,
            amapJsKey: typeof migrated.amapJsKey === 'string' ? migrated.amapJsKey : '',
            mapDisplayProvider: migrated.mapDisplayProvider === 'amap' ? 'amap' : 'osm',
            mapRouteMode: migrated.mapRouteMode === 'walking' ? 'walking' : 'direct',
            agentServiceUrl: typeof migrated.agentServiceUrl === 'string' ? migrated.agentServiceUrl : '',
            agentAccessToken: typeof migrated.agentAccessToken === 'string' ? migrated.agentAccessToken : '',
            agentConversations:
              migrated.agentConversations && typeof migrated.agentConversations === 'object'
                ? migrated.agentConversations
                : {},
            storageHydrated: true,
            storageStatus: 'ready',
            storageError: null,
            storageDbPath: meta.dbPath ?? s.storageDbPath,
            lastSyncedAt: meta.updatedAt ?? s.lastSyncedAt,
          }
        }),
      setStorageMeta: (patch) => set(patch),
      setAmapJsKey: (jsKey) => set({ amapJsKey: jsKey.trim() }),
      setMapDisplayProvider: (mapDisplayProvider) => set({ mapDisplayProvider }),
      setMapRouteMode: (mapRouteMode) => set({ mapRouteMode }),
      setAgentServiceUrl: (agentServiceUrl) => set({ agentServiceUrl: agentServiceUrl.trim().replace(/\/$/, '') }),
      setAgentAccessToken: (agentAccessToken) => set({ agentAccessToken: agentAccessToken.trim() }),
      addAgentConversationTurn: (tripId, turn) => set((state) => {
        const previous = state.agentConversations[tripId] ?? []
        const next: AgentConversationTurn = { ...turn, id: makeId('agent-turn'), createdAt: new Date().toISOString() }
        return { agentConversations: { ...state.agentConversations, [tripId]: [...previous, next].slice(-6) } }
      }),
      clearAgentConversation: (tripId) => set((state) => {
        const { [tripId]: _removed, ...remaining } = state.agentConversations
        return { agentConversations: remaining }
      }),
      activityDraft: null,
      saveActivityDraft: (activityDraft) => set({ activityDraft }),

      setView: (view) => set({ view }),
      setPlanTab: (planTab) => set({ planTab }),
      setActiveDay: (activeDayId) => set({ activeDayId }),
      selectActivity: (selectedActivityId) => set({ selectedActivityId }),
      // 开始编辑时定位到对应天，并收起详情面板（表单内嵌在时间轴里）
      setEditingActivity: (editingActivityId) => {
        if (!editingActivityId) {
          set({ editingActivityId: null })
          return
        }
        const s = get()
        const act = s.trips
          .find((t) => t.id === s.activeTripId)!
          .activities.find((a) => a.id === editingActivityId)
        set({
          editingActivityId,
          selectedActivityId: null,
          ...(act ? { activeDayId: act.dayId } : {}),
        })
      },

      // 跳转定位到某条目：切回行程视图、定位到对应天、展开内嵌详情
      focusActivity: (id) => {
        const s = get()
        const act = s.trips
          .find((t) => t.id === s.activeTripId)
          ?.activities.find((a) => a.id === id)
        if (!act) return
        set({
          view: 'plan',
          planTab: 'timeline',
          activeDayId: act.dayId,
          selectedActivityId: id,
          editingActivityId: null,
        })
      },

      // ── 多旅程 ──
      switchTrip: (tripId) => {
        const s = get()
        const target = s.trips.find((t) => t.id === tripId)
        if (!target) return
        set({
          activeTripId: tripId,
          activeDayId: target.days[0]?.id ?? '',
          selectedActivityId: null,
          editingActivityId: null,
        })
      },

      createTrip: (input) => {
        const trip = blankTrip(input)
        set((s) => ({
          trips: [...s.trips, trip],
          activeTripId: trip.id,
          activeDayId: trip.days[0].id,
          selectedActivityId: null,
          editingActivityId: null,
          view: 'plan',
          planTab: 'timeline',
        }))
        return trip.id
      },

      createTripFromAgentDraft: (draft) => {
        const id = makeId('trip')
        const trip = agentDraftTrip(draft, id)
        set((s) => ({
          trips: [...s.trips, trip], activeTripId: id, activeDayId: trip.days[0]?.id ?? '',
          selectedActivityId: null, editingActivityId: null, view: 'plan', planTab: 'timeline',
        }))
        return id
      },

      applyAgentDraftToCurrent: (draft, options) => set((s) => {
        const current = s.trips.find((trip) => trip.id === s.activeTripId)
        if (!current) return s
        const next = agentDraftTrip(draft, current.id, current)
        const targetDays = options?.dayIndices?.filter((index) => index >= 0 && index < current.days.length && index < next.days.length)
        if (targetDays?.length) {
          const selected = new Set(targetDays)
          const days = current.days.map((day, index) => selected.has(index)
            ? { ...day, date: next.days[index].date, place: next.days[index].place }
            : day)
          const untouchedActivities = current.activities.filter((activity) => !selected.has(current.days.findIndex((day) => day.id === activity.dayId)))
          const replacementActivities = targetDays.flatMap((index) => next.activities
            .filter((activity) => activity.dayId === next.days[index].id)
            .map((activity) => {
              const known = current.activities.find((item) => item.id === activity.id)
              // 匹配到用户原有事项时保留其 id、备注、花费、手动定位和来源；新增事项才采用助手字段。
              return known && known.dayId === current.days[index].id
                ? { ...activity, id: known.id, dayId: current.days[index].id, note: known.note ?? activity.note, sourceWishId: known.sourceWishId, costs: known.costs }
                : { ...activity, id: known ? makeId('activity') : activity.id, dayId: current.days[index].id, sourceWishId: undefined }
            }))
          const merged: Trip = {
            ...current,
            searchRegion: draft.searchRegion?.trim() || current.searchRegion,
            days,
            daysCount: days.length,
            activities: [...untouchedActivities, ...replacementActivities],
            wishPlaces: current.wishPlaces.map((wish) => ({ ...wish, scheduledActivityId: undefined, scheduledActivityIds: [...untouchedActivities, ...replacementActivities].filter((activity) => activity.sourceWishId === wish.id).map((activity) => activity.id) })),
          }
          return {
            trips: s.trips.map((trip) => trip.id === current.id ? merged : trip),
            activeDayId: days[targetDays[0]]?.id ?? s.activeDayId, selectedActivityId: null, editingActivityId: null,
            view: 'plan', planTab: 'timeline',
          }
        }
        return {
          trips: s.trips.map((trip) => trip.id === current.id ? next : trip),
          activeDayId: next.days[0]?.id ?? '', selectedActivityId: null, editingActivityId: null,
          view: 'plan', planTab: 'timeline',
        }
      }),

      deleteTrip: (tripId) => {
        set((s) => {
          const deleted = s.trips.find((trip) => trip.id === tripId)
          if (!deleted) return s
          const rest = s.trips.filter((t) => t.id !== tripId)
          // 至少保留一个旅程
          if (rest.length === 0) {
            const fresh = blankTrip('新旅程')
            return {
              trips: [fresh],
              deletedTrips: [{ trip: deleted, deletedAt: new Date().toISOString() }, ...s.deletedTrips.filter((entry) => entry.trip.id !== tripId)],
              activeTripId: fresh.id,
              activeDayId: fresh.days[0].id,
              selectedActivityId: null,
              editingActivityId: null,
            }
          }
          if (s.activeTripId === tripId) {
            const next = rest[0]
            return {
              trips: rest,
              deletedTrips: [{ trip: deleted, deletedAt: new Date().toISOString() }, ...s.deletedTrips.filter((entry) => entry.trip.id !== tripId)],
              activeTripId: next.id,
              activeDayId: next.days[0]?.id ?? '',
              selectedActivityId: null,
              editingActivityId: null,
            }
          }
          return {
            trips: rest,
            deletedTrips: [{ trip: deleted, deletedAt: new Date().toISOString() }, ...s.deletedTrips.filter((entry) => entry.trip.id !== tripId)],
          }
        })
      },

      restoreDeletedTrip: (tripId) =>
        set((s) => {
          const entry = s.deletedTrips.find((item) => item.trip.id === tripId)
          if (!entry || s.trips.some((trip) => trip.id === tripId)) return s
          return {
            trips: [...s.trips, entry.trip],
            deletedTrips: s.deletedTrips.filter((item) => item.trip.id !== tripId),
            activeTripId: entry.trip.id,
            activeDayId: entry.trip.days[0]?.id ?? '',
            selectedActivityId: null,
            editingActivityId: null,
            view: 'plan',
            planTab: 'timeline',
          }
        }),
      purgeDeletedTrip: (tripId) => set((s) => ({ deletedTrips: s.deletedTrips.filter((item) => item.trip.id !== tripId) })),
      emptyTripTrash: () => set({ deletedTrips: [] }),

      renameTrip: (tripId, name) =>
        set((s) => ({
          trips: s.trips.map((t) => (t.id === tripId ? { ...t, name: name.trim() || t.name } : t)),
        })),
      setTripSearchRegion: (tripId, searchRegion) =>
        set((s) => ({
          trips: s.trips.map((t) => (t.id === tripId ? { ...t, searchRegion: searchRegion.trim() } : t)),
        })),

      importTrip: (data) => {
        const trip = normalizeImportedTrip(data)
        if (!trip) return false
        set((s) => ({
          trips: [...s.trips, trip],
          activeTripId: trip.id,
          activeDayId: trip.days[0]?.id ?? '',
          selectedActivityId: null,
          editingActivityId: null,
          view: 'plan',
          planTab: 'timeline',
        }))
        return true
      },

      restoreBackup: (data) => {
        const trips = normalizeRestoredTrips(data.trips)
        if (trips.length === 0) return false
        const activeTrip = trips.find((trip) => trip.id === data.activeTripId) ?? trips[0]
        set({
          trips,
          deletedTrips: Array.isArray(data.deletedTrips)
            ? data.deletedTrips.flatMap((entry) => {
                const trip = normalizeRestoredTrips([entry?.trip])[0]
                return trip ? [{ trip, deletedAt: typeof entry?.deletedAt === 'string' ? entry.deletedAt : new Date().toISOString() }] : []
              })
            : [],
          activeTripId: activeTrip.id,
          activeDayId: activeTrip.days[0]?.id ?? '',
          selectedActivityId: null,
          editingActivityId: null,
          activityDraft: null,
          mapRouteMode: data.mapRouteMode === 'walking' ? 'walking' : 'direct',
          ...(data.mapDisplayProvider === 'osm' || data.mapDisplayProvider === 'amap' ? { mapDisplayProvider: data.mapDisplayProvider } : { mapDisplayProvider: 'osm' }),
          // Older complete backups did not include map settings. Keep the current
          // keys in that case, but restore them whenever the backup provides them.
          ...(typeof data.amapJsKey === 'string' ? { amapJsKey: data.amapJsKey } : {}),
          ...(typeof data.agentServiceUrl === 'string' ? { agentServiceUrl: data.agentServiceUrl } : {}),
          ...(typeof data.agentAccessToken === 'string' ? { agentAccessToken: data.agentAccessToken } : {}),
          view: 'plan',
          planTab: 'timeline',
        })
        return true
      },

      resetAll: () =>
        set({
          trips: [seedTrip],
          deletedTrips: [],
          activeTripId: seedTrip.id,
          activeDayId: 'd1',
          selectedActivityId: null,
          editingActivityId: null,
          view: 'plan',
          planTab: 'timeline',
        }),

      restoreTrips: (snapshot, activeTripId) => set({ trips: snapshot, activeTripId }),

      // ── 行程条目（均作用于当前旅程） ──
      // 拖拽调整顺序后，目标天从落点起按各自预计时长顺延，保证时间顺序与视觉顺序一致。
      reorderActivity: (activityId, toDayId, toIndex) =>
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId) return t
            const idx = t.activities.findIndex((a) => a.id === activityId)
            if (idx === -1) return t
            const moved = { ...t.activities[idx], dayId: toDayId }
            const rest = t.activities.filter((_, i) => i !== idx)
            const dayIds = t.days.map((d) => d.id)
            const sameDay = rest
              .filter((a) => a.dayId === toDayId)
              .sort((a, b) => a.time.localeCompare(b.time))
            const insertAt = Math.max(0, Math.min(toIndex, sameDay.length))
            sameDay.splice(insertAt, 0, moved)

            // 起始时间：插到中间→前一条结束；插到首位→沿用该天原开始时间（原来是空天则 08:00）
            let cur =
              insertAt > 0
                ? toMinutes(sameDay[insertAt - 1].time) + schedulingDuration(sameDay[insertAt - 1])
                : sameDay.length > 1
                  ? toMinutes(sameDay[1].time)
                  : 8 * 60
            const renumbered = sameDay.map((a, i) => {
              if (i < insertAt) return a
              const time = toHHMM(cur)
              const duration = schedulingDuration(a)
              cur += duration
              return { ...a, time, ...(a.endTime || a.durationMinutes ? { endTime: toHHMM(cur) } : {}) }
            })

            const others = rest.filter((a) => a.dayId !== toDayId)
            const merged = [...others, ...renumbered]
            merged.sort((a, b) => dayIds.indexOf(a.dayId) - dayIds.indexOf(b.dayId))
            return { ...t, activities: merged }
          }),
        })),

      addActivity: (activity) => {
        const id = makeId('activity')
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId) return t

            // 从行程直接新增的地点也保留到「想去」。这样即使之后删掉
            // 某天或某条安排，用户仍可从清单重新安排，而不会丢失地点。
            const samePlace = (wish: WishPlace) =>
              wish.title.trim().toLocaleLowerCase() === activity.title.trim().toLocaleLowerCase()
              && (wish.geo && activity.geo
                ? Math.abs(wish.geo.lat - activity.geo.lat) < 0.00001 && Math.abs(wish.geo.lng - activity.geo.lng) < 0.00001
                : wish.location === activity.location)
            const linkedWish = activity.sourceWishId
              ? t.wishPlaces.find((wish) => wish.id === activity.sourceWishId)
              : t.wishPlaces.find(samePlace)
            const wishId = linkedWish?.id ?? makeId('wish')
            const nextActivity = { ...activity, id, sourceWishId: wishId }
            const wishPlaces = linkedWish
              ? t.wishPlaces.map((wish) => wish.id === wishId
                ? normalizeWishPlace({ ...wish, scheduledActivityIds: [...wishScheduledActivityIds(wish), id] })
                : wish)
              : [{
                  id: wishId,
                  title: activity.title,
                  category: activity.category,
                  location: activity.location,
                  note: activity.note,
                  geo: activity.geo,
                  scheduledActivityIds: [id],
                }, ...t.wishPlaces]
            return { ...t, activities: [...t.activities, nextActivity], wishPlaces }
          }),
        }))
        return id
      },

      removeActivity: (activityId) =>
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId) return t
            const removed = t.activities.find((activity) => activity.id === activityId)
            return {
              ...t,
              activities: t.activities.filter((activity) => activity.id !== activityId),
              wishPlaces: removed?.sourceWishId
                ? t.wishPlaces.map((wish) =>
                    wish.id === removed.sourceWishId
                      ? unlinkWishActivity(wish, activityId)
                      : wish,
                  )
                : t.wishPlaces,
            }
          }),
          selectedActivityId: s.selectedActivityId === activityId ? null : s.selectedActivityId,
          editingActivityId: s.editingActivityId === activityId ? null : s.editingActivityId,
        })),

      addDay: (afterDayId) => {
        const newId = makeId('day')
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId) return t
            const anchorIndex = afterDayId ? t.days.findIndex((d) => d.id === afterDayId) : t.days.length - 1
            const insertIndex = anchorIndex >= 0 ? anchorIndex + 1 : t.days.length
            const previousDay = t.days[insertIndex - 1]
            const suggestedDate = previousDay && isDate(previousDay.date)
              ? shiftDate(previousDay.date, 1)
              : '待定'
            const newDay: TripDay = {
              id: newId,
              label: '',
              date: suggestedDate,
              place: previousDay?.place ?? '',
            }

            // 从中间插入时，后续已有的标准日期整体顺延一天，避免产生重复日期。
            const shiftedTail = t.days.slice(insertIndex).map((day) =>
              isDate(day.date) ? { ...day, date: shiftDate(day.date, 1) } : day,
            )
            let days: TripDay[] = [
              ...t.days.slice(0, insertIndex),
              newDay,
              ...shiftedTail,
            ]
            days = renumberDays(days)
            return { ...t, days, daysCount: days.length }
          }),
          // 新增后直接切到该天
          activeDayId: newId,
        }))
      },

      copyDay: (dayId) => {
        const newDayId = makeId('day')
        set((s) => ({
          trips: s.trips.map((trip) => {
            if (trip.id !== s.activeTripId) return trip
            const sourceIndex = trip.days.findIndex((day) => day.id === dayId)
            if (sourceIndex === -1) return trip
            const sourceDay = trip.days[sourceIndex]
            const insertIndex = sourceIndex + 1
            const copiedActivities = trip.activities
              .filter((activity) => activity.dayId === dayId)
              .map((activity) => ({
                ...activity,
                id: makeId('activity'),
                dayId: newDayId,
                costs: activity.costs.map((cost) => ({ ...cost, id: makeId('cost') })),
              }))
            const copiedWishIds = copiedActivities.reduce<Map<string, string[]>>((result, activity) => {
              if (!activity.sourceWishId) return result
              result.set(activity.sourceWishId, [...(result.get(activity.sourceWishId) ?? []), activity.id])
              return result
            }, new Map())
            const copiedDay: TripDay = {
              id: newDayId,
              label: '',
              date: isDate(sourceDay.date) ? shiftDate(sourceDay.date, 1) : '待定',
              place: sourceDay.place,
            }
            const shiftedTail = trip.days.slice(insertIndex).map((day) => isDate(day.date) ? { ...day, date: shiftDate(day.date, 1) } : day)
            const days = renumberDays([...trip.days.slice(0, insertIndex), copiedDay, ...shiftedTail])
            return {
              ...trip,
              days,
              daysCount: days.length,
              activities: [...trip.activities, ...copiedActivities],
              wishPlaces: copiedWishIds.size > 0
                ? trip.wishPlaces.map((wish) => copiedWishIds.has(wish.id)
                  ? normalizeWishPlace({ ...wish, scheduledActivityIds: [...wishScheduledActivityIds(wish), ...copiedWishIds.get(wish.id)!] })
                  : wish)
                : trip.wishPlaces,
            }
          }),
          activeDayId: newDayId,
          selectedActivityId: null,
          editingActivityId: null,
        }))
      },

      moveDay: (dayId, direction) =>
        set((s) => ({
          trips: s.trips.map((trip) => {
            if (trip.id !== s.activeTripId) return trip
            const fromIndex = trip.days.findIndex((day) => day.id === dayId)
            const toIndex = fromIndex + direction
            if (fromIndex < 0 || toIndex < 0 || toIndex >= trip.days.length) return trip
            const days = [...trip.days]
            const [moved] = days.splice(fromIndex, 1)
            days.splice(toIndex, 0, moved)
            const standardDates = trip.days.filter((day) => isDate(day.date)).map((day) => day.date).sort()
            const normalizedDays = standardDates.length === trip.days.length
              ? days.map((day, index) => ({ ...day, date: shiftDate(standardDates[0], index) }))
              : days
            return { ...trip, days: renumberDays(normalizedDays) }
          }),
        })),

      removeDay: (dayId) =>
        set((s) => {
          const previous = s.trips.find((t) => t.id === s.activeTripId)!
          const removedIndex = previous.days.findIndex((d) => d.id === dayId)
          const trips = s.trips.map((t) => {
            if (t.id !== s.activeTripId) return t
            const removedDay = t.days[removedIndex]
            const days = renumberDays(t.days.filter((d) => d.id !== dayId))
            // 删除有日期的一天后，用被删除日期补上下一天，后面的标准日期依次前移；
            // 没有日期的天仍保留“待定”，不强行替用户填写。
            if (removedDay && isDate(removedDay.date)) {
              for (let index = removedIndex; index < days.length; index++) {
                if (isDate(days[index].date)) {
                  days[index] = { ...days[index], date: shiftDate(removedDay.date, index - removedIndex) }
                }
              }
            }
            const removedWishActivityIds = new Map<string, string[]>()
            t.activities
              .filter((activity) => activity.dayId === dayId && activity.sourceWishId)
              .forEach((activity) => {
                const ids = removedWishActivityIds.get(activity.sourceWishId!) ?? []
                ids.push(activity.id)
                removedWishActivityIds.set(activity.sourceWishId!, ids)
              })
            return {
              ...t,
              days,
              daysCount: days.length,
              activities: t.activities.filter((a) => a.dayId !== dayId),
              wishPlaces: removedWishActivityIds.size > 0
                ? t.wishPlaces.map((wish) =>
                    removedWishActivityIds.has(wish.id)
                      ? removedWishActivityIds.get(wish.id)!.reduce(unlinkWishActivity, wish)
                      : wish,
                  )
                : t.wishPlaces,
            }
          })
          // 删的是当前激活天时，切到前一天（没有则第一天）
          const active = trips.find((t) => t.id === s.activeTripId)!
          const activeDayId = active.days.some((d) => d.id === s.activeDayId)
            ? s.activeDayId
            : active.days[Math.max(0, removedIndex - 1)]?.id ??
              active.days[0]?.id ??
              ''
          return { trips, activeDayId, selectedActivityId: null, editingActivityId: null }
        }),

      updateDay: (dayId, patch) =>
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId) return t
            const idx = t.days.findIndex((d) => d.id === dayId)
            if (idx === -1) return t
            const days = t.days.map((d) => (d.id === dayId ? { ...d, ...patch } : d))
            // 修改任意一天的标准日期后，后续日期始终按天连续顺延。
            // 这样能避免用户改了出发日或中间日期后，出现重复、断档或旧日期残留。
            if (patch.date && /^\d{4}-\d{2}-\d{2}$/.test(patch.date)) {
              for (let i = idx + 1; i < days.length; i++) {
                days[i] = { ...days[i], date: shiftDate(patch.date, i - idx) }
              }
            }
            return { ...t, days }
          }),
        })),

      updateActivity: (id, patch) =>
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id === s.activeTripId
              ? { ...t, activities: t.activities.map((a) => (a.id === id ? { ...a, ...patch } : a)) }
              : t,
          ),
        })),

      addCost: (activityId, cost) =>
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id === s.activeTripId
              ? {
                  ...t,
                  activities: t.activities.map((a) =>
                    a.id === activityId
                      ? { ...a, costs: [...a.costs, { ...cost, id: makeId('cost') }] }
                      : a,
                  ),
                }
              : t,
          ),
        })),

      updateCost: (activityId, costId, patch) =>
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id === s.activeTripId
              ? {
                  ...t,
                  activities: t.activities.map((a) =>
                    a.id === activityId
                      ? { ...a, costs: a.costs.map((c) => (c.id === costId ? { ...c, ...patch } : c)) }
                      : a,
                  ),
                }
              : t,
          ),
        })),

      removeCost: (activityId, costId) =>
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id === s.activeTripId
              ? {
                  ...t,
                  activities: t.activities.map((a) =>
                    a.id === activityId ? { ...a, costs: a.costs.filter((c) => c.id !== costId) } : a,
                  ),
                }
              : t,
          ),
        })),

      setBudget: (amount) =>
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id === s.activeTripId ? { ...t, totalBudget: amount } : t,
          ),
        })),

      // ── 想去清单 ──
      addWishPlace: (place) => {
        const id = makeId('wish')
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id === s.activeTripId ? { ...t, wishPlaces: [{ ...place, id }, ...t.wishPlaces] } : t,
          ),
        }))
        return id
      },

      removeWishPlace: (placeId) =>
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id === s.activeTripId
              ? {
                  ...t,
                  wishPlaces: t.wishPlaces.filter((place) => place.id !== placeId),
                  // 移出想去清单不应静默删除已排好的行程，只解除来源关联。
                  activities: t.activities.map((activity) =>
                    activity.sourceWishId === placeId
                      ? { ...activity, sourceWishId: undefined }
                      : activity,
                  ),
                }
              : t,
          ),
        })),

      reorderWishPlace: (placeId, targetPlaceId) =>
        set((s) => ({
          trips: s.trips.map((trip) => {
            if (trip.id !== s.activeTripId || placeId === targetPlaceId) return trip
            const fromIndex = trip.wishPlaces.findIndex((place) => place.id === placeId)
            const toIndex = trip.wishPlaces.findIndex((place) => place.id === targetPlaceId)
            if (fromIndex < 0 || toIndex < 0) return trip
            const wishPlaces = [...trip.wishPlaces]
            const [moved] = wishPlaces.splice(fromIndex, 1)
            wishPlaces.splice(toIndex, 0, moved)
            return { ...trip, wishPlaces }
          }),
        })),

      scheduleWishPlace: (placeId, dayId, values) => {
        const state = get()
        const trip = state.trips.find((item) => item.id === state.activeTripId)
        const place = trip?.wishPlaces.find((item) => item.id === placeId)
        if (!trip || !place || !trip.days.some((day) => day.id === dayId)) return null
        const activityId = makeId('activity')
        set((s) => ({
          trips: s.trips.map((item) =>
            item.id === s.activeTripId
              ? {
                  ...item,
                  wishPlaces: item.wishPlaces.map((wish) =>
                    wish.id === placeId
                      ? normalizeWishPlace({ ...wish, scheduledActivityIds: [...wishScheduledActivityIds(wish), activityId] })
                      : wish,
                  ),
                  activities: [
                    ...item.activities,
                    {
                      id: activityId,
                      dayId,
                      time: values.time,
                      title: values.title,
                      category: values.category,
                      location: values.location,
                      note: values.note,
                      geo: values.geo,
                      duration: values.duration,
                      durationMinutes: values.durationMinutes,
                      endTime: values.endTime,
                      costs: values.firstCost != null
                        ? [{ id: makeId('cost'), amount: values.firstCost }]
                        : [],
                      sourceWishId: placeId,
                    },
                  ],
                }
              : item,
          ),
          activeDayId: dayId,
          selectedActivityId: activityId,
          editingActivityId: null,
        }))
        return activityId
      },

      cancelWishSchedule: (placeId, activityId) =>
        set((s) => ({
          trips: s.trips.map((trip) => {
            if (trip.id !== s.activeTripId) return trip
            const place = trip.wishPlaces.find((wish) => wish.id === placeId)
            if (!place || !wishScheduledActivityIds(place).includes(activityId)) return trip
            return {
              ...trip,
              activities: trip.activities.filter(
                (activity) => activity.id !== activityId,
              ),
              wishPlaces: trip.wishPlaces.map((wish) =>
                wish.id === placeId ? unlinkWishActivity(wish, activityId) : wish,
              ),
            }
          }),
          selectedActivityId: s.selectedActivityId === activityId ? null : s.selectedActivityId,
          editingActivityId: s.editingActivityId === activityId ? null : s.editingActivityId,
        })),
    }))

export function extractPersistedState(s: TripState): PersistedTripState {
  return {
    trips: s.trips,
    deletedTrips: s.deletedTrips,
    activeTripId: s.activeTripId,
    amapJsKey: s.amapJsKey,
    mapDisplayProvider: s.mapDisplayProvider,
    mapRouteMode: s.mapRouteMode,
    agentServiceUrl: s.agentServiceUrl,
    agentAccessToken: s.agentAccessToken,
    agentConversations: s.agentConversations,
  }
}

export function migratePersistedState(persisted: unknown, version: number): Partial<PersistedTripState> {
  const state = persisted as
    | (Partial<PersistedTripState> & { trip?: unknown; theme?: unknown })
    | undefined
  if (!state) return {}
  // v5：移除已废弃的深色主题偏好，统一使用优化后的浅色界面。
  const { theme: _legacyTheme, ...stateWithoutTheme } = state
  // v4：为既有多旅程补上想去清单字段，并继续兼容更早的花费结构。
  if (stateWithoutTheme.trips) {
    // v11：将从未改名的旧关西示例换成东北大环线。
    // v12：为既有数据补上回收站。
    // v14：将未编辑的旧东北样例换成自驾环线。
    const replacingLegacySample = stateWithoutTheme.trips.some((trip) => trip.id === 'trip-kansai' && trip.name === '日本关西之旅（示例）')
    const trips = stateWithoutTheme.trips.map((trip) =>
      (trip.id === 'trip-kansai' && trip.name === '日本关西之旅（示例）') ||
      (version < 14 && isUneditedNortheastSample(trip)) ? seedTrip : migrateTrip(trip),
    )
    return {
      ...stateWithoutTheme,
      trips,
      deletedTrips: stateWithoutTheme.deletedTrips ?? [],
      activeTripId: replacingLegacySample && stateWithoutTheme.activeTripId === 'trip-kansai' ? seedTrip.id : stateWithoutTheme.activeTripId,
    }
  }
  // v2 及更早：单个 trip → 包装成数组
  if (stateWithoutTheme.trip) {
    const trip = migrateTrip(stateWithoutTheme.trip)
    return { ...stateWithoutTheme, trips: [trip], deletedTrips: stateWithoutTheme.deletedTrips ?? [], activeTripId: trip.id }
  }
  return stateWithoutTheme
}

// ── SQLite 持久化同步控制器 ──
let isApplyingRemote = false
let hasLoadedRemote = false
let lastSyncedFingerprint = ''
let lastServerUpdatedAt: string | null = null
let pendingPayload: { state: PersistedTripState; fingerprint: string } | null = null
let syncTimer: number | null = null
let writeQueue: Promise<void> = Promise.resolve()
let activeSyncInFlight = false

function clearSyncTimer() {
  if (syncTimer != null) {
    window.clearTimeout(syncTimer)
    syncTimer = null
  }
}

function enqueueRemoteSave(options?: { keepalive?: boolean }): Promise<void> {
  if (!pendingPayload) return writeQueue
  const target = pendingPayload
  pendingPayload = null

  const task = writeQueue.catch(() => undefined).then(async () => {
    activeSyncInFlight = true
    useTripStore.getState().setStorageMeta({ storageStatus: 'saving', storageError: null })
    try {
      const res = await replaceRemoteState(target.state, options)
      lastSyncedFingerprint = target.fingerprint
      lastServerUpdatedAt = res.updatedAt
      useTripStore.getState().setStorageMeta({
        storageDbPath: res.dbPath,
        lastSyncedAt: res.updatedAt,
        ...(pendingPayload ? {} : { storageStatus: 'ready', storageError: null }),
      })
    } catch (err) {
      if (!pendingPayload) pendingPayload = target
      useTripStore.getState().setStorageMeta({
        storageStatus: 'error',
        storageError: err instanceof Error ? err.message : '保存到本地 SQLite 失败',
      })
    } finally {
      activeSyncInFlight = false
    }
  })
  writeQueue = task
  return task
}

export async function loadRemoteStorage(
  isInitial = false,
  onMigrated?: (tripCount: number) => void,
): Promise<void> {
  try {
    let remote = await fetchRemoteState()

    if (!remote.initialized || !remote.state || remote.state.trips.length === 0) {
      const legacy = readLegacyLocalStorage(migratePersistedState)
      if (legacy) {
        remote = await replaceRemoteState(legacy)
        markLegacyLocalStorageMigrated()
        onMigrated?.(legacy.trips.length)
      } else {
        const initial = extractPersistedState(useTripStore.getState())
        remote = await replaceRemoteState(initial)
      }
    }

    if (remote.state) {
      hasLoadedRemote = true
      const shouldApply = isInitial || remote.updatedAt !== lastServerUpdatedAt
      if (shouldApply) {
        isApplyingRemote = true
        try {
          useTripStore.getState().hydrateFromRemote(remote.state, {
            dbPath: remote.dbPath,
            updatedAt: remote.updatedAt,
          })
          lastSyncedFingerprint = JSON.stringify(extractPersistedState(useTripStore.getState()))
          lastServerUpdatedAt = remote.updatedAt
        } finally {
          isApplyingRemote = false
        }
      } else {
        useTripStore.getState().setStorageMeta({
          storageHydrated: true,
          storageStatus: 'ready',
          storageError: null,
          storageDbPath: remote.dbPath,
          lastSyncedAt: remote.updatedAt,
        })
      }
    }
  } catch (err) {
    useTripStore.getState().setStorageMeta({
      storageHydrated: true,
      storageStatus: 'error',
      storageError: err instanceof Error ? err.message : '无法连接本地 SQLite 服务',
    })
  }
}

export function retryRemoteSync(): Promise<void> {
  clearSyncTimer()
  if (!hasLoadedRemote) return loadRemoteStorage(true)
  if (pendingPayload) return enqueueRemoteSave()
  return loadRemoteStorage(false)
}

export function initRemoteStorageSync(onMigrated?: (tripCount: number) => void): () => void {
  void loadRemoteStorage(true, onMigrated)

  const unsubscribe = useTripStore.subscribe((state) => {
    if (!state.storageHydrated || !hasLoadedRemote || isApplyingRemote) return
    const persisted = extractPersistedState(state)
    const fingerprint = JSON.stringify(persisted)
    if (fingerprint === lastSyncedFingerprint) return

    pendingPayload = { state: persisted, fingerprint }
    if (state.storageStatus !== 'saving') {
      useTripStore.getState().setStorageMeta({ storageStatus: 'saving', storageError: null })
    }
    clearSyncTimer()
    syncTimer = window.setTimeout(() => {
      syncTimer = null
      void enqueueRemoteSave()
    }, 200)
  })

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      clearSyncTimer()
      if (pendingPayload) void enqueueRemoteSave({ keepalive: true })
    } else if (document.visibilityState === 'visible') {
      if (pendingPayload) {
        clearSyncTimer()
        void enqueueRemoteSave()
      } else if (!activeSyncInFlight) {
        void loadRemoteStorage(false)
      }
    }
  }

  const onPageHide = () => {
    clearSyncTimer()
    if (pendingPayload) void enqueueRemoteSave({ keepalive: true })
  }

  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('pagehide', onPageHide)

  return () => {
    unsubscribe()
    clearSyncTimer()
    document.removeEventListener('visibilitychange', onVisibilityChange)
    window.removeEventListener('pagehide', onPageHide)
  }
}
