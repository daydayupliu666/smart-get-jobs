'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Save, Play, Square, LogOut, AlertCircle, Search, BarChart3, Sparkles, ShieldCheck, BellRing } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MultiSelect } from '@/components/ui/multi-select'
import { Switch } from '@/components/ui/switch'
import { TagInput } from '@/components/ui/tag-input'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  AppleSegmentedControl,
  SettingRow,
  SpotlightPanel,
} from '@/components/ui/apple-primitives'
import AnalysisContent from '@/app/liepin/analysis/AnalysisContent'
import { useWorkspace } from '@/components/WorkspaceProvider'
import { apiUrl } from '@/lib/api'
import { cn } from '@/lib/utils'

interface LiepinConfig {
  id?: number
  keywords?: string
  city?: string
  salaryCode?: string
  enableAi?: number
}

interface LiepinOption {
  id: number
  type: string
  name: string
  code: string
}

const SALARY_PRESETS = [
  { label: '不限', value: '' },
  { label: '10k-20k', value: '10$20' },
  { label: '15k-30k', value: '15$30' },
  { label: '20k-40k', value: '20$40' },
  { label: '30k-60k', value: '30$60' },
]

function parseKeywordsFromDb(raw?: string): string {
  if (!raw) return ''
  const t = raw.trim()
  if (t.startsWith('[') && t.endsWith(']')) {
    try {
      const arr = JSON.parse(t)
      if (Array.isArray(arr)) return arr.filter(Boolean).join(', ')
    } catch {
      // fallback
    }
  }
  return t.replace(/，/g, ',')
}

function serializeKeywordsForDb(display?: string): string {
  const raw = (display || '').trim()
  if (!raw) return '[]'
  return JSON.stringify(
    raw
      .replace(/，/g, ',')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  )
}

function parseMultiTokensFromDb(raw?: string): string[] {
  if (!raw) return []
  const t = raw.trim()
  if (t.startsWith('[') && t.endsWith(']')) {
    try {
      const arr = JSON.parse(t)
      if (Array.isArray(arr)) return arr.map((v) => String(v ?? '').trim()).filter(Boolean)
    } catch {
      // fallback
    }
  }
  return t
    .replace(/^\[|\]$/g, '')
    .replace(/[，、]/g, ',')
    .split(',')
    .map((s) => s.replace(/^"|"$/g, '').trim())
    .filter(Boolean)
}

export default function LiepinPage() {
  const { backendStatus, platforms, startPlatform, stopPlatform, toast, setPlatformLoginLocal } = useWorkspace()
  const runtime = platforms.liepin

  const [tab, setTab] = useState<'config' | 'analytics'>('config')
  const [config, setConfig] = useState<LiepinConfig>({ keywords: '', city: '', salaryCode: '', enableAi: 1 })
  const [cities, setCities] = useState<LiepinOption[]>([])
  const [selectedCities, setSelectedCities] = useState<string[]>([])
  const [isCustomCity, setIsCustomCity] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [showLogoutDialog, setShowLogoutDialog] = useState(false)

  const fetchAllData = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/liepin/config'))
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      const cityList: LiepinOption[] = data.options?.city || []
      setCities(cityList)
      if (data.config) {
        const rawCities = parseMultiTokensFromDb(data.config.city).filter((v) => v !== '0' && v !== '不限' && v !== '全国')
        const matchedCodes: string[] = []
        let hasUnmatched = false
        for (const token of rawCities) {
          const found = cityList.find((c) => c.code === token || c.name === token)
          if (found) {
            if (!matchedCodes.includes(found.code)) matchedCodes.push(found.code)
          } else {
            hasUnmatched = true
          }
        }
        setConfig({
          ...data.config,
          keywords: parseKeywordsFromDb(data.config.keywords),
          city: rawCities.join(', '),
          enableAi: data.config.enableAi === 0 ? 0 : 1,
        })
        setSelectedCities(matchedCodes)
        setIsCustomCity(cityList.length > 0 && rawCities.length > 0 && matchedCodes.length === 0 && hasUnmatched)
      }
      setDirty(false)
    } catch (error) {
      console.error('加载猎聘配置失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchAllData()
  }, [fetchAllData])

  const patchConfig = (patch: Partial<LiepinConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }))
    setDirty(true)
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const serializedCity = isCustomCity
        ? serializeKeywordsForDb(config.city)
        : selectedCities.length > 0
          ? JSON.stringify(
              selectedCities.map((code) => cities.find((c) => c.code === code)?.name || code)
            )
          : ''

      const res = await fetch(apiUrl('/api/liepin/config'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...config,
          keywords: serializeKeywordsForDb(config.keywords),
          city: serializedCity,
          enableAi: config.enableAi === 0 ? 0 : 1,
        }),
      })
      if (!res.ok) throw new Error('failed')
      try {
        await fetch(apiUrl('/api/cookie/save?platform=liepin'), { method: 'POST' })
      } catch {
        // ignore
      }
      await fetchAllData()
      toast({ type: 'success', title: '猎聘配置已保存', description: '搜索条件与 Cookie 已更新。' })
    } catch {
      toast({ type: 'error', title: '保存失败', description: '请检查本地后端连接。' })
    } finally {
      setSaving(false)
    }
  }

  const handleLogout = async () => {
    setShowLogoutDialog(false)
    try {
      const res = await fetch(apiUrl('/api/liepin/logout'), { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (data.success) {
        setPlatformLoginLocal('liepin', false)
        toast({ type: 'success', title: '已退出猎聘登录' })
      } else {
        toast({ type: 'error', title: '退出失败', description: data.message })
      }
    } catch {
      toast({ type: 'error', title: '退出失败' })
    }
  }

  if (loading) {
    return (
      <div className="space-y-6 pt-4">
        <div className="h-12 w-52 animate-pulse rounded-xl bg-foreground/[0.06]" />
        <div className="h-64 animate-pulse rounded-2xl bg-foreground/[0.04]" />
      </div>
    )
  }

  return (
    <div className="space-y-8 pt-10">
      <section aria-labelledby="liepin-page-heading" className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="rea-eyebrow mb-2" style={{ color: 'var(--route-accent)' }}>
            02 / LIEPIN
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 id="liepin-page-heading" className="font-editorial hero-headline text-4xl sm:text-5xl">猎聘</h1>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                runtime.running || runtime.loggedIn
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  runtime.running ? 'live-dot bg-emerald-400 text-emerald-400' : runtime.loggedIn ? 'bg-emerald-400' : 'bg-amber-400'
                )}
              />
              {runtime.running ? '自动投递中' : runtime.loggedIn ? '已微信扫码登录' : '待微信扫码登录'}
            </span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            支持多城市轮询、共享黑名单过滤、AI 智能匹配拦截与企业微信实时播报，高吞吐触达猎头与企业招聘方。
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {dirty && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
              <AlertCircle className="h-3.5 w-3.5" /> 未保存
            </span>
          )}
          <Button type="button" size="sm" variant={dirty ? 'default' : 'outline'} disabled={saving} onClick={() => void handleSave()}>
            <Save className="h-3.5 w-3.5" /> {saving ? '保存中…' : '保存配置'}
          </Button>
          {runtime.running ? (
            <Button type="button" size="sm" variant="destructive" onClick={() => void stopPlatform('liepin')}>
              <Square className="h-3.5 w-3.5 fill-current" /> 停止投递
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant={dirty ? 'outline' : 'default'}
              disabled={!runtime.loggedIn || backendStatus !== 'online'}
              onClick={() => void startPlatform('liepin')}
            >
              <Play className="h-3.5 w-3.5 fill-current" /> 开始投递
            </Button>
          )}
          <Button type="button" size="sm" variant="ghost" onClick={() => setShowLogoutDialog(true)}>
            <LogOut className="h-3.5 w-3.5" /> 退出
          </Button>
        </div>
      </section>

      <AppleSegmentedControl<'config' | 'analytics'>
        layoutId="liepin-segmented"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'config', label: '搜索与薪资', icon: <Search className="h-3.5 w-3.5" /> },
          { value: 'analytics', label: '投递分析', icon: <BarChart3 className="h-3.5 w-3.5" /> },
        ]}
      />

      {tab === 'config' ? (
        <div className="max-w-3xl space-y-6">
          <div>
            <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">检索参数</p>
            <SpotlightPanel>
              <div className="divide-y divide-foreground/[0.06]">
                <SettingRow vertical htmlFor="liepin-keywords" label="搜索关键词" description="回车添加多个岗位方向。">
                  <TagInput
                    id="liepin-keywords"
                    value={config.keywords || ''}
                    onChange={(v) => patchConfig({ keywords: v })}
                    placeholder="例如：AI 应用开发, Python 后端, AI Agent"
                  />
                </SettingRow>

                <SettingRow
                  htmlFor="liepin-city"
                  label="目标城市（支持多选）"
                  description={
                    isCustomCity
                      ? '输入多个城市名称或代码（逗号分隔），例如 410, 020。'
                      : '可多选城市按序轮询检索；留空默认全国不限。'
                  }
                >
                  <div className="w-full space-y-1.5">
                    {isCustomCity ? (
                      <Input
                        id="liepin-city"
                        value={config.city || ''}
                        onChange={(e) => patchConfig({ city: e.target.value })}
                        placeholder="例如：北京, 上海 或 410, 020"
                      />
                    ) : (
                      <MultiSelect
                        options={cities.filter((c) => c.name !== '全国' && c.name !== '不限' && c.code !== '0')}
                        selected={selectedCities}
                        onChange={(vals) => {
                          setSelectedCities(vals)
                          setDirty(true)
                        }}
                        placeholder="全国 / 不限（点击多选城市）"
                        className="w-full"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomCity((v) => !v)
                        setDirty(true)
                      }}
                      className="text-[11px] font-medium text-[#a1a4a5] transition-colors hover:text-white"
                    >
                      {isCustomCity ? '切换回城市多选下拉' : '改用手动输入城市/代码'}
                    </button>
                  </div>
                </SettingRow>

                <SettingRow htmlFor="liepin-salary" label="期望薪资范围" description="格式为 最低$最高（单位 k），如 15$30。">
                  <div className="w-full space-y-2">
                    <Input
                      id="liepin-salary"
                      value={config.salaryCode || ''}
                      onChange={(e) => patchConfig({ salaryCode: e.target.value })}
                      placeholder="例如：15$30"
                      className="font-mono-data"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {SALARY_PRESETS.map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => patchConfig({ salaryCode: p.value })}
                          className={cn(
                            'rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                            (config.salaryCode || '') === p.value
                              ? 'border-white/35 bg-white/[0.12] text-white'
                              : 'border-white/10 bg-white/[0.03] text-[#878d8f] hover:text-white'
                          )}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </SettingRow>
              </div>
            </SpotlightPanel>
          </div>

          <div>
            <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">智能过滤与联动能力</p>
            <SpotlightPanel>
              <div className="divide-y divide-foreground/[0.06]">
                <SettingRow
                  htmlFor="liepin-enable-ai"
                  label="AI 智能匹配拦截"
                  description="复用 AI 大脑多方向简历库与最低匹配分阈值，自动评估岗位契合度，低于阈值时跳过不发起沟通。"
                >
                  <Switch
                    id="liepin-enable-ai"
                    checked={config.enableAi !== 0}
                    onCheckedChange={(checked) => patchConfig({ enableAi: checked ? 1 : 0 })}
                    ariaLabel="启用猎聘 AI 智能匹配拦截"
                  />
                </SettingRow>

                <SettingRow
                  vertical
                  label="已自动接入的全局能力"
                  description="猎聘通道与 BOSS 直聘共享以下全局基础设施，无需重复配置："
                >
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <Link
                      href="/boss"
                      className="group rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 transition-colors hover:border-white/20 hover:bg-white/[0.04]"
                    >
                      <div className="flex items-center gap-2 text-xs font-medium text-white">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                        共享全局黑名单
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                        自动过滤黑名单公司、外包/销售类岗位词与招聘者。
                      </p>
                    </Link>

                    <Link
                      href="/ai-config"
                      className="group rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 transition-colors hover:border-white/20 hover:bg-white/[0.04]"
                    >
                      <div className="flex items-center gap-2 text-xs font-medium text-white">
                        <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                        四方向简历打分
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                        读取 AI 大脑里的简历库与最低匹配阈值，精准拦截。
                      </p>
                    </Link>

                    <Link
                      href="/env-config"
                      className="group rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 transition-colors hover:border-white/20 hover:bg-white/[0.04]"
                    >
                      <div className="flex items-center gap-2 text-xs font-medium text-white">
                        <BellRing className="h-3.5 w-3.5 text-amber-400" />
                        企业微信实时播报
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                        任务启动、每次成功沟通与汇总结果自动推送群机器人。
                      </p>
                    </Link>
                  </div>
                </SettingRow>
              </div>
            </SpotlightPanel>
          </div>
        </div>
      ) : (
        <AnalysisContent />
      )}

      <ConfirmDialog
        open={showLogoutDialog}
        title="退出猎聘登录？"
        description="确认后将清空猎聘 Cookie。"
        confirmLabel="确认退出"
        destructive
        onConfirm={() => void handleLogout()}
        onCancel={() => setShowLogoutDialog(false)}
      />
    </div>
  )
}
