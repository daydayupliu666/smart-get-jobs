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
import { AppleSegmentedControl, SettingRow, SpotlightPanel } from '@/components/ui/apple-primitives'
import AnalysisContent from '@/app/zhilian/analysis/AnalysisContent'
import { useWorkspace } from '@/components/WorkspaceProvider'
import { apiUrl } from '@/lib/api'
import { cn } from '@/lib/utils'

interface ZhilianConfig {
  id?: number
  keywords?: string
  cityCode?: string
  salary?: string
  enableAi?: number
}

interface Option {
  name: string
  code: string
}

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
  return JSON.stringify(raw.replace(/，/g, ',').split(',').map((s) => s.trim()).filter(Boolean))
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

export default function ZhilianPage() {
  const { backendStatus, platforms, startPlatform, stopPlatform, toast, setPlatformLoginLocal } = useWorkspace()
  const runtime = platforms.zhilian

  const [tab, setTab] = useState<'config' | 'analytics'>('config')
  const [config, setConfig] = useState<ZhilianConfig>({ keywords: '', cityCode: '', salary: '', enableAi: 1 })
  const [cities, setCities] = useState<Option[]>([])
  const [selectedCities, setSelectedCities] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [showLogoutDialog, setShowLogoutDialog] = useState(false)

  const fetchAllData = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/zhilian/config'))
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      const cityList: Option[] = data.options?.city || []
      setCities(cityList)
      if (data.config) {
        const rawCities = parseMultiTokensFromDb(data.config.cityCode).filter((v) => v !== '0' && v !== '不限' && v !== '全国')
        const matchedCodes: string[] = []
        for (const token of rawCities) {
          const found = cityList.find((c) => c.code === token || c.name === token)
          if (found && !matchedCodes.includes(found.code)) {
            matchedCodes.push(found.code)
          }
        }
        setConfig({
          ...data.config,
          keywords: parseKeywordsFromDb(data.config.keywords),
          enableAi: data.config.enableAi === 0 ? 0 : 1,
        })
        setSelectedCities(matchedCodes)
      }
      setDirty(false)
    } catch (error) {
      console.error('加载智联配置失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchAllData()
  }, [fetchAllData])

  const patchConfig = (patch: Partial<ZhilianConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }))
    setDirty(true)
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const cityNames = selectedCities.map((code) => cities.find((c) => c.code === code)?.name || code)
      const res = await fetch(apiUrl('/api/zhilian/config'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...config,
          keywords: serializeKeywordsForDb(config.keywords),
          cityCode: cityNames.length > 0 ? JSON.stringify(cityNames) : '',
          enableAi: config.enableAi === 0 ? 0 : 1,
        }),
      })
      if (!res.ok) throw new Error('failed')
      try {
        await fetch(apiUrl('/api/cookie/save?platform=zhilian'), { method: 'POST' })
      } catch {
        // ignore
      }
      await fetchAllData()
      toast({ type: 'success', title: '智联招聘配置已保存' })
    } catch {
      toast({ type: 'error', title: '保存失败' })
    } finally {
      setSaving(false)
    }
  }

  const handleLogout = async () => {
    setShowLogoutDialog(false)
    try {
      const res = await fetch(apiUrl('/api/zhilian/logout'), { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      setPlatformLoginLocal('zhilian', false)
      toast({ type: data.success ? 'success' : 'error', title: data.success ? '已退出登录' : '退出失败' })
    } catch {
      toast({ type: 'error', title: '退出失败' })
    }
  }

  if (loading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-foreground/[0.04]" />
  }

  return (
    <div className="space-y-8 pt-10">
      <section aria-labelledby="zhilian-page-heading" className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="rea-eyebrow mb-2" style={{ color: 'var(--route-accent)' }}>
            04 / ZHILIAN
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 id="zhilian-page-heading" className="font-editorial hero-headline text-4xl sm:text-5xl">智联招聘</h1>
            <span className="rounded-full border border-foreground/12 bg-foreground/[0.04] px-2.5 py-0.5 text-[11px] text-muted-foreground">
              兼容渠道
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn('h-1.5 w-1.5 rounded-full', runtime.loggedIn ? 'bg-emerald-400' : 'bg-amber-400')} />
              {runtime.running ? '投递中' : runtime.loggedIn ? '已微信登录' : '待登录'}
            </span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            支持多城市轮询、共享黑名单过滤、AI 智能匹配拦截与企业微信实时播报；投递前请在智联端设置好默认投递简历。
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {dirty && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-300">
              <AlertCircle className="h-3.5 w-3.5" /> 未保存
            </span>
          )}
          <Button type="button" size="sm" variant={dirty ? 'default' : 'outline'} disabled={saving} onClick={() => void handleSave()}>
            <Save className="h-3.5 w-3.5" /> {saving ? '保存中…' : '保存配置'}
          </Button>
          {runtime.running ? (
            <Button type="button" size="sm" variant="destructive" onClick={() => void stopPlatform('zhilian')}>
              <Square className="h-3.5 w-3.5 fill-current" /> 停止
            </Button>
          ) : (
            <Button type="button" size="sm" variant={dirty ? 'outline' : 'default'} disabled={!runtime.loggedIn || backendStatus !== 'online'} onClick={() => void startPlatform('zhilian')}>
              <Play className="h-3.5 w-3.5 fill-current" /> 开始投递
            </Button>
          )}
          <Button type="button" size="sm" variant="ghost" onClick={() => setShowLogoutDialog(true)}>
            <LogOut className="h-3.5 w-3.5" /> 退出
          </Button>
        </div>
      </section>

      <AppleSegmentedControl<'config' | 'analytics'>
        layoutId="zhilian-segmented"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'config', label: '渠道配置', icon: <Search className="h-3.5 w-3.5" /> },
          { value: 'analytics', label: '投递分析', icon: <BarChart3 className="h-3.5 w-3.5" /> },
        ]}
      />

      {tab === 'config' ? (
        <div className="max-w-3xl space-y-6">
          <div>
            <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">检索参数</p>
            <SpotlightPanel>
              <div className="divide-y divide-foreground/[0.06]">
                <SettingRow vertical htmlFor="zhilian-keywords" label="搜索关键词">
                  <TagInput id="zhilian-keywords" value={config.keywords || ''} onChange={(v) => patchConfig({ keywords: v })} />
                </SettingRow>
                <SettingRow
                  label="目标城市（支持多选）"
                  description="可多选多个目标城市依次检索投递；留空默认全国不限。"
                >
                  <MultiSelect
                    options={cities.filter((c) => c.name !== '不限' && c.name !== '全国' && c.code !== '0')}
                    selected={selectedCities}
                    onChange={(vals) => {
                      setSelectedCities(vals)
                      setDirty(true)
                    }}
                    placeholder="全国 / 不限（点击多选城市）"
                    className="w-full"
                  />
                </SettingRow>
                <SettingRow htmlFor="zhilian-salary" label="期望薪资" description="可选，如 15000,25000。">
                  <Input id="zhilian-salary" value={config.salary || ''} onChange={(e) => patchConfig({ salary: e.target.value })} placeholder="15000,25000" className="font-mono-data w-full" />
                </SettingRow>
              </div>
            </SpotlightPanel>
          </div>

          <div>
            <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">智能过滤与联动能力</p>
            <SpotlightPanel>
              <div className="divide-y divide-foreground/[0.06]">
                <SettingRow
                  htmlFor="zhilian-enable-ai"
                  label="AI 智能匹配拦截"
                  description="复用 AI 大脑多方向简历库与最低匹配分阈值，低分或不相关岗位将跳过不投递。"
                >
                  <Switch
                    id="zhilian-enable-ai"
                    checked={config.enableAi !== 0}
                    onCheckedChange={(checked) => patchConfig({ enableAi: checked ? 1 : 0 })}
                    ariaLabel="启用智联招聘 AI 智能匹配拦截"
                  />
                </SettingRow>

                <SettingRow
                  vertical
                  label="已自动接入的全局能力"
                  description="智联招聘已与全局黑名单、AI 评分引擎及企业微信推送打通："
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
                        自动跳过黑名单公司与外包/销售/标注类岗位词。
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
                        同步 AI 大脑的多方向简历与阈值，精准拦截低分岗位。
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
                        每次投递成功、任务启停与汇总战报自动推送群机器人。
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
        title="退出智联招聘登录？"
        description="确认后将清空本地 Cookie。"
        confirmLabel="确认退出"
        destructive
        onConfirm={() => void handleLogout()}
        onCancel={() => setShowLogoutDialog(false)}
      />
    </div>
  )
}
