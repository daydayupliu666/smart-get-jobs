'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Save, Play, Square, LogOut, AlertCircle, Search, BarChart3, Terminal, Sparkles, ShieldCheck, BellRing } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { TagInput } from '@/components/ui/tag-input'
import { MultiSelect } from '@/components/ui/multi-select'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { AppleSegmentedControl, SettingRow, SpotlightPanel } from '@/components/ui/apple-primitives'
import AnalysisContent from '@/app/51job/analysis/AnalysisContent'
import LiveEventFeed from '@/app/components/LiveEventFeed'
import { useWorkspace } from '@/components/WorkspaceProvider'
import { apiUrl } from '@/lib/api'
import { cn } from '@/lib/utils'

interface Job51Config {
  id?: number
  keywords?: string
  jobArea?: string
  salary?: string
  enableAi?: number
}

interface Job51Option {
  name: string
  code: string
}

const MAX_SALARY_SELECTIONS = 5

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
  return t.replace(/，/g, ',').split(',').map((s) => s.trim()).filter(Boolean)
}

export default function Job51Page() {
  const {
    backendStatus,
    platforms,
    events,
    sseConnected,
    startPlatform,
    stopPlatform,
    clearEvents,
    toast,
    setPlatformLoginLocal,
  } = useWorkspace()
  const runtime = platforms['51job']

  const [tab, setTab] = useState<'config' | 'logs' | 'analytics'>('config')
  const [config, setConfig] = useState<Job51Config>({ keywords: '', jobArea: '', salary: '', enableAi: 1 })
  const [options, setOptions] = useState<{ jobArea: Job51Option[]; salary: Job51Option[] }>({ jobArea: [], salary: [] })
  const [selectedAreas, setSelectedAreas] = useState<string[]>([])
  const [selectedSalaries, setSelectedSalaries] = useState<string[]>([])
  const [isCustomArea, setIsCustomArea] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [showLogoutDialog, setShowLogoutDialog] = useState(false)

  const fetchAllData = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/51job/config'))
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      const opts = data.options || { jobArea: [], salary: [] }
      const conf: Job51Config = data.config || { keywords: '', jobArea: '', salary: '', enableAi: 1 }
      const rawAreas = parseMultiTokensFromDb(conf.jobArea).filter((v) => v !== '0' && v !== '000000' && v !== '不限')
      const rawSalaries = parseMultiTokensFromDb(conf.salary)
      const areaList: Job51Option[] = opts.jobArea || []
      const salaryList: Job51Option[] = opts.salary || []

      const areaCodes: string[] = []
      let hasUnmatchedArea = false
      for (const raw of rawAreas) {
        const match = areaList.find((o) => o.code === raw || o.name === raw)
        if (match) {
          if (!areaCodes.includes(match.code)) areaCodes.push(match.code)
        } else {
          hasUnmatchedArea = true
        }
      }

      const salaryCodes = rawSalaries
        .map((raw) => salaryList.find((o) => o.code === raw || o.name === raw)?.code || raw)
        .filter(Boolean)
        .slice(0, MAX_SALARY_SELECTIONS)

      setOptions(opts)
      setConfig({
        ...conf,
        keywords: parseKeywordsFromDb(conf.keywords),
        jobArea: rawAreas.join(', '),
        salary: JSON.stringify(salaryCodes),
        enableAi: conf.enableAi === 0 ? 0 : 1,
      })
      setSelectedAreas(areaCodes)
      setSelectedSalaries(salaryCodes)
      setIsCustomArea(Boolean(rawAreas.length > 0 && areaCodes.length === 0 && hasUnmatchedArea))
      setDirty(false)
    } catch (error) {
      console.error('加载 51job 配置失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchAllData()
  }, [fetchAllData])

  const handleSave = async () => {
    setSaving(true)
    try {
      const areaNames = isCustomArea
        ? parseMultiTokensFromDb(config.jobArea)
        : selectedAreas
            .map((code) => (options.jobArea || []).find((o) => o.code === code)?.name || code)
            .filter(Boolean)
      const salaryNames = selectedSalaries
        .map((code) => (options.salary || []).find((o) => o.code === code)?.name || '')
        .filter(Boolean)

      const res = await fetch(apiUrl('/api/51job/config'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...config,
          keywords: serializeKeywordsForDb(config.keywords),
          jobArea: areaNames.length ? JSON.stringify(areaNames) : '[]',
          salary: salaryNames.length ? JSON.stringify(salaryNames) : '[]',
          enableAi: config.enableAi === 0 ? 0 : 1,
        }),
      })
      if (!res.ok) throw new Error('failed')
      try {
        await fetch(apiUrl('/api/cookie/save?platform=51job'), { method: 'POST' })
      } catch {
        // ignore
      }
      await fetchAllData()
      toast({ type: 'success', title: '前程无忧配置已保存' })
    } catch {
      toast({ type: 'error', title: '保存失败' })
    } finally {
      setSaving(false)
    }
  }

  const handleLogout = async () => {
    setShowLogoutDialog(false)
    try {
      const res = await fetch(apiUrl('/api/51job/logout'), { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      setPlatformLoginLocal('51job', false)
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
      <section aria-labelledby="job51-page-heading" className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="rea-eyebrow mb-2" style={{ color: 'var(--route-accent)' }}>
            03 / 51JOB
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 id="job51-page-heading" className="font-editorial hero-headline text-4xl sm:text-5xl">前程无忧</h1>
            <span className="rounded-full border border-foreground/12 bg-foreground/[0.04] px-2.5 py-0.5 text-[11px] text-muted-foreground">
              兼容渠道
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn('h-1.5 w-1.5 rounded-full', runtime.loggedIn ? 'bg-emerald-400' : 'bg-amber-400')} />
              {runtime.running ? '投递中' : runtime.loggedIn ? '已登录' : '待登录'}
            </span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            支持多地区轮询、最多 5 组薪资区间、共享黑名单过滤、AI 勾选前智能拦截与企业微信实时播报。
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
            <Button type="button" size="sm" variant="destructive" onClick={() => void stopPlatform('51job')}>
              <Square className="h-3.5 w-3.5 fill-current" /> 停止
            </Button>
          ) : (
            <Button type="button" size="sm" variant={dirty ? 'outline' : 'default'} disabled={!runtime.loggedIn || backendStatus !== 'online'} onClick={() => void startPlatform('51job')}>
              <Play className="h-3.5 w-3.5 fill-current" /> 开始投递
            </Button>
          )}
          <Button type="button" size="sm" variant="ghost" onClick={() => setShowLogoutDialog(true)}>
            <LogOut className="h-3.5 w-3.5" /> 退出
          </Button>
        </div>
      </section>

      <AppleSegmentedControl<'config' | 'logs' | 'analytics'>
        layoutId="job51-segmented"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'config', label: '渠道配置', icon: <Search className="h-3.5 w-3.5" /> },
          { value: 'logs', label: '实时日志', icon: <Terminal className="h-3.5 w-3.5" /> },
          { value: 'analytics', label: '投递分析', icon: <BarChart3 className="h-3.5 w-3.5" /> },
        ]}
      />

      {tab === 'config' && (
        <div className="max-w-3xl space-y-6">
          <div>
            <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">检索参数</p>
            <SpotlightPanel>
              <div className="divide-y divide-foreground/[0.06]">
                <SettingRow vertical htmlFor="job51-keywords" label="搜索关键词">
                  <TagInput
                    id="job51-keywords"
                    value={config.keywords || ''}
                    onChange={(v) => {
                      setConfig((p) => ({ ...p, keywords: v }))
                      setDirty(true)
                    }}
                  />
                </SettingRow>
                <SettingRow
                  htmlFor="job51-area"
                  label="目标地区（支持多选）"
                  description={isCustomArea ? '输入多个地区名称（逗号分隔），例如 上海, 北京。' : '可多选多个城市按序轮询；留空默认全国不限。'}
                >
                  <div className="w-full space-y-1.5">
                    {isCustomArea ? (
                      <Input
                        id="job51-area"
                        value={config.jobArea || ''}
                        onChange={(e) => {
                          setConfig((p) => ({ ...p, jobArea: e.target.value }))
                          setDirty(true)
                        }}
                        placeholder="例如：上海, 北京, 深圳"
                      />
                    ) : (
                      <MultiSelect
                        options={(options.jobArea || []).filter((a) => a.name !== '不限' && a.code !== '0' && a.code !== '000000')}
                        selected={selectedAreas}
                        onChange={(vals) => {
                          setSelectedAreas(vals)
                          setDirty(true)
                        }}
                        placeholder="全国 / 不限（点击多选地区）"
                        className="w-full"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomArea((v) => !v)
                        setDirty(true)
                      }}
                      className="text-[11px] font-medium text-[#a1a4a5] transition-colors hover:text-white"
                    >
                      {isCustomArea ? '切换回地区多选列表' : '手动输入多个地区'}
                    </button>
                  </div>
                </SettingRow>
                <SettingRow label="薪资区间" description="最多可选 5 个区间。">
                  <MultiSelect
                    options={options.salary}
                    selected={selectedSalaries}
                    maxSelections={MAX_SALARY_SELECTIONS}
                    onChange={(v) => {
                      setSelectedSalaries(v)
                      setDirty(true)
                    }}
                    placeholder="不限薪资"
                    className="w-full"
                  />
                </SettingRow>
              </div>
            </SpotlightPanel>
          </div>

          <div>
            <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">智能过滤与联动能力</p>
            <SpotlightPanel>
              <div className="divide-y divide-foreground/[0.06]">
                <SettingRow
                  htmlFor="job51-enable-ai"
                  label="AI 批量勾选前智能拦截"
                  description="在批量勾选岗位前逐条调用 AI 大脑打分，低分或不相关岗位将不会被勾选投递。"
                >
                  <Switch
                    id="job51-enable-ai"
                    checked={config.enableAi !== 0}
                    onCheckedChange={(checked) => {
                      setConfig((p) => ({ ...p, enableAi: checked ? 1 : 0 }))
                      setDirty(true)
                    }}
                    ariaLabel="启用前程无忧 AI 智能匹配拦截"
                  />
                </SettingRow>

                <SettingRow
                  vertical
                  label="已自动接入的全局能力"
                  description="前程无忧已全面接入 BOSS 级风控与推送管线："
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
                        自动避开黑名单公司与外包/标注/销售类岗位词。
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
                        同步 AI 大脑的简历库与最低匹配分阈值自动把关。
                      </p>
                    </Link>

                    <Link
                      href="/env-config"
                      className="group rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 transition-colors hover:border-white/20 hover:bg-white/[0.04]"
                    >
                      <div className="flex items-center gap-2 text-xs font-medium text-white">
                        <BellRing className="h-3.5 w-3.5 text-amber-400" />
                        企微分页播报
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                        启动通知、每页批量投递清单与任务总结直达企微群。
                      </p>
                    </Link>
                  </div>
                </SettingRow>
              </div>
            </SpotlightPanel>
          </div>
        </div>
      )}

      {tab === 'logs' && <LiveEventFeed events={events} sseConnected={sseConnected} platformFilter="51job" onClear={clearEvents} />}
      {tab === 'analytics' && <AnalysisContent />}

      <ConfirmDialog
        open={showLogoutDialog}
        title="退出前程无忧登录？"
        description="确认后将清空本地 Cookie。"
        confirmLabel="确认退出"
        destructive
        onConfirm={() => void handleLogout()}
        onCancel={() => setShowLogoutDialog(false)}
      />
    </div>
  )
}
