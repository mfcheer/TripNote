import { useEffect, useState } from 'react'
import Sidebar, { CreateTripDialog, MobileHeader } from './components/Sidebar'
import TripHome, { isOriginalExample, LAST_PERSONAL_TRIP_KEY } from './components/TripHome'
import MapView from './components/MapView'
import ArrangeView from './components/ArrangeView'
import WorkspaceView from './components/WorkspaceView'
import MobilePlanView from './components/MobilePlanView'
import SettingsView from './components/SettingsView'
import ConfirmDialog from './components/ConfirmDialog'
import Toast from './components/Toast'
import NavigationModal from './components/NavigationModal'
import { initRemoteStorageSync, retryRemoteSync, useActiveTrip, useTripStore } from './store'
import type { PlanTab } from './types'
import { exportTripImage } from './utils/exportTripImage'
import { useToastStore } from './components/toastStore'
import { CalendarIcon, DownloadIcon, MapIcon, PinIcon } from './components/Icons'
import AgentPlannerDialog from './components/AgentPlannerDialog'
import { flushScheduledBackup, scheduleLocalBackup, type BackupData } from './utils/localBackup'

const PLAN_TABS: { key: PlanTab; label: string; Icon: typeof CalendarIcon }[] = [
  { key: 'arrange', label: '编排', Icon: PinIcon },
  { key: 'timeline', label: '行程', Icon: CalendarIcon },
]

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export default function App() {
  const { view, planTab, setPlanTab, storageHydrated, storageError } = useTripStore()
  const trip = useActiveTrip()
  const [inWorkspace, setInWorkspace] = useState(() => window.location.hash === '#workspace')
  const [createFromHome, setCreateFromHome] = useState(false)
  const [restoreFromHome, setRestoreFromHome] = useState(false)
  // 兼容旧版遗留的 places / map / budget 标签：平板只保留行程与编排两个明确视图。
  const visiblePlanTab = planTab === 'arrange' ? 'arrange' : 'timeline'
  const [exportingImage, setExportingImage] = useState(false)
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [fullScreenMapDayId, setFullScreenMapDayId] = useState<string | null>(() => planTab === 'map' ? 'all' : null)
  const [agentPlannerOpen, setAgentPlannerOpen] = useState(false)

  useEffect(() => {
    return initRemoteStorageSync((count) => {
      useToastStore.getState().show(`已将原浏览器本地的 ${count} 个旅程自动迁移至本地 SQLite 数据库`)
    })
  }, [])

  useEffect(() => {
    if (!storageHydrated) return
    if (localStorage.getItem(LAST_PERSONAL_TRIP_KEY) !== trip.id && !isOriginalExample(trip)) {
      localStorage.setItem(LAST_PERSONAL_TRIP_KEY, trip.id)
    }
  }, [trip, storageHydrated])

  useEffect(() => {
    function syncPage() {
      const workspace = window.location.hash === '#workspace'
      setInWorkspace(workspace)
      if (!workspace) {
        setCreateFromHome(false)
        setRestoreFromHome(false)
        setFullScreenMapDayId(null)
        setAgentPlannerOpen(false)
      }
    }
    window.addEventListener('popstate', syncPage)
    window.addEventListener('hashchange', syncPage)
    return () => {
      window.removeEventListener('popstate', syncPage)
      window.removeEventListener('hashchange', syncPage)
    }
  }, [])

  function goHome() {
    const url = new URL(window.location.href)
    url.hash = ''
    window.history.pushState(null, '', url)
    setCreateFromHome(false)
    setRestoreFromHome(false)
    setFullScreenMapDayId(null)
    setAgentPlannerOpen(false)
    setInWorkspace(false)
  }

  function enterWorkspace(action: 'continue' | 'create' | 'restore', tripId?: string) {
    const store = useTripStore.getState()
    if (tripId && tripId !== store.activeTripId) store.switchTrip(tripId)
    store.setView(action === 'restore' ? 'settings' : 'plan')
    if (action !== 'restore') store.setPlanTab('timeline')
    setCreateFromHome(action === 'create')
    setRestoreFromHome(action === 'restore')
    setFullScreenMapDayId(null)
    window.history.pushState(null, '', '#workspace')
    setInWorkspace(true)
  }

  useEffect(() => {
    function onBeforeInstallPrompt(event: Event) {
      event.preventDefault()
      setInstallPrompt(event as BeforeInstallPromptEvent)
    }
    function onInstalled() {
      setInstallPrompt(null)
      useToastStore.getState().show('TripNote 已添加到设备')
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  function closeFullScreenMap() {
    setFullScreenMapDayId(null)
    if (planTab === 'map' || planTab === 'budget') setPlanTab('timeline')
  }

  useEffect(() => {
    if (!fullScreenMapDayId) return
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setFullScreenMapDayId(null)
      if (planTab === 'map' || planTab === 'budget') setPlanTab('timeline')
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [fullScreenMapDayId, planTab, setPlanTab])

  useEffect(() => {
    if (!storageHydrated) return
    function toBackupData(state: ReturnType<typeof useTripStore.getState>): BackupData {
      return {
        trips: state.trips,
        deletedTrips: state.deletedTrips,
        activeTripId: state.activeTripId,
        mapRouteMode: state.mapRouteMode,
        amapJsKey: state.amapJsKey,
        mapDisplayProvider: state.mapDisplayProvider,
        agentServiceUrl: state.agentServiceUrl,
        agentAccessToken: state.agentAccessToken,
      }
    }
    scheduleLocalBackup(toBackupData(useTripStore.getState()))
    const unsubscribe = useTripStore.subscribe((state) => {
      if (!state.storageHydrated) return
      scheduleLocalBackup(toBackupData(state))
    })
    const retryOnFocus = () => { void flushScheduledBackup() }
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') void flushScheduledBackup()
    }
    document.addEventListener('visibilitychange', flushWhenHidden)
    window.addEventListener('focus', retryOnFocus)
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', flushWhenHidden)
      window.removeEventListener('focus', retryOnFocus)
      void flushScheduledBackup()
    }
  }, [storageHydrated])

  async function downloadImage() {
    setExportingImage(true)
    try {
      await exportTripImage(trip)
      useToastStore.getState().show('行程图片已开始下载')
    } catch {
      useToastStore.getState().show('图片导出失败，请稍后重试', { tone: 'error' })
    } finally {
      setExportingImage(false)
    }
  }

  async function installApp() {
    if (!installPrompt) return
    await installPrompt.prompt()
    const choice = await installPrompt.userChoice
    if (choice.outcome === 'dismissed') setInstallPrompt(null)
  }

  const syncErrorBanner = storageError ? (
    <div role="alert" className="flex shrink-0 items-center justify-between gap-3 border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
      <span className="truncate">本地 SQLite 同步异常：{storageError}</span>
      <button
        type="button"
        onClick={() => void retryRemoteSync()}
        className="shrink-0 rounded-lg border border-red-200 bg-white px-2.5 py-1 font-medium text-red-700 transition-colors hover:bg-red-50"
      >
        重试
      </button>
    </div>
  ) : null

  if (!storageHydrated) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-bg text-sm text-text-muted">
        正在加载本地数据…
      </div>
    )
  }

  if (!inWorkspace) {
    return (
      <div className="flex h-full w-full flex-col overflow-hidden">
        {syncErrorBanner}
        <div className="min-h-0 flex-1 overflow-hidden">
          <TripHome onStart={() => enterWorkspace('create')} onContinue={(tripId) => enterWorkspace('continue', tripId)} onRestore={() => enterWorkspace('restore')} />
        </div>
        <Toast />
      </div>
    )
  }

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-bg">
      {syncErrorBanner}
      <div className="flex min-h-0 w-full flex-1 overflow-hidden" aria-hidden={fullScreenMapDayId ? true : undefined} inert={fullScreenMapDayId ? true : undefined}>
      {view !== 'plan' && <Sidebar onGoHome={goHome} />}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <MobileHeader onExport={downloadImage} exporting={exportingImage} onOpenAgent={() => setAgentPlannerOpen(true)} onGoHome={goHome} />
        {view === 'plan' && (
          <>
            {/* 平板采用双栏编排与连续行程两个明确视图，避免标签切换后内容无变化。 */}
            <div className="trip-topbar hidden h-[52px] shrink-0 items-end justify-between px-7 md:flex lg:hidden">
              <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto">
                <button type="button" onClick={goHome} className="shrink-0 rounded-lg px-3 py-2 text-sm text-text-muted hover:bg-surface">首页</button>
                {PLAN_TABS.map(({ key, label, Icon }) => {
                  const active = visiblePlanTab === key
                  return (
                    <button
                      key={key}
                      onClick={() => setPlanTab(key)}
                      className={`relative flex shrink-0 items-center gap-1.5 px-3 pb-3 pt-2 text-sm transition-colors ${
                        active ? 'font-semibold text-text' : 'text-text-muted hover:text-text'
                      }`}
                    >
                      <Icon size={14} /> {label}
                      {active && <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-action" />}
                    </button>
                  )
                })}
              </div>
              <div className="flex items-center gap-1.5 pb-2.5">
                {installPrompt && (
                  <button
                    onClick={installApp}
                    className="rounded-md px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent-soft"
                    title="将 TripNote 添加到设备"
                  >
                    安装应用
                  </button>
                )}
                <button
                  onClick={downloadImage}
                  disabled={exportingImage}
                  className="flex items-center gap-1.5 rounded-xl border border-border/80 bg-white/80 px-2.5 py-1.5 text-xs font-medium text-text-muted shadow-card backdrop-blur-sm transition-colors hover:border-accent/50 hover:text-text disabled:cursor-wait disabled:opacity-60"
                >
                  <DownloadIcon size={13} /> {exportingImage ? '生成中…' : '导出行程卡片'}
                </button>
              </div>
            </div>
            <div className="hidden min-h-0 min-w-0 flex-1 overflow-hidden lg:block">
              <WorkspaceView onExport={downloadImage} exporting={exportingImage} onOpenFullMap={() => setFullScreenMapDayId('all')} onOpenAgent={() => setAgentPlannerOpen(true)} onGoHome={goHome} />
            </div>
            <div className="min-h-0 min-w-0 flex-1 overflow-hidden lg:hidden">
              {visiblePlanTab === 'timeline' && (
                <div className="h-full overflow-y-auto">
                  <MobilePlanView onOpenFullMap={() => setFullScreenMapDayId('all')} />
                </div>
              )}
              {visiblePlanTab === 'arrange' && <ArrangeView />}
            </div>
          </>
        )}
        {view === 'settings' && (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <SettingsView canInstall={!!installPrompt} onInstall={installApp} focusBackup={restoreFromHome} />
          </div>
        )}
      </main>
      </div>
      {fullScreenMapDayId && (
        <section role="dialog" aria-modal="true" className="fixed inset-0 z-[1000] flex flex-col bg-bg" aria-label="完整行程地图">
          <header className="trip-topbar mobile-safe-top flex min-h-[58px] shrink-0 items-center gap-3 px-3 sm:px-5">
            <button
              onClick={closeFullScreenMap}
              className="shrink-0 rounded-xl border border-border/80 bg-white/80 px-3 py-2 text-sm font-medium text-text-muted transition-colors hover:border-accent/50 hover:text-text"
            >
              返回行程
            </button>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-text">{trip.name}</div>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-text-faint"><MapIcon size={12} /> 完整行程地图</div>
            </div>
            <span className="hidden shrink-0 text-xs text-text-faint sm:inline">Esc 关闭</span>
          </header>
          <div className="min-h-0 flex-1">
            <MapView
              initialDayId={fullScreenMapDayId}
              onOpenActivity={closeFullScreenMap}
            />
          </div>
        </section>
      )}
      {agentPlannerOpen && <AgentPlannerDialog onClose={() => setAgentPlannerOpen(false)} onOpenSettings={() => { setAgentPlannerOpen(false); useTripStore.getState().setView('settings') }} />}
      {createFromHome && <CreateTripDialog onClose={() => setCreateFromHome(false)} />}
      <ConfirmDialog />
      <Toast />
      <NavigationModal />
    </div>
  )
}
