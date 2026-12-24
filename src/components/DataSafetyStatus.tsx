import { useEffect, useState } from 'react'
import { useTripStore } from '../store'
import { getBackupWriteStatus, getLastPortableBackupAt, getLocalBackupStatus, listenForBackupStatusChanges, type LocalBackupStatus } from '../utils/localBackup'

function backupCopy(
  storageStatus: 'loading' | 'ready' | 'saving' | 'error',
  lastSyncedAt: string | null,
  status: LocalBackupStatus | null,
  portableBackupAt?: string,
) {
  if (storageStatus === 'error') return '本地 SQLite 同步异常 · 点击查看'
  if (storageStatus === 'saving') return '正在保存到本地 SQLite…'
  if (status?.configured && status.permission === 'granted') {
    return status.lastBackupAt
      ? `本地 SQLite · 已自动备份 ${new Date(status.lastBackupAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}`
      : '本地 SQLite · 已连接自动备份文件夹'
  }
  if (status?.configured) return '本地 SQLite · 自动备份需要重新授权'
  if (lastSyncedAt) {
    return `已存本地 SQLite · ${new Date(lastSyncedAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}`
  }
  if (portableBackupAt) {
    return `已生成备份 · ${new Date(portableBackupAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}`
  }
  return '已存本地 SQLite 数据库'
}

export default function DataSafetyStatus({ onOpenSettings }: { onOpenSettings: () => void }) {
  const storageStatus = useTripStore((s) => s.storageStatus)
  const lastSyncedAt = useTripStore((s) => s.lastSyncedAt)
  const [status, setStatus] = useState<LocalBackupStatus | null>(null)
  const [portableBackupAt, setPortableBackupAt] = useState(() => getLastPortableBackupAt())
  const [writeStatus, setWriteStatus] = useState(getBackupWriteStatus)

  useEffect(() => {
    const refresh = () => {
      void getLocalBackupStatus().then(setStatus)
      setPortableBackupAt(getLastPortableBackupAt())
      setWriteStatus(getBackupWriteStatus())
    }
    refresh()
    return listenForBackupStatusChanges(refresh)
  }, [])

  const pendingCopy = status?.configured ? ({ pending: '已存 SQLite · 等待文件备份', writing: '已存 SQLite · 正在写入文件', permission: '已存 SQLite · 备份需要授权', error: '已存 SQLite · 文件备份失败' } as Record<string, string>)[writeStatus.state] : undefined
  const protectedData = storageStatus === 'ready' && !pendingCopy
  return (
    <button onClick={onOpenSettings} className="flex w-full items-center justify-between gap-3 border-t border-border/70 px-3 py-2.5 text-left hover:bg-surface">
      <span className="min-w-0">
        <span className="block text-xs font-medium text-text-muted">数据与备份</span>
        <span className={`mt-0.5 block truncate text-xs ${storageStatus === 'error' ? 'text-danger' : protectedData ? 'text-accent-hover' : 'text-text-faint'}`}>
          {pendingCopy || backupCopy(storageStatus, lastSyncedAt, status, portableBackupAt)}
        </span>
      </span>
      <span className="shrink-0 text-xs text-text-faint">›</span>
    </button>
  )
}
