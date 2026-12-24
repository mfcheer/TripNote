import type { AgentConversationTurn, DeletedTrip, Trip } from '../types'

const LEGACY_STORAGE_KEY = 'tripnote-store'
const MIGRATED_FLAG_KEY = 'tripnote_sqlite_migrated_v1'

export interface PersistedTripState {
  trips: Trip[]
  deletedTrips: DeletedTrip[]
  activeTripId: string
  amapJsKey: string
  mapDisplayProvider: 'amap' | 'osm'
  mapRouteMode: 'direct' | 'walking'
  agentServiceUrl: string
  agentAccessToken: string
  agentConversations: Record<string, AgentConversationTurn[]>
}

export interface RemoteStateResponse {
  initialized: boolean
  version: number
  updatedAt: string | null
  dbPath: string
  state: PersistedTripState | null
}

async function apiRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  })
  if (!res.ok) {
    let msg = `请求失败 (${res.status})`
    try {
      const data = (await res.json()) as { error?: string }
      if (data?.error) msg = data.error
    } catch {
      // Ignore parse error
    }
    throw new Error(msg)
  }
  return (await res.json()) as T
}

export async function fetchRemoteState(): Promise<RemoteStateResponse> {
  return apiRequest<RemoteStateResponse>('/api/state', { cache: 'no-store' })
}

export async function replaceRemoteState(
  state: PersistedTripState,
  options?: { keepalive?: boolean },
): Promise<RemoteStateResponse> {
  const body = JSON.stringify(state)
  // Browser fetch keepalive has a ~64KB limit; only enable it for small payloads.
  const keepalive = Boolean(options?.keepalive && body.length < 60_000)
  return apiRequest<RemoteStateResponse>('/api/state', {
    method: 'PUT',
    body,
    keepalive,
  })
}

/**
 * Reads any pre-existing browser localStorage store (Zustand persist format)
 * so it can be migrated once into the local SQLite database on first boot.
 */
export function readLegacyLocalStorage(
  migrateFn: (persisted: unknown, version: number) => Partial<PersistedTripState>,
): PersistedTripState | null {
  try {
    if (localStorage.getItem(MIGRATED_FLAG_KEY) === '1') return null
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { state?: unknown; version?: number }
    if (!parsed || typeof parsed !== 'object' || !parsed.state) return null
    const migrated = migrateFn(parsed.state, typeof parsed.version === 'number' ? parsed.version : 0)
    if (!Array.isArray(migrated.trips) || migrated.trips.length === 0) return null
    const activeTripId =
      typeof migrated.activeTripId === 'string' && migrated.trips.some((t) => t.id === migrated.activeTripId)
        ? migrated.activeTripId
        : migrated.trips[0].id
    return {
      trips: migrated.trips,
      deletedTrips: Array.isArray(migrated.deletedTrips) ? migrated.deletedTrips : [],
      activeTripId,
      amapJsKey: typeof migrated.amapJsKey === 'string' ? migrated.amapJsKey : '',
      mapDisplayProvider: migrated.mapDisplayProvider === 'amap' ? 'amap' : 'osm',
      mapRouteMode: migrated.mapRouteMode === 'walking' ? 'walking' : 'direct',
      agentServiceUrl: typeof migrated.agentServiceUrl === 'string' ? migrated.agentServiceUrl : '',
      agentAccessToken: typeof migrated.agentAccessToken === 'string' ? migrated.agentAccessToken : '',
      agentConversations:
        migrated.agentConversations && typeof migrated.agentConversations === 'object'
          ? migrated.agentConversations
          : {},
    }
  } catch {
    return null
  }
}

export function markLegacyLocalStorageMigrated(): void {
  try {
    localStorage.setItem(MIGRATED_FLAG_KEY, '1')
  } catch {
    // Ignore storage errors
  }
}
