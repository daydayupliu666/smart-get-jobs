'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  LayoutDashboard,
  BrainCircuit,
  BarChart3,
  BriefcaseBusiness,
  Crosshair,
  Building2,
  Compass,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  X,
  Radio,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWorkspace, type PlatformId } from '@/components/WorkspaceProvider'
import { API_BASE } from '@/lib/api'

export function pageLabel(pathname: string) {
  if (pathname === '/') return '投递指挥台'
  if (pathname.startsWith('/ai-config')) return 'AI 大脑与简历'
  if (pathname.startsWith('/analytics')) return '投递分析'
  if (pathname.startsWith('/env-config')) return '模型与环境'
  if (pathname.startsWith('/boss/analysis')) return 'BOSS 直聘 / 投递分析'
  if (pathname.startsWith('/boss')) return 'BOSS 直聘'
  if (pathname.startsWith('/liepin/analysis')) return '猎聘 / 投递分析'
  if (pathname.startsWith('/liepin')) return '猎聘'
  if (pathname.startsWith('/51job/analysis')) return '前程无忧 / 投递分析'
  if (pathname.startsWith('/51job')) return '前程无忧'
  if (pathname.startsWith('/zhilian/analysis')) return '智联招聘 / 投递分析'
  if (pathname.startsWith('/zhilian')) return '智联招聘'
  return '工作台'
}

export default function Sidebar({
  pathname,
  collapsed = false,
  onNavigate,
}: {
  pathname: string
  collapsed?: boolean
  onNavigate?: () => void
}) {
  const { backendStatus, platforms } = useWorkspace()
  const isLegacyRoute = pathname.startsWith('/51job') || pathname.startsWith('/zhilian')
  const [moreOpen, setMoreOpen] = useState(isLegacyRoute)

  const coreNav = [
    { href: '/', label: '投递指挥台', icon: LayoutDashboard },
    { href: '/ai-config', label: 'AI 大脑与简历', icon: BrainCircuit },
    { href: '/analytics', label: '投递分析', icon: BarChart3 },
  ]

  const primaryChannels: { id: PlatformId; href: string; label: string; icon: typeof BriefcaseBusiness; badge?: string }[] = [
    { id: 'boss', href: '/boss', label: 'BOSS 直聘', icon: BriefcaseBusiness, badge: '核心' },
    { id: 'liepin', href: '/liepin', label: '猎聘', icon: Crosshair },
  ]

  const legacyChannels: { id: PlatformId; href: string; label: string; icon: typeof Building2 }[] = [
    { id: '51job', href: '/51job', label: '前程无忧', icon: Building2 },
    { id: 'zhilian', href: '/zhilian', label: '智联招聘', icon: Compass },
  ]

  const renderChannelDot = (id: PlatformId) => {
    const state = platforms[id]
    if (state.running) {
      return (
        <span className="live-dot bg-emerald-500 text-emerald-500" title="正在自动投递" />
      )
    }
    if (state.loggedIn) {
      return <span className="h-2 w-2 rounded-full bg-emerald-500/85" title="已登录" />
    }
    return <span className="h-2 w-2 rounded-full bg-muted-foreground/30" title="未登录" />
  }

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)

  const apiHost = API_BASE.replace(/^https?:\/\//, '')

  return (
    <div className="flex h-full flex-col bg-[var(--surface-rail)] text-foreground">
      {/* Brand Row */}
      <div
        className={cn(
          'flex h-14 shrink-0 items-center border-b border-border px-4',
          collapsed ? 'justify-center px-2' : 'justify-between'
        )}
      >
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 overflow-hidden"
          title="GetJobs · AI 自动投递工作台"
        >
          <Image src="/getjobs-mark.svg" alt="GetJobs" width={28} height={28} priority className="shrink-0" />
          {!collapsed && (
            <div className="min-w-0 leading-none">
              <span className="block text-[15px] font-bold tracking-tight text-foreground">GetJobs</span>
              <span className="mt-0.5 block text-[11px] font-medium text-muted-foreground">AI 投递引擎</span>
            </div>
          )}
        </Link>
        {onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="关闭导航"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4" aria-label="主导航">
        {/* Core Group */}
        <div>
          {!collapsed && (
            <p className="mb-1.5 px-2.5 text-[11px] font-medium text-muted-foreground">核心工作台</p>
          )}
          <div className="space-y-0.5">
            {coreNav.map(({ href, label, icon: Icon }) => {
              const active = isActive(href)
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onNavigate}
                  title={collapsed ? label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'group flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium transition-colors',
                    collapsed && 'justify-center px-0',
                    active
                      ? 'bg-primary/10 text-primary dark:bg-primary/15'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground')} />
                  {!collapsed && <span className="truncate">{label}</span>}
                </Link>
              )
            })}
          </div>
        </div>

        {/* Channels Group */}
        <div>
          {!collapsed && (
            <div className="mb-1.5 flex items-center justify-between px-2.5">
              <p className="text-[11px] font-medium text-muted-foreground">投递渠道</p>
              <span className="font-mono-data text-[10px] text-muted-foreground">
                {Object.values(platforms).filter((p) => p.loggedIn).length}/4 在线
              </span>
            </div>
          )}
          <div className="space-y-0.5">
            {primaryChannels.map(({ id, href, label, icon: Icon, badge }) => {
              const active = isActive(href)
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onNavigate}
                  title={collapsed ? label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'group flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium transition-colors',
                    collapsed && 'justify-center px-0',
                    active
                      ? 'bg-primary/10 text-primary dark:bg-primary/15'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground')} />
                  {!collapsed && (
                    <>
                      <span className="truncate">{label}</span>
                      {badge && (
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-primary">
                          {badge}
                        </span>
                      )}
                      <span className="ml-auto flex items-center">{renderChannelDot(id)}</span>
                    </>
                  )}
                </Link>
              )
            })}

            {/* Collapsible Legacy Channels */}
            {!collapsed ? (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setMoreOpen((v) => !v)}
                  className="flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {moreOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                  <span>更多渠道</span>
                  <span className="ml-auto font-mono-data text-[10px] text-muted-foreground/75">2</span>
                </button>
                {moreOpen && (
                  <div className="mt-0.5 space-y-0.5 pl-2">
                    {legacyChannels.map(({ id, href, label, icon: Icon }) => {
                      const active = isActive(href)
                      return (
                        <Link
                          key={href}
                          href={href}
                          onClick={onNavigate}
                          aria-current={active ? 'page' : undefined}
                          className={cn(
                            'group flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[12.5px] font-medium transition-colors',
                            active
                              ? 'bg-primary/10 text-primary dark:bg-primary/15'
                              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                          )}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{label}</span>
                          <span className="ml-auto flex items-center">{renderChannelDot(id)}</span>
                        </Link>
                      )
                    })}
                  </div>
                )}
              </div>
            ) : (
              legacyChannels.map(({ href, label, icon: Icon }) => {
                const active = isActive(href)
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={onNavigate}
                    title={`${label}（兼容渠道）`}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex h-9 items-center justify-center rounded-md text-muted-foreground transition-colors',
                      active ? 'bg-primary/10 text-primary' : 'hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </Link>
                )
              })
            )}
          </div>
        </div>

        {/* System Group */}
        <div>
          {!collapsed && (
            <p className="mb-1.5 px-2.5 text-[11px] font-medium text-muted-foreground">系统</p>
          )}
          <Link
            href="/env-config"
            onClick={onNavigate}
            title={collapsed ? '模型与环境' : undefined}
            aria-current={isActive('/env-config') ? 'page' : undefined}
            className={cn(
              'group flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium transition-colors',
              collapsed && 'justify-center px-0',
              isActive('/env-config')
                ? 'bg-primary/10 text-primary dark:bg-primary/15'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            )}
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">模型与环境</span>}
          </Link>
        </div>
      </nav>

      {/* Footer Service Status */}
      <div className="shrink-0 border-t border-border p-3">
        <div
          className={cn(
            'flex items-center gap-2.5 rounded-lg border border-border bg-muted/40 px-2.5 py-2',
            collapsed && 'justify-center px-0'
          )}
          title={`本地后端服务：${apiHost}`}
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
            {backendStatus === 'online' ? (
              <span className="live-dot bg-emerald-500 text-emerald-500" />
            ) : backendStatus === 'checking' ? (
              <Radio className="h-3 w-3 animate-pulse text-amber-500" />
            ) : (
              <span className="h-2 w-2 rounded-full bg-red-500" />
            )}
          </span>
          {!collapsed && (
            <div className="min-w-0 flex-1 leading-tight">
              <div className="flex items-center justify-between text-xs font-medium text-foreground">
                <span>
                  {backendStatus === 'online'
                    ? '本地引擎已连接'
                    : backendStatus === 'checking'
                      ? '正在连接引擎…'
                      : backendStatus === 'degraded'
                        ? '引擎状态降级'
                        : '后端服务未启动'}
                </span>
              </div>
              <p className="font-mono-data mt-0.5 truncate text-[10.5px] text-muted-foreground">
                {apiHost}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
