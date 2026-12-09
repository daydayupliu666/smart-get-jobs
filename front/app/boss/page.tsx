'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Save,
  Play,
  Square,
  LogOut,
  Search,
  MessageSquareText,
  ShieldBan,
  Terminal,
  Upload,
  ZoomIn,
  X,
  Plus,
  Sparkles,
  BarChart3,
  AlertCircle,
  ArrowUpRight,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { TagInput } from '@/components/ui/tag-input'
import { MultiSelect, type MultiSelectOption } from '@/components/ui/multi-select'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  AppleSegmentedControl,
  SettingRow,
  SpotlightPanel,
} from '@/components/ui/apple-primitives'
import LiveEventFeed from '@/app/components/LiveEventFeed'
import { useWorkspace } from '@/components/WorkspaceProvider'
import { API_BASE, apiUrl } from '@/lib/api'
import { cn } from '@/lib/utils'

interface BossConfig {
  id?: number
  debugger?: number
  waitTime?: number
  keywords?: string
  cityCode?: string
  industry?: string
  jobType?: string
  experience?: string
  degree?: string
  salary?: string
  scale?: string
  stage?: string
  sayHi?: string
  enableAi?: number
  sendImgResume?: number
  allowRepeatChat?: number
  repeatChatMessages?: string
  filterDeadHr?: number
  deadStatus?: string
}

interface BossOption extends MultiSelectOption {
  id: number
  type: string
  sort_order?: number
  sortOrder?: number
}

interface BossOptions {
  city: BossOption[]
  industry: BossOption[]
  experience: BossOption[]
  jobType: BossOption[]
  salary: BossOption[]
  degree: BossOption[]
  scale: BossOption[]
  stage: BossOption[]
}

interface BlacklistItem {
  id: number
  value: string
  type: string
}

interface ResumeImageInfo {
  exists: boolean
  fileName?: string
  contentType?: string
  size?: number
  updatedAt?: number
  previewUrl?: string
}

type BossTab = 'filters' | 'greeting' | 'blacklist' | 'logs'

function parseListString(raw?: string): string[] {
  if (!raw) return []
  let s = raw.trim()
  if (s.startsWith('[') && s.endsWith(']')) s = s.slice(1, -1)
  if (!s) return []
  return s
    .split(',')
    .map((v) => v.trim().replace(/^"|"$/g, ''))
    .filter((v) => v.length > 0)
}

function toBracketList(list: string[]): string {
  if (!list || list.length === 0) return ''
  return `[${list.join(',')}]`
}

function toDisplayKeywords(raw?: string): string {
  if (!raw) return ''
  const s = raw.trim()
  if (s.startsWith('[') && s.endsWith(']')) {
    try {
      const arr = JSON.parse(s)
      if (Array.isArray(arr)) return arr.map((v) => String(v).trim()).filter(Boolean).join(', ')
    } catch {
      return s
        .slice(1, -1)
        .split(',')
        .map((v) => v.trim().replace(/^"|"$/g, ''))
        .filter(Boolean)
        .join(', ')
    }
  }
  return s
}

function formatFileSize(size?: number) {
  if (size == null) return ''
  return size >= 1024 * 1024
    ? `${(size / 1024 / 1024).toFixed(2)} MB`
    : `${Math.max(1, Math.round(size / 1024))} KB`
}

export default function BossPage() {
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

  const runtime = platforms.boss

  const [tab, setTab] = useState<BossTab>('filters')
  const [config, setConfig] = useState<BossConfig>({
    keywords: '',
    cityCode: '0',
    industry: '',
    jobType: '',
    experience: '',
    degree: '',
    salary: '',
    scale: '',
    stage: '',
    sayHi: '',
    enableAi: 0,
    sendImgResume: 0,
    allowRepeatChat: 0,
    repeatChatMessages: '',
    filterDeadHr: 0,
  })
  const [keywordsDisplay, setKeywordsDisplay] = useState('')
  const [selectedCity, setSelectedCity] = useState<string[]>([])
  const [selectedIndustry, setSelectedIndustry] = useState<string[]>([])
  const [selectedExperience, setSelectedExperience] = useState<string[]>([])
  const [selectedDegree, setSelectedDegree] = useState<string[]>([])
  const [selectedScale, setSelectedScale] = useState<string[]>([])
  const [selectedStage, setSelectedStage] = useState<string[]>([])
  const [selectedSalary, setSelectedSalary] = useState<string[]>([])

  const [options, setOptions] = useState<BossOptions>({
    city: [],
    industry: [],
    experience: [],
    jobType: [],
    salary: [],
    degree: [],
    scale: [],
    stage: [],
  })

  const [blacklist, setBlacklist] = useState<BlacklistItem[]>([])
  const [newBlacklistKeyword, setNewBlacklistKeyword] = useState('')
  const [blacklistType, setBlacklistType] = useState<'company' | 'job' | 'recruiter'>('company')
  const [addingBlacklist, setAddingBlacklist] = useState(false)

  const [resumeImage, setResumeImage] = useState<ResumeImageInfo>({ exists: false })
  const [resumeImageUploading, setResumeImageUploading] = useState(false)
  const [localResumePreviewUrl, setLocalResumePreviewUrl] = useState<string | null>(null)
  const [showResumePreview, setShowResumePreview] = useState(false)
  const resumeInputRef = useRef<HTMLInputElement>(null)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [showLogoutDialog, setShowLogoutDialog] = useState(false)

  useEffect(() => {
    return () => {
      if (localResumePreviewUrl) URL.revokeObjectURL(localResumePreviewUrl)
    }
  }, [localResumePreviewUrl])

  const fetchAllData = useCallback(async () => {
    try {
      const response = await fetch(apiUrl('/api/boss/config'))
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = await response.json()

      const fetchedResume: ResumeImageInfo = data.resumeImage?.exists ? data.resumeImage : { exists: false }
      setResumeImage(fetchedResume)

      const sortByOrder = (list: BossOption[]) => {
        const hasOrder = list.some((o) => o.sortOrder != null || o.sort_order != null)
        if (!hasOrder) return list
        return [...list]
          .map((o, idx) => ({ o, idx }))
          .sort((a, b) => {
            const ar = a.o.sortOrder ?? a.o.sort_order
            const br = b.o.sortOrder ?? b.o.sort_order
            if (ar == null && br == null) return a.idx - b.idx
            if (ar == null) return 1
            if (br == null) return -1
            return ar !== br ? ar - br : a.idx - b.idx
          })
          .map(({ o }) => o)
      }

      const rawOpts = data.options || {}
      const sortedCity = sortByOrder(rawOpts.city || []).filter(
        (c) => c.code !== '0' && c.name !== '不限'
      )
      const sortedIndustry = sortByOrder(rawOpts.industry || [])
      const nextOpts: BossOptions = {
        city: sortedCity,
        industry: sortedIndustry,
        experience: rawOpts.experience || [],
        jobType: rawOpts.jobType || [],
        salary: rawOpts.salary || [],
        degree: rawOpts.degree || [],
        scale: rawOpts.scale || [],
        stage: rawOpts.stage || [],
      }
      setOptions(nextOpts)

      const toCodes = (opts: BossOption[], items: string[]) => {
        const codeSet = new Set(opts.map((o) => o.code))
        return items.map((it) => {
          if (codeSet.has(it)) return it
          return opts.find((o) => o.name === it)?.code ?? it
        })
      }

      if (data.config) {
        const cfg = data.config
        const firstToken = (raw?: string) => {
          const list = parseListString(raw)
          return list.length > 0 ? list[0] : (raw || '')
        }
        const parsedCityCodes = toCodes(sortedCity, parseListString(cfg.cityCode)).filter(
          (code) => code && code !== '0' && code !== '不限'
        )
        const jobTypeHead = firstToken(cfg.jobType)
        const matchedJobType =
          nextOpts.jobType.find((t) => t.code === jobTypeHead) ||
          nextOpts.jobType.find((t) => t.name === jobTypeHead)

        setConfig({
          ...cfg,
          cityCode: toBracketList(parsedCityCodes),
          jobType: matchedJobType ? matchedJobType.code : '',
          allowRepeatChat: cfg.allowRepeatChat ?? 0,
          repeatChatMessages: cfg.repeatChatMessages ?? '',
          filterDeadHr: cfg.filterDeadHr ?? 0,
          enableAi: Number(cfg.enableAi) === 1 || String(cfg.enableAi).toLowerCase() === 'true' ? 1 : 0,
          sendImgResume: fetchedResume.exists ? (cfg.sendImgResume ?? 0) : 0,
        })
        setKeywordsDisplay(toDisplayKeywords(cfg.keywords))
        setSelectedCity(parsedCityCodes)
        setSelectedIndustry(toCodes(nextOpts.industry, parseListString(cfg.industry)))
        setSelectedExperience(toCodes(nextOpts.experience, parseListString(cfg.experience)))
        setSelectedDegree(toCodes(nextOpts.degree, parseListString(cfg.degree)))
        setSelectedScale(toCodes(nextOpts.scale, parseListString(cfg.scale)))
        setSelectedStage(toCodes(nextOpts.stage, parseListString(cfg.stage)))
        setSelectedSalary(toCodes(nextOpts.salary, parseListString(cfg.salary)))
      }

      if (data.blacklist) {
        setBlacklist(
          data.blacklist.map((item: BlacklistItem) => ({
            ...item,
            type: item.type === 'boss' ? 'company' : item.type,
          }))
        )
      }
      setDirty(false)
    } catch (error) {
      console.error('加载 BOSS 配置失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchAllData()
  }, [fetchAllData])

  const patchConfig = (patch: Partial<BossConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }))
    setDirty(true)
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const payload: BossConfig = {
        ...config,
        keywords: keywordsDisplay,
        cityCode: toBracketList(selectedCity),
        industry: toBracketList(selectedIndustry),
        experience: toBracketList(selectedExperience),
        degree: toBracketList(selectedDegree),
        scale: toBracketList(selectedScale),
        stage: toBracketList(selectedStage),
        salary: toBracketList(selectedSalary),
      }
      const response = await fetch(apiUrl('/api/boss/config'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)

      try {
        await fetch(apiUrl('/api/cookie/save?platform=boss'), { method: 'POST' })
      } catch {
        // ignore
      }

      await fetchAllData()
      toast({
        type: 'success',
        title: 'BOSS 直聘配置已保存',
        description: '筛选策略与 Cookie 已同步，下次启动投递生效。',
      })
    } catch {
      toast({ type: 'error', title: '保存失败', description: '请确认本地服务已运行。' })
    } finally {
      setSaving(false)
    }
  }

  const handleResumeImageChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/gif'])
    if ((!allowedTypes.has(file.type) && !/\.(png|jpe?g|gif)$/i.test(file.name)) || file.size === 0) {
      toast({ type: 'error', title: '格式不支持', description: '仅支持 PNG / JPG / GIF 图片。' })
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({ type: 'error', title: '图片超过 10MB', description: '请压缩后重新上传。' })
      return
    }

    setLocalResumePreviewUrl(URL.createObjectURL(file))
    setResumeImageUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const response = await fetch(apiUrl('/api/boss/config/resume-image'), {
        method: 'POST',
        body: formData,
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.message || `HTTP ${response.status}`)
      setResumeImage(data.resumeImage || { exists: true })
      setLocalResumePreviewUrl(null)
      toast({ type: 'success', title: '图片简历已上传', description: '可点击放大核对清晰度。' })
    } catch (error) {
      setLocalResumePreviewUrl(null)
      toast({
        type: 'error',
        title: '上传失败',
        description: error instanceof Error ? error.message : '请确认后端已启动',
      })
    } finally {
      setResumeImageUploading(false)
    }
  }

  const handleAddBlacklist = async () => {
    const val = newBlacklistKeyword.trim()
    if (!val) return
    setAddingBlacklist(true)
    try {
      const response = await fetch(apiUrl('/api/boss/config/blacklist'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: val, type: blacklistType }),
      })
      if (!response.ok) throw new Error('failed')
      setNewBlacklistKeyword('')
      await fetchAllData()
      toast({ type: 'success', title: '已加入黑名单', description: `已屏蔽「${val}」` })
    } catch {
      toast({ type: 'error', title: '添加失败', description: '请检查本地后端连接' })
    } finally {
      setAddingBlacklist(false)
    }
  }

  const handleDeleteBlacklist = async (item: BlacklistItem) => {
    try {
      const response = await fetch(apiUrl(`/api/boss/config/blacklist/${item.id}`), { method: 'DELETE' })
      if (!response.ok) throw new Error('failed')
      setBlacklist((prev) => prev.filter((b) => b.id !== item.id))
      toast({ type: 'info', title: '已移出黑名单', description: item.value })
    } catch {
      toast({ type: 'error', title: '移除失败' })
    }
  }

  const handleLogout = async () => {
    setShowLogoutDialog(false)
    try {
      const response = await fetch(apiUrl('/api/boss/logout'), { method: 'POST' })
      const data = await response.json().catch(() => ({}))
      if (data.success) {
        setPlatformLoginLocal('boss', false)
        toast({ type: 'success', title: '已退出 BOSS 直聘登录', description: 'Cookie 已清空' })
      } else {
        toast({ type: 'error', title: '退出失败', description: data.message })
      }
    } catch {
      toast({ type: 'error', title: '退出失败', description: '后端连接异常' })
    }
  }

  const resumePreviewUrl =
    localResumePreviewUrl ||
    (resumeImage.exists && resumeImage.previewUrl
      ? `${API_BASE}${resumeImage.previewUrl}?v=${resumeImage.updatedAt || 0}`
      : null)

  const bossEventCount = useMemo(() => events.filter((e) => e.platform === 'boss').length, [events])
  const scopedBlacklist = useMemo(
    () => blacklist.filter((b) => b.type === blacklistType),
    [blacklist, blacklistType]
  )

  if (loading) {
    return (
      <div className="space-y-6 pt-4">
        <div className="h-12 w-64 animate-pulse rounded-xl bg-foreground/[0.06]" />
        <div className="h-72 animate-pulse rounded-2xl bg-foreground/[0.04]" />
      </div>
    )
  }

  return (
    <div className="space-y-8 pt-10">
      {/* Open Architectural Editorial Intro (Single Page Banner Compliance) */}
      <section aria-labelledby="boss-page-heading" className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="rea-eyebrow mb-2" style={{ color: 'var(--route-accent)' }}>
            01 / BOSS ZHIPIN
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 id="boss-page-heading" className="font-editorial hero-headline text-4xl sm:text-5xl">
              BOSS 直聘
            </h1>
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
              {runtime.running ? '自动投递中' : runtime.checking ? '检测登录中' : runtime.loggedIn ? '已扫码登录' : '待扫码登录'}
            </span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            配置目标检索范围、AI 智能开场白、图片简历直发与黑名单拦截规则。
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {dirty && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
              <AlertCircle className="h-3.5 w-3.5" /> 未保存更改
            </span>
          )}
          <Button
            type="button"
            size="sm"
            variant={dirty ? 'default' : 'outline'}
            disabled={saving}
            onClick={() => void handleSave()}
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? '保存中…' : '保存配置'}
          </Button>
          {runtime.running ? (
            <Button type="button" size="sm" variant="destructive" onClick={() => void stopPlatform('boss')}>
              <Square className="h-3.5 w-3.5 fill-current" /> 停止投递
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant={dirty ? 'outline' : 'default'}
              disabled={!runtime.loggedIn || backendStatus !== 'online'}
              onClick={() => void startPlatform('boss')}
            >
              <Play className="h-3.5 w-3.5 fill-current" /> 开始投递
            </Button>
          )}
          <Button type="button" size="sm" variant="ghost" onClick={() => setShowLogoutDialog(true)}>
            <LogOut className="h-3.5 w-3.5" /> 退出
          </Button>
          <Button asChild size="sm" variant="ghost">
            <Link href="/boss/analysis">
              <BarChart3 className="h-3.5 w-3.5" /> 分析
            </Link>
          </Button>
        </div>
      </section>

      {/* Apple Spring-Sliding Segmented Control */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AppleSegmentedControl<BossTab>
          layoutId="boss-segmented"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'filters', label: '投递筛选', icon: <Search className="h-3.5 w-3.5" /> },
            { value: 'greeting', label: '招呼与图片简历', icon: <MessageSquareText className="h-3.5 w-3.5" /> },
            { value: 'blacklist', label: '黑名单', badge: blacklist.length, icon: <ShieldBan className="h-3.5 w-3.5" /> },
            { value: 'logs', label: '实时日志', badge: bossEventCount || undefined, icon: <Terminal className="h-3.5 w-3.5" /> },
          ]}
        />

        <Link
          href="/ai-config"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a1a4a5] transition-colors hover:text-white"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {config.enableAi === 1 ? 'AI 定制招呼已开启 · 调整人设' : '前往开启 AI 定制招呼'}
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Tab Content with Subtle Spring Transition */}
      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
        >
          {/* TAB 1: Apple/Raycast Inset Grouped Settings */}
          {tab === 'filters' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-8">
                <div>
                  <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">目标检索</p>
                  <SpotlightPanel>
                    <div className="divide-y divide-foreground/[0.06]">
                      <SettingRow
                        vertical
                        htmlFor="boss-keywords"
                        label="搜索岗位关键词"
                        description="输入职位名称后按回车或逗号添加标签，系统会按顺序自动检索投递。"
                      >
                        <TagInput
                          id="boss-keywords"
                          value={keywordsDisplay}
                          onChange={(v) => {
                            setKeywordsDisplay(v)
                            setDirty(true)
                          }}
                          placeholder="如：Java架构师、大模型应用、前端负责人…"
                        />
                      </SettingRow>

                      <SettingRow label="工作城市" description="支持多选城市，系统会按顺序依次切换检索投递；不选则默认不限。">
                        <MultiSelect
                          options={options.city}
                          selected={selectedCity}
                          onChange={(v) => {
                            setSelectedCity(v)
                            setDirty(true)
                          }}
                          placeholder="不限城市（支持多选）"
                          className="w-full"
                        />
                      </SettingRow>

                      <SettingRow label="期望薪资" description="可多选区间，未选则不限。">
                        <MultiSelect
                          options={options.salary}
                          selected={selectedSalary}
                          onChange={(v) => {
                            setSelectedSalary(v)
                            setDirty(true)
                          }}
                          placeholder="不限薪资"
                          className="w-full"
                        />
                      </SettingRow>

                      <SettingRow label="工作经验" description="可多选经验档位。">
                        <MultiSelect
                          options={options.experience}
                          selected={selectedExperience}
                          onChange={(v) => {
                            setSelectedExperience(v)
                            setDirty(true)
                          }}
                          placeholder="不限经验"
                          className="w-full"
                        />
                      </SettingRow>

                      <SettingRow htmlFor="boss-jobtype" label="职位类型">
                        <Select
                          id="boss-jobtype"
                          value={config.jobType || ''}
                          onChange={(e) => patchConfig({ jobType: e.target.value })}
                          placeholder="不限职位类型"
                          className="w-full"
                        >
                          {options.jobType.map((t) => (
                            <option key={t.id} value={t.code}>
                              {t.name}
                            </option>
                          ))}
                        </Select>
                      </SettingRow>
                    </div>
                  </SpotlightPanel>
                </div>

                <div>
                  <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">公司与背景门槛（可选）</p>
                  <SpotlightPanel>
                    <div className="divide-y divide-foreground/[0.06]">
                      <SettingRow label="公司行业">
                        <MultiSelect
                          options={options.industry}
                          selected={selectedIndustry}
                          onChange={(v) => {
                            setSelectedIndustry(v)
                            setDirty(true)
                          }}
                          placeholder="不限行业"
                          className="w-full"
                        />
                      </SettingRow>
                      <SettingRow label="学历要求">
                        <MultiSelect
                          options={options.degree}
                          selected={selectedDegree}
                          onChange={(v) => {
                            setSelectedDegree(v)
                            setDirty(true)
                          }}
                          placeholder="不限学历"
                          className="w-full"
                        />
                      </SettingRow>
                      <SettingRow label="公司规模">
                        <MultiSelect
                          options={options.scale}
                          selected={selectedScale}
                          onChange={(v) => {
                            setSelectedScale(v)
                            setDirty(true)
                          }}
                          placeholder="不限规模"
                          className="w-full"
                        />
                      </SettingRow>
                      <SettingRow label="融资阶段">
                        <MultiSelect
                          options={options.stage}
                          selected={selectedStage}
                          onChange={(v) => {
                            setSelectedStage(v)
                            setDirty(true)
                          }}
                          placeholder="不限融资阶段"
                          className="w-full"
                        />
                      </SettingRow>
                    </div>
                  </SpotlightPanel>
                </div>
              </div>

              {/* Right Column: Clean Automation Toggles */}
              <div className="lg:col-span-4">
                <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">智能提效开关</p>
                <SpotlightPanel>
                  <div className="divide-y divide-foreground/[0.06]">
                    <div className="flex items-center justify-between gap-4 px-5 py-4">
                      <div>
                        <p className="text-[13.5px] font-medium text-foreground">AI 智能打招呼</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          自动分析岗位 JD 撰写高匹配开场白。
                        </p>
                      </div>
                      <Switch
                        id="boss-enable-ai"
                        ariaLabel="启用 AI 智能打招呼"
                        checked={config.enableAi === 1}
                        onCheckedChange={(checked) => patchConfig({ enableAi: checked ? 1 : 0 })}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-4 px-5 py-4">
                      <div>
                        <p className="text-[13.5px] font-medium text-foreground">过滤不活跃 HR</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          自动跳过活跃状态包含“年”等沉睡账号。
                        </p>
                      </div>
                      <Switch
                        id="boss-dead-hr"
                        ariaLabel="启用过滤不活跃 HR"
                        checked={config.filterDeadHr === 1}
                        onCheckedChange={(checked) => patchConfig({ filterDeadHr: checked ? 1 : 0 })}
                      />
                    </div>
                  </div>
                </SpotlightPanel>
              </div>
            </div>
          )}

          {/* TAB 2: Greeting & Image Resume */}
          {tab === 'greeting' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-7">
                <div>
                  <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">沟通文案策略</p>
                  <SpotlightPanel>
                    <div className="divide-y divide-foreground/[0.06]">
                      <SettingRow
                        vertical
                        htmlFor="boss-sayhi"
                        label="首次沟通默认招呼语"
                        description="开启 AI 时由大模型优先生成，未返回有效内容时以此作为兜底。"
                      >
                        <Textarea
                          id="boss-sayhi"
                          rows={5}
                          value={config.sayHi ?? ''}
                          onChange={(e) => patchConfig({ sayHi: e.target.value })}
                          placeholder="输入你的精炼自我介绍与求职意向…"
                          className="bg-background/50 text-sm leading-6"
                        />
                      </SettingRow>

                      <div className="px-5 py-4 space-y-3">
                        <div className="flex items-center justify-between gap-4">
                          <div>
                            <p className="text-[13.5px] font-medium text-foreground">向已沟通 Boss 二次跟进</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              遇到“继续沟通”时从下方随机抽一条发送；关闭则跳过。
                            </p>
                          </div>
                          <Switch
                            id="boss-repeat-chat"
                            ariaLabel="向已沟通 Boss 二次跟进"
                            checked={config.allowRepeatChat === 1}
                            onCheckedChange={(checked) => patchConfig({ allowRepeatChat: checked ? 1 : 0 })}
                          />
                        </div>
                        <Textarea
                          rows={5}
                          disabled={config.allowRepeatChat !== 1}
                          value={config.repeatChatMessages ?? ''}
                          onChange={(e) => patchConfig({ repeatChatMessages: e.target.value })}
                          placeholder="每行填写一条二次跟进消息（空行忽略）"
                          className="bg-background/50 text-sm leading-6"
                        />
                      </div>
                    </div>
                  </SpotlightPanel>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="mb-2 flex items-center justify-between px-1">
                  <p className="text-xs font-medium text-muted-foreground">简历直发（支持 PDF 多方向路由）</p>
                  <Link href="/ai-config" className="text-xs font-medium text-[#d6d9dc] transition-colors [@media(hover:hover)]:hover:text-white">
                    管理多方向 PDF 简历库 →
                  </Link>
                </div>
                <SpotlightPanel className="p-5">
                  <div className="flex min-h-[240px] items-center justify-center overflow-hidden rounded-xl border border-dashed border-foreground/15 bg-background/40">
                    {resumePreviewUrl ? (
                      <button
                        type="button"
                        onClick={() => setShowResumePreview(true)}
                        className="group relative flex h-full w-full cursor-zoom-in items-center justify-center p-3"
                      >
                        <Image
                          src={resumePreviewUrl}
                          alt="图片简历预览"
                          width={340}
                          height={240}
                          unoptimized
                          className="max-h-64 w-auto rounded-lg object-contain"
                        />
                        <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/75 px-3 py-1 text-[11px] text-white opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100">
                          <ZoomIn className="h-3.5 w-3.5" /> 放大核对
                        </span>
                      </button>
                    ) : (
                      <div className="px-6 py-10 text-center">
                        <Upload className="mx-auto h-6 w-6 text-muted-foreground/60" />
                        <p className="mt-2.5 text-xs font-medium text-foreground">尚未上传图片简历</p>
                        <p className="mt-1 text-[11px] text-muted-foreground">PNG / JPG / GIF，≤ 10MB</p>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <input
                      ref={resumeInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/gif,.png,.jpg,.jpeg,.gif"
                      onChange={handleResumeImageChange}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={resumeImageUploading}
                      onClick={() => resumeInputRef.current?.click()}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {resumeImageUploading ? '上传中…' : resumeImage.exists ? '替换图片简历' : '上传图片简历'}
                    </Button>
                    {resumeImage.exists && (
                      <span className="font-mono-data text-[11px] text-muted-foreground">
                        {resumeImage.fileName || 'resume.jpg'} {resumeImage.size ? `· ${formatFileSize(resumeImage.size)}` : ''}
                      </span>
                    )}
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-4 border-t border-foreground/[0.07] pt-4">
                    <div>
                      <p className="text-[13.5px] font-medium text-foreground">招呼后自动发送图片简历</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {resumeImage.exists ? '发完开场白立刻自动附带简历图。' : '请先上传简历图再开启。'}
                      </p>
                    </div>
                    <Switch
                      ariaLabel="招呼后自动发送图片简历"
                      disabled={!resumeImage.exists}
                      checked={config.sendImgResume === 1}
                      onCheckedChange={(checked) => patchConfig({ sendImgResume: checked ? 1 : 0 })}
                    />
                  </div>
                </SpotlightPanel>
              </div>
            </div>
          )}

          {/* TAB 3: Clean Segmented Blacklist */}
          {tab === 'blacklist' && (
            <div className="space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <AppleSegmentedControl<'company' | 'job' | 'recruiter'>
                  layoutId="blacklist-type"
                  value={blacklistType}
                  onChange={setBlacklistType}
                  options={[
                    { value: 'company', label: '屏蔽公司', badge: blacklist.filter((b) => b.type === 'company').length },
                    { value: 'job', label: '屏蔽岗位', badge: blacklist.filter((b) => b.type === 'job').length },
                    { value: 'recruiter', label: '屏蔽 HR', badge: blacklist.filter((b) => b.type === 'recruiter').length },
                  ]}
                />

                <div className="flex flex-1 gap-2 sm:max-w-md">
                  <Input
                    value={newBlacklistKeyword}
                    onChange={(e) => setNewBlacklistKeyword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleAddBlacklist()
                    }}
                    placeholder={
                      blacklistType === 'company'
                        ? '输入屏蔽公司名，回车添加…'
                        : blacklistType === 'job'
                          ? '输入屏蔽岗位词，回车添加…'
                          : '输入屏蔽 HR 头衔，回车添加…'
                    }
                    className="rounded-full bg-foreground/[0.04] px-4"
                  />
                  <Button type="button" size="default" disabled={addingBlacklist} onClick={() => void handleAddBlacklist()}>
                    <Plus className="h-4 w-4" /> 添加
                  </Button>
                </div>
              </div>

              <SpotlightPanel className="p-5">
                {scopedBlacklist.length === 0 ? (
                  <p className="py-10 text-center text-xs text-muted-foreground">
                    当前分类暂无屏蔽词。投递结束后，回复“不合适”的公司也会自动同步到黑名单。
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {scopedBlacklist.map((item) => (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-foreground/12 bg-foreground/[0.04] px-3 py-1 text-xs font-medium text-foreground/90 transition-colors hover:border-rose-500/40"
                      >
                        <span>{item.value}</span>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBlacklist(item)}
                          className="rounded-full p-0.5 text-muted-foreground hover:bg-rose-500/20 hover:text-rose-300"
                          aria-label={`移除 ${item.value}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </SpotlightPanel>
            </div>
          )}

          {/* TAB 4: Live Logs */}
          {tab === 'logs' && (
            <LiveEventFeed
              events={events}
              sseConnected={sseConnected}
              platformFilter="boss"
              onClear={clearEvents}
              maxHeightClass="max-h-[540px]"
            />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Fullscreen Lightbox */}
      {showResumePreview && resumePreviewUrl && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setShowResumePreview(false)}
        >
          <div className="relative max-h-[90vh] max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setShowResumePreview(false)}
              className="absolute -right-2 -top-11 inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs text-white backdrop-blur-md hover:bg-white/25"
            >
              <X className="h-3.5 w-3.5" /> 关闭
            </button>
            <Image
              src={resumePreviewUrl}
              alt="图片简历大图"
              width={900}
              height={1200}
              unoptimized
              className="max-h-[85vh] w-auto rounded-xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}

      <ConfirmDialog
        open={showLogoutDialog}
        title="退出 BOSS 直聘登录？"
        description="确认后将清理数据库与浏览器 Cookie，下次投递需重新扫码登录。"
        confirmLabel="确认退出"
        destructive
        onConfirm={() => void handleLogout()}
        onCancel={() => setShowLogoutDialog(false)}
      />
    </div>
  )
}
