'use client'

import React, { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRight, Building2, ChevronDown, Compass, Menu, Square, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { PLATFORM_META, useWorkspace, type PlatformId } from '@/components/WorkspaceProvider'
import { API_BASE } from '@/lib/api'
import { resolveRouteTheme, routeThemeToCssVars } from '@/lib/route-schema'

const PRIMARY_NAV: { href: string; label: string; platformId?: PlatformId }[] = [
  { href: '/', label: '指挥台' },
  { href: '/boss', label: 'BOSS 直聘', platformId: 'boss' },
  { href: '/liepin', label: '猎聘', platformId: 'liepin' },
  { href: '/ai-config', label: 'AI 大脑' },
  { href: '/analytics', label: '投递分析' },
  { href: '/env-config', label: '环境' },
]

const LEGACY_NAV: { href: string; label: string; platformId: PlatformId; icon: typeof Building2 }[] = [
  { href: '/51job', label: '前程无忧', platformId: '51job', icon: Building2 },
  { href: '/zhilian', label: '智联招聘', platformId: 'zhilian', icon: Compass },
]

export default function ContentArea({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { backendStatus, platforms, activePlatforms, startPlatform, stopAllRunning } = useWorkspace()

  const [scrolled, setScrolled] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [stopping, setStopping] = useState(false)
  const moreRef = useRef<HTMLDivElement>(null)

  const routeTheme = useMemo(() => resolveRouteTheme(pathname), [pathname])
  const routeCssVars = useMemo(
    () => routeThemeToCssVars(routeTheme) as React.CSSProperties,
    [routeTheme]
  )

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
    setMoreOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!moreOpen && !mobileOpen) return
    const onOutside = (e: MouseEvent) => {
      if (moreOpen && !moreRef.current?.contains(e.target as Node)) setMoreOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false)
        setMobileOpen(false)
      }
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onKey)
    }
  }, [moreOpen, mobileOpen])

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)

  const isLegacyActive = pathname.startsWith('/51job') || pathname.startsWith('/zhilian')
  const isHome = pathname === '/'
  const isBossRoute = pathname === '/boss' || pathname.startsWith('/boss/')
  const apiHost = API_BASE.replace(/^https?:\/\//, '')

  const handleStopAll = async () => {
    setStopping(true)
    try {
      await stopAllRunning()
    } finally {
      setStopping(false)
    }
  }

  return (
    <div
      data-route-theme={routeTheme.id}
      style={routeCssVars}
      className="relative min-h-[100svh] bg-black text-[#f0f0f0]"
    >
      {/* Subtle full-page monochrome studio light ray */}
      <div className="resend-light-ray pointer-events-none fixed inset-0 z-0" aria-hidden="true" />

      {/* REA × Resend 58px Fluid Viewport Sticky Header */}
      <header
        className={cn(
          'sticky top-0 z-40 h-[58px] w-full transition-colors duration-300',
          scrolled
            ? 'border-b border-white/[0.08] bg-black/75 backdrop-blur-md'
            : 'border-b border-transparent bg-transparent'
        )}
      >
        <div className="rea-container flex h-full items-center justify-between gap-4">
          {/* Left: Clean Minimal Wordmark (>= 44px hit height) */}
          <Link href="/" className="group inline-flex min-h-[44px] items-center gap-2.5 pr-2">
            <span className="text-[17px] font-semibold tracking-normal text-white">一键投递</span>
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full transition-colors',
                backendStatus === 'online'
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.85)]'
                  : backendStatus === 'checking'
                    ? 'bg-white/40 animate-pulse'
                    : 'bg-white/25'
              )}
              title={backendStatus === 'online' ? `引擎在线 · ${apiHost}` : `等待后端 · ${apiHost}`}
              aria-hidden="true"
            />
          </Link>

          {/* Center: Clean Flat Muted Links */}
          <nav aria-label="主导航" className="hidden items-center gap-6 lg:flex">
            {PRIMARY_NAV.map((item) => {
              const active = isActive(item.href)
              const rt = item.platformId ? platforms[item.platformId] : null
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'inline-flex min-h-[44px] items-center gap-1.5 text-[13.5px] font-medium transition-colors',
                    active ? 'text-white' : 'text-[#a1a4a5] [@media(hover:hover)]:hover:text-white'
                  )}
                >
                  <span>{item.label}</span>
                  {rt && (rt.running || rt.loggedIn) && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        rt.running ? 'live-dot bg-emerald-400 text-emerald-400' : 'bg-emerald-400/80'
                      )}
                    />
                  )}
                </Link>
              )
            })}

            {/* More Dropdown */}
            <div ref={moreRef} className="relative">
              <button
                type="button"
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                onClick={() => setMoreOpen((v) => !v)}
                className={cn(
                  'inline-flex min-h-[44px] items-center gap-1 text-[13.5px] font-medium transition-colors',
                  isLegacyActive || moreOpen
                    ? 'text-white'
                    : 'text-[#a1a4a5] [@media(hover:hover)]:hover:text-white'
                )}
              >
                更多
                <ChevronDown
                  aria-hidden="true"
                  className={cn('h-3.5 w-3.5 opacity-70 transition-transform', moreOpen && 'rotate-180')}
                />
              </button>

              {moreOpen && (
                <div
                  role="menu"
                  className="obsidian-glass absolute right-0 top-[calc(100%+8px)] z-50 w-48 rounded-2xl p-1.5"
                >
                  <p className="rea-eyebrow px-2.5 py-1.5 text-[10px]">LEGACY CHANNELS</p>
                  {LEGACY_NAV.map(({ href, label, platformId, icon: Icon }) => {
                    const rt = platforms[platformId]
                    const active = isActive(href)
                    return (
                      <Link
                        key={href}
                        href={href}
                        role="menuitem"
                        className={cn(
                          'flex min-h-[44px] items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium transition-colors',
                          active
                            ? 'bg-white/10 text-white'
                            : 'text-[#a1a4a5] [@media(hover:hover)]:hover:bg-white/[0.06] [@media(hover:hover)]:hover:text-white'
                        )}
                      >
                        <span className="flex items-center gap-2">
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          {label}
                        </span>
                        <span
                          aria-hidden="true"
                          className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            rt.running ? 'bg-emerald-400' : rt.loggedIn ? 'bg-emerald-400/75' : 'bg-white/20'
                          )}
                        />
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Right: Kinetic Pill CTA / Route Coordinate Badge / Live Emergency Stop */}
          <div className="flex items-center gap-3">
            {activePlatforms.length > 0 ? (
              <div className="flex items-center gap-2.5">
                <span className="hidden items-center gap-1.5 font-mono-data text-xs text-emerald-400 sm:inline-flex">
                  <span className="live-dot bg-emerald-400 text-emerald-400" aria-hidden="true" />
                  {activePlatforms.map((id) => PLATFORM_META[id].shortName).join(' + ')} 运行中
                </span>
                <Button type="button" size="sm" variant="destructive" disabled={stopping} onClick={handleStopAll}>
                  <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                  {stopping ? '停止中' : '停止投递'}
                </Button>
              </div>
            ) : platforms.boss.loggedIn && backendStatus === 'online' ? (
              <Button
                type="button"
                size="sm"
                className="hidden sm:inline-flex"
                onClick={() => void startPlatform('boss')}
                title="启动 BOSS 直聘自动投递"
              >
                开始投递
              </Button>
            ) : isBossRoute ? (
              <span
                className="rea-eyebrow hidden items-center gap-2 rounded-full border px-3.5 py-1.5 sm:inline-flex"
                style={{
                  borderColor: 'var(--route-accent-border)',
                  backgroundColor: 'var(--route-accent-soft)',
                  color: 'var(--route-accent)',
                }}
              >
                {routeTheme.code}
              </span>
            ) : (
              <Button
                asChild
                size="sm"
                className="hidden sm:inline-flex"
                title="前往 BOSS 直聘配置与扫码登录"
              >
                <Link href="/boss" className="inline-flex items-center gap-2.5">
                  <span aria-hidden="true" className="rea-pill-dot shrink-0" />
                  <span className="rea-pill-label">开始使用</span>
                  <ArrowRight aria-hidden="true" className="rea-pill-arrow h-3.5 w-3.5 shrink-0" />
                </Link>
              </Button>
            )}

            <button
              type="button"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-drawer"
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.03] text-white lg:hidden"
              aria-label="导航菜单"
            >
              {mobileOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Drawer (44px touch targets + Escape dismiss) */}
        {mobileOpen && (
          <div
            id="mobile-nav-drawer"
            className="border-b border-white/10 bg-black/95 px-5 py-4 backdrop-blur-xl lg:hidden"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="rea-eyebrow">{routeTheme.code}</span>
              <span className="font-mono-data text-[11px] text-[#8c9296]">{apiHost}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[...PRIMARY_NAV, ...LEGACY_NAV].map((item) => {
                const active = isActive(item.href)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex min-h-[44px] items-center justify-center rounded-full border px-3 text-xs font-medium transition-colors',
                      active
                        ? 'border-white/30 bg-white/12 text-white'
                        : 'border-white/[0.08] bg-white/[0.02] text-[#a1a4a5]'
                    )}
                  >
                    {item.label}
                  </Link>
                )
              })}
            </div>
          </div>
        )}
      </header>

      {/* Main Content Container: Fluid Viewport Width */}
      <main
        id="workspace-main"
        className={cn(
          'relative z-10 w-full',
          isHome ? 'pb-0' : 'rea-container pb-[max(4rem,env(safe-area-inset-bottom))]'
        )}
      >
        {children}
      </main>

      {/* Subpage Minimal Landmark Footer (ensures 1 footer landmark on every route) */}
      {!isHome && (
        <footer className="relative z-10 mt-10 border-t border-white/[0.08] pb-[max(2rem,env(safe-area-inset-bottom))] pt-6">
          <div className="rea-container flex flex-wrap items-center justify-between gap-4 text-xs text-[#8c9296]">
            <div className="flex items-center gap-3">
              <span className="font-medium text-white">一键投递</span>
              <span className="rea-eyebrow" style={{ color: 'var(--route-accent)' }}>
                {routeTheme.code}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 transition-colors [@media(hover:hover)]:hover:text-white">
                返回指挥台
              </Link>
              <Link href="/ai-config" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 transition-colors [@media(hover:hover)]:hover:text-white">
                AI 大脑
              </Link>
              <Link href="/analytics" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 transition-colors [@media(hover:hover)]:hover:text-white">
                投递分析
              </Link>
              <span className="font-mono-data px-2 text-[#8c9296]">{apiHost}</span>
            </div>
          </div>
        </footer>
      )}
    </div>
  )
}
