'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { RefreshCw, Layers, BriefcaseBusiness, Crosshair, Building2, Compass } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AppleSegmentedControl, SpotlightPanel } from '@/components/ui/apple-primitives'
import AnalyticsChart from '@/app/components/AnalyticsChart'
import BossAnalysis from '@/app/boss/analysis/AnalysisContent'
import LiepinAnalysis from '@/app/liepin/analysis/AnalysisContent'
import Job51Analysis from '@/app/51job/analysis/AnalysisContent'
import ZhilianAnalysis from '@/app/zhilian/analysis/AnalysisContent'
import { apiUrl } from '@/lib/api'
import { cn } from '@/lib/utils'

type ViewTab = 'overview' | 'boss' | 'liepin' | '51job' | 'zhilian'

interface PlatformKpi {
  total: number
  delivered: number
  pending: number
  filtered: number
  failed: number
  avgMonthlyK?: number | null
}

const CHANNEL_LIST: { id: Exclude<ViewTab, 'overview'>; name: string; icon: typeof BriefcaseBusiness }[] = [
  { id: 'boss', name: 'BOSS 直聘', icon: BriefcaseBusiness },
  { id: 'liepin', name: '猎聘', icon: Crosshair },
  { id: '51job', name: '前程无忧', icon: Building2 },
  { id: 'zhilian', name: '智联招聘', icon: Compass },
]

export default function UnifiedAnalyticsPage() {
  const [activeTab, setActiveTab] = useState<ViewTab>('overview')
  const [loading, setLoading] = useState(true)
  const [kpiMap, setKpiMap] = useState<Partial<Record<Exclude<ViewTab, 'overview'>, PlatformKpi>>>({})

  const loadOverview = useCallback(async () => {
    setLoading(true)
    try {
      const results = await Promise.allSettled(
        CHANNEL_LIST.map(async (c) => {
          const res = await fetch(apiUrl(`/api/${c.id}/stats`))
          if (!res.ok) throw new Error('err')
          const data = await res.json()
          return { id: c.id, kpi: data.kpi as PlatformKpi }
        })
      )
      const next: Partial<Record<Exclude<ViewTab, 'overview'>, PlatformKpi>> = {}
      results.forEach((r) => {
        if (r.status === 'fulfilled' && r.value.kpi) next[r.value.id] = r.value.kpi
      })
      setKpiMap(next)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadOverview()
  }, [loadOverview])

  const totals = useMemo(() => {
    const arr = Object.values(kpiMap).filter(Boolean) as PlatformKpi[]
    const total = arr.reduce((a, b) => a + (b.total || 0), 0)
    const delivered = arr.reduce((a, b) => a + (b.delivered || 0), 0)
    const filtered = arr.reduce((a, b) => a + (b.filtered || 0), 0)
    const pending = arr.reduce((a, b) => a + (b.pending || 0), 0)
    const failed = arr.reduce((a, b) => a + (b.failed || 0), 0)
    const salaries = arr.map((x) => x.avgMonthlyK).filter((x): x is number => typeof x === 'number' && x > 0)
    const avgMonthlyK = salaries.length ? salaries.reduce((a, b) => a + b, 0) / salaries.length : null
    return { total, delivered, filtered, pending, failed, avgMonthlyK }
  }, [kpiMap])

  return (
    <div className="space-y-8 pt-10">
      {/* Open Editorial Intro */}
      <section aria-labelledby="analytics-page-heading" className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="rea-eyebrow mb-2" style={{ color: 'var(--route-accent)' }}>
            06 / ANALYTICS
          </p>
          <h1 id="analytics-page-heading" className="font-editorial hero-headline text-4xl sm:text-5xl">
            投递分析
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            跨平台汇总扫描量、AI 过滤效率与薪资分布，支持按渠道下钻明细与 CSV 导出。
          </p>
        </div>

        {activeTab === 'overview' && (
          <Button type="button" size="sm" variant="outline" disabled={loading} onClick={() => void loadOverview()}>
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            刷新汇总
          </Button>
        )}
      </section>

      {/* Apple Spring Segmented Channel Switcher */}
      <AppleSegmentedControl<ViewTab>
        layoutId="analytics-channel"
        value={activeTab}
        onChange={setActiveTab}
        options={[
          { value: 'overview', label: '全平台汇总', icon: <Layers className="h-3.5 w-3.5" /> },
          ...CHANNEL_LIST.map(({ id, name, icon: Icon }) => ({
            value: id,
            label: name,
            badge: kpiMap[id]?.delivered ?? 0,
            icon: <Icon className="h-3.5 w-3.5" />,
          })),
        ]}
      />

      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Seamless 5-Column Telemetry Ruler (Zero 5 separate boxes!) */}
          <SpotlightPanel>
            <div className="grid grid-cols-2 divide-y divide-foreground/[0.07] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
              {[
                { label: '全渠道扫描', value: totals.total.toLocaleString(), tone: 'text-white' },
                { label: '累计已投递', value: totals.delivered.toLocaleString(), tone: 'text-emerald-400' },
                { label: 'AI 过滤拦截', value: totals.filtered.toLocaleString(), tone: 'text-white' },
                { label: '待投队列', value: totals.pending.toLocaleString(), tone: 'text-[#d6d9dc]' },
                {
                  label: '样本均薪',
                  value: totals.avgMonthlyK != null ? `${totals.avgMonthlyK.toFixed(1)}K` : '—',
                  tone: 'text-white',
                },
              ].map((item) => (
                <div key={item.label} className="px-5 py-4">
                  <p className="text-[11px] font-medium text-muted-foreground">{item.label}</p>
                  <p className={cn('font-mono-data mt-1.5 text-2xl font-bold', item.tone)}>{item.value}</p>
                </div>
              ))}
            </div>
          </SpotlightPanel>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <SpotlightPanel className="p-5">
              <h2 className="mb-3 text-sm font-semibold text-foreground">各渠道已投递数量对比</h2>
              <AnalyticsChart
                type="bar"
                title="已投递"
                labels={CHANNEL_LIST.map((c) => c.name)}
                data={CHANNEL_LIST.map((c) => kpiMap[c.id]?.delivered || 0)}
              />
            </SpotlightPanel>

            <SpotlightPanel className="p-5">
              <h2 className="mb-3 text-sm font-semibold text-foreground">全渠道状态构成</h2>
              <AnalyticsChart
                type="pie"
                title="状态占比"
                varied
                labels={['已投递', '已过滤', '未投递', '投递失败']}
                data={[totals.delivered, totals.filtered, totals.pending, totals.failed]}
              />
            </SpotlightPanel>
          </div>

          {/* Hairline Editorial Breakdown Table */}
          <SpotlightPanel className="overflow-hidden">
            <div className="border-b border-foreground/[0.07] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-foreground">渠道效率明细</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-foreground/[0.06] text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3 font-medium">渠道</th>
                    <th className="px-4 py-3 text-right font-medium">扫描岗位</th>
                    <th className="px-4 py-3 text-right font-medium">已投递</th>
                    <th className="px-4 py-3 text-right font-medium">已过滤</th>
                    <th className="px-4 py-3 text-right font-medium">投递率</th>
                    <th className="px-4 py-3 text-right font-medium">平均月薪</th>
                    <th className="px-5 py-3 text-right font-medium">下钻</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-foreground/[0.05]">
                  {CHANNEL_LIST.map(({ id, name }) => {
                    const k = kpiMap[id]
                    const total = k?.total || 0
                    const delivered = k?.delivered || 0
                    const rate = total > 0 ? Math.round((delivered / total) * 100) : 0
                    return (
                      <tr key={id} className="transition-colors hover:bg-foreground/[0.025]">
                        <td className="px-5 py-3.5 font-semibold text-foreground">{name}</td>
                        <td className="font-mono-data px-4 py-3.5 text-right">{total.toLocaleString()}</td>
                        <td className="font-mono-data px-4 py-3.5 text-right font-semibold text-emerald-400">
                          {delivered.toLocaleString()}
                        </td>
                        <td className="font-mono-data px-4 py-3.5 text-right text-amber-300">
                          {(k?.filtered || 0).toLocaleString()}
                        </td>
                        <td className="font-mono-data px-4 py-3.5 text-right">{rate}%</td>
                        <td className="font-mono-data px-4 py-3.5 text-right">
                          {k?.avgMonthlyK != null ? `${k.avgMonthlyK.toFixed(1)}K` : '—'}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setActiveTab(id)}
                            className="font-medium text-[#d6d9dc] transition-colors hover:text-white"
                          >
                            明细
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </SpotlightPanel>
        </div>
      )}

      {activeTab === 'boss' && <BossAnalysis />}
      {activeTab === 'liepin' && <LiepinAnalysis />}
      {activeTab === '51job' && <Job51Analysis />}
      {activeTab === 'zhilian' && <ZhilianAnalysis />}
    </div>
  )
}
