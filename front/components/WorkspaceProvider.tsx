'use client'

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { MotionConfig } from 'framer-motion'
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react'
import { API_BASE, apiUrl } from '@/lib/api'
import { createSSEWithBackoff } from '@/lib/sse'

export type PlatformId = 'boss' | 'liepin' | '51job' | 'zhilian'

export interface PlatformRuntime {
  loggedIn: boolean
  running: boolean
  checking: boolean
}

export type LogCategory = 'delivered' | 'ai' | 'filtered' | 'scan' | 'error' | 'warning' | 'system'

export interface DeliveryEvent {
  id: string
  platform: PlatformId
  type: string
  category: LogCategory
  message: string
  current?: number | null
  total?: number | null
  timestamp: number
}

export interface ToastItem {
  id: string
  type: 'success' | 'error' | 'info' | 'warning'
  title: string
  description?: string
}

interface WorkspaceContextValue {
  backendStatus: 'checking' | 'online' | 'degraded' | 'offline'
  platforms: Record<PlatformId, PlatformRuntime>
  activePlatforms: PlatformId[]
  events: DeliveryEvent[]
  sseConnected: boolean
  startPlatform: (platform: PlatformId) => Promise<boolean>
  stopPlatform: (platform: PlatformId) => Promise<boolean>
  stopAllRunning: () => Promise<void>
  refreshStatuses: () => Promise<void>
  clearEvents: () => void
  pushEvent: (event: Omit<DeliveryEvent, 'id' | 'category'>) => void
  toast: (item: Omit<ToastItem, 'id'>) => void
  setPlatformLoginLocal: (platform: PlatformId, loggedIn: boolean) => void
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)

export const PLATFORM_META: Record<
  PlatformId,
  { name: string; shortName: string; href: string; primary?: boolean; legacy?: boolean }
> = {
  boss: { name: 'BOSS 直聘', shortName: 'BOSS', href: '/boss', primary: true },
  liepin: { name: '猎聘', shortName: '猎聘', href: '/liepin', primary: true },
  '51job': { name: '前程无忧', shortName: '51job', href: '/51job', legacy: true },
  zhilian: { name: '智联招聘', shortName: '智联', href: '/zhilian', legacy: true },
}

export function classifyLogMessage(type: string, message: string): LogCategory {
  const lowerType = (type || '').toLowerCase()
  if (lowerType === 'error' || /失败|异常|报错|错误|超时/.test(message)) return 'error'
  if (lowerType === 'warning' || /警告|跳过|未登录|上限|停止/.test(message)) {
    if (/过滤|黑名单|不活跃|跳过|不匹配|猎头/.test(message)) return 'filtered'
    return 'warning'
  }
  if (/已投递|投递成功|发起.*聊天|打招呼成功|发送简历|完成.*聊天/.test(message) || lowerType === 'success') {
    return 'delivered'
  }
  if (/AI|招呼语|匹配度|生成|大模型|提示词/i.test(message)) return 'ai'
  if (/过滤|黑名单|不活跃|跳过|排除/.test(message)) return 'filtered'
  if (/扫描|搜索|抓取|正在处理|第\s*\d+|岗位|职位/.test(message) || lowerType === 'progress') return 'scan'
  return 'system'
}

function normalizePlatform(raw?: string): PlatformId {
  const v = (raw || '').toLowerCase()
  if (v === 'liepin') return 'liepin'
  if (v === '51job' || v === 'job51') return '51job'
  if (v === 'zhilian') return 'zhilian'
  return 'boss'
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [backendStatus, setBackendStatus] = useState<'checking' | 'online' | 'degraded' | 'offline'>('checking')
  const [platforms, setPlatforms] = useState<Record<PlatformId, PlatformRuntime>>({
    boss: { loggedIn: false, running: false, checking: true },
    liepin: { loggedIn: false, running: false, checking: true },
    '51job': { loggedIn: false, running: false, checking: true },
    zhilian: { loggedIn: false, running: false, checking: true },
  })
  const [events, setEvents] = useState<DeliveryEvent[]>([])
  const [sseConnected, setSseConnected] = useState(false)
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const eventSeq = useRef(0)

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback(
    (item: Omit<ToastItem, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((prev) => [...prev.slice(-3), { ...item, id }])
      window.setTimeout(() => dismissToast(id), 4200)
    },
    [dismissToast]
  )

  const pushEvent = useCallback((raw: Omit<DeliveryEvent, 'id' | 'category'>) => {
    eventSeq.current += 1
    const category = classifyLogMessage(raw.type, raw.message)
    const entry: DeliveryEvent = {
      ...raw,
      id: `evt-${Date.now()}-${eventSeq.current}`,
      category,
    }
    setEvents((prev) => [entry, ...prev].slice(0, 180))
  }, [])

  const clearEvents = useCallback(() => setEvents([]), [])

  const setPlatformLoginLocal = useCallback((platform: PlatformId, loggedIn: boolean) => {
    setPlatforms((prev) => ({
      ...prev,
      [platform]: {
        ...prev[platform],
        loggedIn,
        running: loggedIn ? prev[platform].running : false,
        checking: false,
      },
    }))
  }, [])

  const checkHealth = useCallback(async () => {
    try {
      const controller = new AbortController()
      const timer = window.setTimeout(() => controller.abort(), 3500)
      let response = await fetch(apiUrl('/api/health'), { signal: controller.signal })
      if (response.status === 404) {
        response = await fetch(apiUrl('/actuator/health'), { signal: controller.signal })
      }
      window.clearTimeout(timer)
      if (!response.ok) {
        setBackendStatus('offline')
        return false
      }
      const data = await response.json().catch(() => ({}))
      const val = String(data.status || data.state || '').toUpperCase()
      if (['UP', 'HEALTHY', 'OK'].includes(val) || data.success === true) {
        setBackendStatus('online')
        return true
      }
      setBackendStatus(['WARN', 'DEGRADED'].includes(val) ? 'degraded' : 'online')
      return true
    } catch {
      setBackendStatus('offline')
      return false
    }
  }, [])

  const refreshStatuses = useCallback(async () => {
    const endpoints: [PlatformId, string][] = [
      ['boss', '/api/boss/status'],
      ['liepin', '/api/liepin/status'],
      ['51job', '/api/51job/status'],
      ['zhilian', '/api/zhilian/status'],
    ]
    const results = await Promise.allSettled(
      endpoints.map(async ([id, path]) => {
        const res = await fetch(apiUrl(path))
        if (!res.ok) throw new Error('status error')
        const data = await res.json()
        return {
          id,
          running: Boolean(data.isRunning ?? data.running),
          loggedIn: data.isLoggedIn !== undefined ? Boolean(data.isLoggedIn) : undefined,
        }
      })
    )

    setPlatforms((prev) => {
      const next = { ...prev }
      results.forEach((result) => {
        if (result.status === 'fulfilled') {
          const { id, running, loggedIn } = result.value
          next[id] = {
            ...next[id],
            running,
            loggedIn: loggedIn !== undefined ? loggedIn : next[id].loggedIn,
            checking: false,
          }
        }
      })
      return next
    })
  }, [])

  // Health polling
  useEffect(() => {
    void checkHealth().then((online) => {
      if (online) void refreshStatuses()
      else {
        setPlatforms((prev) => ({
          boss: { ...prev.boss, checking: false },
          liepin: { ...prev.liepin, checking: false },
          '51job': { ...prev['51job'], checking: false },
          zhilian: { ...prev.zhilian, checking: false },
        }))
      }
    })
    const timer = window.setInterval(() => {
      void checkHealth()
    }, 20000)
    return () => window.clearInterval(timer)
  }, [checkHealth, refreshStatuses])

  // Adaptive status polling (faster while any platform is delivering)
  const anyRunning = useMemo(
    () => Object.values(platforms).some((p) => p.running),
    [platforms]
  )

  useEffect(() => {
    if (backendStatus === 'offline') return
    const timer = window.setInterval(() => {
      void refreshStatuses()
    }, anyRunning ? 3500 : 12000)
    return () => window.clearInterval(timer)
  }, [backendStatus, anyRunning, refreshStatuses])

  // Global SSE for login statuses across all 4 channels
  useEffect(() => {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return
    const loginClient = createSSEWithBackoff(`${API_BASE}/api/jobs/login-status/stream`, {
      onError: () => {
        setPlatforms((prev) => ({
          boss: { ...prev.boss, checking: false },
          liepin: { ...prev.liepin, checking: false },
          '51job': { ...prev['51job'], checking: false },
          zhilian: { ...prev.zhilian, checking: false },
        }))
      },
      listeners: [
        {
          name: 'connected',
          handler: (event) => {
            try {
              const data = JSON.parse(event.data)
              setPlatforms((prev) => ({
                boss: { ...prev.boss, loggedIn: Boolean(data.bossLoggedIn), checking: false },
                liepin: { ...prev.liepin, loggedIn: Boolean(data.liepinLoggedIn), checking: false },
                '51job': { ...prev['51job'], loggedIn: Boolean(data.job51LoggedIn), checking: false },
                zhilian: { ...prev.zhilian, loggedIn: Boolean(data.zhilianLoggedIn), checking: false },
              }))
            } catch {
              // ignore malformed payload
            }
          },
        },
        {
          name: 'login-status',
          handler: (event) => {
            try {
              const data = JSON.parse(event.data)
              const id = normalizePlatform(data.platform)
              setPlatforms((prev) => ({
                ...prev,
                [id]: { ...prev[id], loggedIn: Boolean(data.isLoggedIn), checking: false },
              }))
            } catch {
              // ignore
            }
          },
        },
        { name: 'ping', handler: () => {} },
      ],
    })

    const bossStream = createSSEWithBackoff(`${API_BASE}/api/boss/stream`, {
      onOpen: () => setSseConnected(true),
      onError: () => setSseConnected(false),
      listeners: [
        {
          name: 'connected',
          handler: () => {
            setSseConnected(true)
          },
        },
        {
          name: 'progress',
          handler: (event) => {
            try {
              const payload = JSON.parse(event.data)
              const platform = normalizePlatform(payload.platform || 'boss')
              const msg = String(payload.message || '')
              const type = String(payload.type || 'info')
              pushEvent({
                platform,
                type,
                message: msg,
                current: payload.current ?? null,
                total: payload.total ?? null,
                timestamp: payload.timestamp || Date.now(),
              })
              if (type === 'success' || /投递任务完成/.test(msg)) {
                setPlatforms((prev) => ({
                  ...prev,
                  [platform]: { ...prev[platform], running: false },
                }))
              }
            } catch {
              // ignore
            }
          },
        },
      ],
    })

    const job51Stream = createSSEWithBackoff(`${API_BASE}/api/51job/stream`, {
      listeners: [
        {
          name: 'progress',
          handler: (event) => {
            try {
              const payload = JSON.parse(event.data)
              const msg = String(payload.message || '')
              const type = String(payload.type || 'info')
              pushEvent({
                platform: '51job',
                type,
                message: msg,
                current: payload.current ?? null,
                total: payload.total ?? null,
                timestamp: payload.timestamp || Date.now(),
              })
            } catch {
              // ignore
            }
          },
        },
      ],
    })

    return () => {
      loginClient.close()
      bossStream.close()
      job51Stream.close()
    }
  }, [pushEvent])

  const startPlatform = useCallback(
    async (platform: PlatformId): Promise<boolean> => {
      const label = PLATFORM_META[platform].name
      try {
        const res = await fetch(apiUrl(`/api/${platform}/start`), { method: 'POST' })
        const data = await res.json().catch(() => ({}))
        if (res.ok && data.success !== false) {
          setPlatforms((prev) => ({
            ...prev,
            [platform]: { ...prev[platform], running: true },
          }))
          pushEvent({
            platform,
            type: 'info',
            message: `已启动 ${label} 自动投递引擎`,
            timestamp: Date.now(),
          })
          toast({ type: 'success', title: `${label} 投递已启动`, description: '正在后台执行筛选与投递，可在实时事件流查看进展' })
          return true
        }
        toast({
          type: 'error',
          title: `无法启动 ${label}`,
          description: data.message || '请确认已登录该平台且没有重复任务运行',
        })
        return false
      } catch {
        toast({
          type: 'error',
          title: '连接后端服务失败',
          description: `无法访问 ${API_BASE}，请先运行本地后端服务`,
        })
        return false
      }
    },
    [pushEvent, toast]
  )

  const stopPlatform = useCallback(
    async (platform: PlatformId): Promise<boolean> => {
      const label = PLATFORM_META[platform].name
      try {
        const res = await fetch(apiUrl(`/api/${platform}/stop`), { method: 'POST' })
        const data = await res.json().catch(() => ({}))
        setPlatforms((prev) => ({
          ...prev,
          [platform]: { ...prev[platform], running: false },
        }))
        pushEvent({
          platform,
          type: 'warning',
          message: `已发送停止指令：${label}`,
          timestamp: Date.now(),
        })
        toast({
          type: res.ok && data.success !== false ? 'info' : 'warning',
          title: `已停止 ${label} 投递`,
          description: data.message || '停止信号已下发',
        })
        return true
      } catch {
        setPlatforms((prev) => ({
          ...prev,
          [platform]: { ...prev[platform], running: false },
        }))
        toast({ type: 'error', title: `停止 ${label} 失败`, description: '后端连接异常，已重置界面状态' })
        return false
      }
    },
    [pushEvent, toast]
  )

  const activePlatforms = useMemo(
    () => (Object.keys(platforms) as PlatformId[]).filter((id) => platforms[id].running),
    [platforms]
  )

  const stopAllRunning = useCallback(async () => {
    await Promise.all(activePlatforms.map((id) => stopPlatform(id)))
  }, [activePlatforms, stopPlatform])

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      backendStatus,
      platforms,
      activePlatforms,
      events,
      sseConnected,
      startPlatform,
      stopPlatform,
      stopAllRunning,
      refreshStatuses,
      clearEvents,
      pushEvent,
      toast,
      setPlatformLoginLocal,
    }),
    [
      backendStatus,
      platforms,
      activePlatforms,
      events,
      sseConnected,
      startPlatform,
      stopPlatform,
      stopAllRunning,
      refreshStatuses,
      clearEvents,
      pushEvent,
      toast,
      setPlatformLoginLocal,
    ]
  )

  return (
    <MotionConfig reducedMotion="user">
      <WorkspaceContext.Provider value={value}>
        {children}
      {/* Global Precision Toast Stack */}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[360px] max-w-[calc(100vw-2rem)] flex-col gap-2"
        aria-live="polite"
      >
        {toasts.map((item) => {
          const Icon =
            item.type === 'success'
              ? CheckCircle2
              : item.type === 'error'
                ? AlertCircle
                : item.type === 'warning'
                  ? AlertTriangle
                  : Info
          const tone =
            item.type === 'success'
              ? 'border-emerald-500/30 bg-card text-foreground [&_.toast-icon]:text-emerald-600 dark:[&_.toast-icon]:text-emerald-400'
              : item.type === 'error'
                ? 'border-red-500/30 bg-card text-foreground [&_.toast-icon]:text-red-600 dark:[&_.toast-icon]:text-red-400'
                : item.type === 'warning'
                  ? 'border-amber-500/30 bg-card text-foreground [&_.toast-icon]:text-amber-600 dark:[&_.toast-icon]:text-amber-400'
                  : 'border-primary/30 bg-card text-foreground [&_.toast-icon]:text-primary'
          return (
            <div
              key={item.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-lg border px-3.5 py-3 shadow-lg backdrop-blur-sm transition-all ${tone}`}
              role="status"
            >
              <Icon className="toast-icon mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-snug">{item.title}</p>
                {item.description && (
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{item.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                className="inline-flex min-h-[44px] min-w-[44px] -mr-2 -mt-2 items-center justify-center rounded-full text-muted-foreground transition-colors [@media(hover:hover)]:hover:bg-muted [@media(hover:hover)]:hover:text-foreground"
                aria-label="关闭提示"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )
        })}
      </div>
      </WorkspaceContext.Provider>
    </MotionConfig>
  )
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return ctx
}
