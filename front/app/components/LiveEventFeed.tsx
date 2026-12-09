'use client'

import React, { useMemo, useState } from 'react'
import {
  CheckCircle2,
  Sparkles,
  Filter,
  AlertCircle,
  AlertTriangle,
  ScanLine,
  Terminal,
  List,
  Trash2,
  Radio,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  PLATFORM_META,
  type DeliveryEvent,
  type LogCategory,
  type PlatformId,
} from '@/components/WorkspaceProvider'

const CATEGORY_META: Record<
  LogCategory,
  { label: string; badgeClass: string; icon: typeof CheckCircle2 }
> = {
  delivered: {
    label: 'Delivered',
    badgeClass: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-400',
    icon: CheckCircle2,
  },
  ai: {
    label: 'AI Draft',
    badgeClass: 'border-white/20 bg-white/[0.07] text-white',
    icon: Sparkles,
  },
  filtered: {
    label: 'Filtered',
    badgeClass: 'border-white/12 bg-white/[0.04] text-[#a1a4a5]',
    icon: Filter,
  },
  scan: {
    label: 'Scan',
    badgeClass: 'border-white/12 bg-white/[0.03] text-[#c4c8ca]',
    icon: ScanLine,
  },
  warning: {
    label: 'Warn',
    badgeClass: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    icon: AlertTriangle,
  },
  error: {
    label: 'Error',
    badgeClass: 'border-rose-500/35 bg-rose-500/12 text-rose-300',
    icon: AlertCircle,
  },
  system: {
    label: 'System',
    badgeClass: 'border-white/10 bg-white/[0.03] text-[#878d8f]',
    icon: Radio,
  },
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString('zh-CN', { hour12: false })
}

interface LiveEventFeedProps {
  events: DeliveryEvent[]
  sseConnected: boolean
  platformFilter?: PlatformId
  onClear?: () => void
  maxHeightClass?: string
  emptyHint?: string
}

export default function LiveEventFeed({
  events,
  sseConnected,
  platformFilter,
  onClear,
  maxHeightClass = 'max-h-[440px]',
  emptyHint = '等待引擎点火。启动任一渠道后，AI 扫描、过滤与打招呼事件将实时推流至此。',
}: LiveEventFeedProps) {
  const [viewMode, setViewMode] = useState<'structured' | 'terminal'>('structured')
  const [categoryFilter, setCategoryFilter] = useState<'all' | LogCategory>('all')

  const scopedEvents = useMemo(() => {
    return events.filter((e) => {
      if (platformFilter && e.platform !== platformFilter) return false
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false
      return true
    })
  }, [events, platformFilter, categoryFilter])

  const counts = useMemo(() => {
    const base = platformFilter ? events.filter((e) => e.platform === platformFilter) : events
    return {
      all: base.length,
      delivered: base.filter((e) => e.category === 'delivered').length,
      ai: base.filter((e) => e.category === 'ai').length,
      filtered: base.filter((e) => e.category === 'filtered').length,
      error: base.filter((e) => e.category === 'error').length,
    }
  }, [events, platformFilter])

  return (
    <div className="obsidian-glass flex flex-col overflow-hidden rounded-3xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-6 py-4">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 text-sm font-medium text-white">
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                sseConnected ? 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.85)]' : 'bg-white/25'
              )}
            />
            实时执行日志
          </span>
          <span className="font-mono-data rounded-lg border border-white/[0.09] bg-white/[0.03] px-2 py-0.5 text-[10.5px] text-[#878d8f]">
            {sseConnected ? 'HTTP 200 · SSE' : 'STANDBY'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-full border border-white/[0.09] bg-black p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('structured')}
              className={cn(
                'inline-flex min-h-[44px] sm:min-h-[30px] items-center gap-1 rounded-full px-3 text-[11px] font-medium transition-colors',
                viewMode === 'structured'
                  ? 'bg-white/12 text-white'
                  : 'text-[#8c9296] [@media(hover:hover)]:hover:text-white'
              )}
            >
              <List className="h-3 w-3" aria-hidden="true" /> 事件流
            </button>
            <button
              type="button"
              onClick={() => setViewMode('terminal')}
              className={cn(
                'inline-flex min-h-[44px] sm:min-h-[30px] items-center gap-1 rounded-full px-3 text-[11px] font-medium transition-colors',
                viewMode === 'terminal'
                  ? 'bg-white/12 text-white'
                  : 'text-[#8c9296] [@media(hover:hover)]:hover:text-white'
              )}
            >
              <Terminal className="h-3 w-3" aria-hidden="true" /> 终端
            </button>
          </div>
          {onClear && events.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex min-h-[44px] sm:min-h-[30px] items-center gap-1 rounded-full border border-white/[0.09] px-3 text-[11px] text-[#8c9296] transition-colors [@media(hover:hover)]:hover:bg-white/[0.05] [@media(hover:hover)]:hover:text-white"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" /> 清空
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.06] px-6 py-2">
        {(
          [
            ['all', `全部 ${counts.all}`],
            ['delivered', `已投递 ${counts.delivered}`],
            ['ai', `AI 生成 ${counts.ai}`],
            ['filtered', `已拦截 ${counts.filtered}`],
            ['error', `异常 ${counts.error}`],
          ] as const
        ).map(([key, text]) => (
          <button
            key={key}
            type="button"
            onClick={() => setCategoryFilter(key)}
            className={cn(
              'font-mono-data inline-flex min-h-[44px] sm:min-h-[30px] items-center rounded-full px-3 text-[11px] font-medium transition-colors',
              categoryFilter === key
                ? 'bg-white/[0.1] text-white'
                : 'text-[#8c9296] [@media(hover:hover)]:hover:bg-white/[0.04] [@media(hover:hover)]:hover:text-white'
            )}
          >
            {text}
          </button>
        ))}
      </div>

      {/* Log Body */}
      <div className={cn('overflow-y-auto', maxHeightClass)}>
        {scopedEvents.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <Radio className="h-4 w-4 text-[#6e7679]" />
            <p className="mt-3 text-xs text-[#878d8f]">{emptyHint}</p>
          </div>
        ) : viewMode === 'terminal' ? (
          <div className="font-mono-data bg-black p-5 text-xs leading-6 text-[#d6d9dc]">
            {scopedEvents.map((ev) => (
              <div key={ev.id} className="flex gap-3 border-b border-white/[0.04] py-0.5 last:border-b-0">
                <span className="shrink-0 text-[#6e7679]">{formatTime(ev.timestamp)}</span>
                <span className="shrink-0 uppercase text-[#a1a4a5]">[{ev.platform}]</span>
                <span
                  className={cn(
                    'break-all',
                    ev.category === 'error'
                      ? 'text-rose-400'
                      : ev.category === 'delivered'
                        ? 'text-emerald-400'
                        : 'text-[#e5e7eb]'
                  )}
                >
                  {ev.message}
                  {ev.current != null && ev.total != null ? ` (${ev.current}/${ev.total})` : ''}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {scopedEvents.map((ev) => {
              const meta = CATEGORY_META[ev.category]
              const Icon = meta.icon
              const pct =
                ev.current != null && ev.total != null && ev.total > 0
                  ? Math.min(100, Math.round((ev.current / ev.total) * 100))
                  : null
              return (
                <li
                  key={ev.id}
                  className="flex items-start gap-3 px-6 py-3.5 transition-colors hover:bg-white/[0.02]"
                >
                  <span
                    className={cn(
                      'font-mono-data mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-0.5 text-[10.5px] font-medium',
                      meta.badgeClass
                    )}
                  >
                    <Icon className="h-3 w-3" />
                    {meta.label}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] leading-snug text-[#f0f0f0]">{ev.message}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2.5 text-[11px] text-[#878d8f]">
                      <span>{PLATFORM_META[ev.platform].name}</span>
                      {pct !== null && (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-1 w-20 overflow-hidden rounded-full bg-white/10">
                            <span className="block h-full rounded-full bg-white/80" style={{ width: `${pct}%` }} />
                          </span>
                          <span className="font-mono-data">
                            {ev.current}/{ev.total}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                  <time className="font-mono-data shrink-0 pt-0.5 text-[11px] text-[#6e7679]">
                    {formatTime(ev.timestamp)}
                  </time>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
