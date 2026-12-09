'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import {
  Play,
  Square,
  RefreshCw,
  ArrowRight,
  ArrowUpRight,
  Sparkles,
  BriefcaseBusiness,
  Crosshair,
  Building2,
  Compass,
  SlidersHorizontal,
  ExternalLink,
  ShieldBan,
  ImageIcon,
  Bell,
  Clock3,
  Cookie,
  UserX,
  Copy,
  Check,
  Terminal,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { AppleSegmentedControl, SpotlightPanel } from '@/components/ui/apple-primitives'
import { AppleCardCarousel } from '@/components/ui/apple-carousel'
import LiveEventFeed from '@/app/components/LiveEventFeed'
import { PLATFORM_META, useWorkspace, type PlatformId } from '@/components/WorkspaceProvider'
import { API_BASE, apiUrl } from '@/lib/api'
import { cn } from '@/lib/utils'

const EngineCore3D = dynamic(() => import('@/components/EngineCore3D'), {
  ssr: false,
})

interface ChannelKpi {
  total: number
  delivered: number
  pending: number
  filtered: number
  failed: number
  avgMonthlyK?: number | null
}

interface RecentJob {
  id: string
  platform: PlatformId
  companyName: string
  jobName: string
  salary: string
  location: string
  deliveryStatus: string
  jobUrl?: string
  matchedDirection?: string
  matchScore?: number | null
}

interface ReadinessState {
  modelConfigured: boolean
  modelName: string
  botEnabled: boolean
  enableAi: boolean
  filterDeadHr: boolean
  resumeUploaded: boolean
  sendImgResume: boolean
  blacklistCount: number
  introduce: string
  prompt: string
  bossKeywords: string[]
  bossCity: string
  liepinKeywords: string[]
  liepinCity: string
}

const SAMPLE_JD = `岗位：高级后端研发工程师（Java / AI 应用方向）
职责：负责核心高并发微服务架构设计与稳定性治理，结合大模型 Agent 能力落地业务提效工具。
要求：3年以上 Java / Spring Boot 经验，熟悉缓存与数据库调优，有 LLM / Playwright 自动化经验优先。`

const INLINE_PERSONAS = [
  {
    id: 'pragmatic',
    label: '精炼务实',
    prompt:
      '请根据我的经历与目标岗位 JD，用第一人称写一段 80-110 字的 Boss 直聘开场白：直接点出最匹配的 2 项硬核经验或量化成果，语气自然务实，无客套废话与 Markdown。',
  },
  {
    id: 'metrics',
    label: '量化成果',
    prompt:
      '结合候选人背景与岗位要求，提炼最硬核的性能提升或业务规模数据，写一段 90 字以内的简短开场白，纯文本输出。',
  },
  {
    id: 'painpoint',
    label: '痛点切入',
    prompt:
      '提取目标岗位 JD 最核心的 1 个业务技术挑战，结合过往相似解法，写一段 90-110 字开场白展现即插即用的资深感，纯文本输出。',
  },
  {
    id: 'natural',
    label: '自然破冰',
    prompt:
      '用像真人同事聊天的轻松真诚口吻，结合我的背景和岗位写一段 70-95 字的打招呼消息，禁用公文套话。',
  },
] as const

function parseKeywords(raw?: string): string[] {
  if (!raw) return []
  const s = raw.trim()
  if (s.startsWith('[') && s.endsWith(']')) {
    try {
      const arr = JSON.parse(s)
      if (Array.isArray(arr)) return arr.map((x) => String(x).trim()).filter(Boolean)
    } catch {
      return s
        .slice(1, -1)
        .split(',')
        .map((x) => x.trim().replace(/^"|"$/g, ''))
        .filter(Boolean)
    }
  }
  return s
    .replace(/，/g, ',')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
}

export default function ResendMasterHomePage() {
  const {
    backendStatus,
    platforms,
    events,
    sseConnected,
    startPlatform,
    stopPlatform,
    refreshStatuses,
    clearEvents,
    toast,
  } = useWorkspace()

  const [refreshing, setRefreshing] = useState(false)
  const [togglingAi, setTogglingAi] = useState(false)
  const [launchHovered, setLaunchHovered] = useState(false)
  const [selectedChannel, setSelectedChannel] = useState<PlatformId>('boss')
  const [channelStats, setChannelStats] = useState<Partial<Record<PlatformId, ChannelKpi>>>({})
  const [recentJobs, setRecentJobs] = useState<RecentJob[]>([])

  // Inline AI Studio (Section 5)
  const [personaId, setPersonaId] = useState<string>('pragmatic')
  const [sandboxJd, setSandboxJd] = useState(SAMPLE_JD)
  const [generating, setGenerating] = useState(false)
  const [aiPreview, setAiPreview] = useState<{
    ok: boolean
    text: string
    ms: number
    shouldDeliver?: boolean
    score?: number
    matchedDirection?: string
    resumeName?: string
    angle?: string
    reason?: string
  } | null>(null)
  const [copied, setCopied] = useState(false)

  const [readiness, setReadiness] = useState<ReadinessState>({
    modelConfigured: false,
    modelName: '',
    botEnabled: false,
    enableAi: false,
    filterDeadHr: false,
    resumeUploaded: false,
    sendImgResume: false,
    blacklistCount: 0,
    introduce: '',
    prompt: '',
    bossKeywords: [],
    bossCity: '',
    liepinKeywords: [],
    liepinCity: '',
  })

  const loadDashboardData = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true)
    try {
      const [
        envRes,
        aiRes,
        bossCfgRes,
        liepinCfgRes,
        bossStatsRes,
        liepinStatsRes,
        job51StatsRes,
        zhilianStatsRes,
        bossListRes,
        liepinListRes,
      ] = await Promise.allSettled([
        fetch(apiUrl('/api/config')).then((r) => (r.ok ? r.json() : null)),
        fetch(apiUrl('/api/ai/config')).then((r) => (r.ok ? r.json() : null)),
        fetch(apiUrl('/api/boss/config')).then((r) => (r.ok ? r.json() : null)),
        fetch(apiUrl('/api/liepin/config')).then((r) => (r.ok ? r.json() : null)),
        fetch(apiUrl('/api/boss/stats')).then((r) => (r.ok ? r.json() : null)),
        fetch(apiUrl('/api/liepin/stats')).then((r) => (r.ok ? r.json() : null)),
        fetch(apiUrl('/api/51job/stats')).then((r) => (r.ok ? r.json() : null)),
        fetch(apiUrl('/api/zhilian/stats')).then((r) => (r.ok ? r.json() : null)),
        fetch(apiUrl('/api/boss/list?page=1&size=6')).then((r) => (r.ok ? r.json() : null)),
        fetch(apiUrl('/api/liepin/list?page=1&size=4')).then((r) => (r.ok ? r.json() : null)),
      ])

      const envData = envRes.status === 'fulfilled' ? envRes.value?.data : null
      const aiData = aiRes.status === 'fulfilled' ? aiRes.value?.data : null
      const bossData = bossCfgRes.status === 'fulfilled' ? bossCfgRes.value : null
      const liepinData = liepinCfgRes.status === 'fulfilled' ? liepinCfgRes.value : null

      const bossCityList: { code: string; name: string }[] = bossData?.options?.city || []
      const rawBossCities = String(bossData?.config?.cityCode || '')
        .replace(/^\[|\]$/g, '')
        .split(',')
        .map((s) => s.replace(/^"|"$/g, '').trim())
        .filter((s) => s && s !== '0' && s !== '不限')
      const resolvedBossCity =
        rawBossCities.length > 0
          ? rawBossCities
              .map((token) => bossCityList.find((c) => c.code === token || c.name === token)?.name || token)
              .join('、')
          : '不限'

      const enableAiRaw = bossData?.config?.enableAi
      const enableAi =
        String(enableAiRaw ?? '').trim().toLowerCase() === 'true' || Number(enableAiRaw) === 1
      const botRaw = String(envData?.BOT_IS_SEND ?? '').trim().toLowerCase()

      setReadiness({
        modelConfigured: Boolean(envData?.API_KEY && envData?.BASE_URL),
        modelName: envData?.MODEL || '',
        botEnabled: botRaw === '1' || botRaw === 'true',
        enableAi,
        filterDeadHr: Number(bossData?.config?.filterDeadHr) === 1,
        resumeUploaded: Boolean(bossData?.resumeImage?.exists),
        sendImgResume: Boolean(bossData?.resumeImage?.exists && Number(bossData?.config?.sendImgResume) === 1),
        blacklistCount: Array.isArray(bossData?.blacklist) ? bossData.blacklist.length : 0,
        introduce: aiData?.introduce || '',
        prompt: aiData?.prompt || '',
        bossKeywords: parseKeywords(bossData?.config?.keywords),
        bossCity: resolvedBossCity,
        liepinKeywords: parseKeywords(liepinData?.config?.keywords),
        liepinCity: (() => {
          const items = parseKeywords(liepinData?.config?.city).filter((s) => s !== '0' && s !== '不限' && s !== '全国')
          return items.length > 0 ? items.join('、') : '不限'
        })(),
      })

      const nextStats: Partial<Record<PlatformId, ChannelKpi>> = {}
      if (bossStatsRes.status === 'fulfilled' && bossStatsRes.value?.kpi) nextStats.boss = bossStatsRes.value.kpi
      if (liepinStatsRes.status === 'fulfilled' && liepinStatsRes.value?.kpi) nextStats.liepin = liepinStatsRes.value.kpi
      if (job51StatsRes.status === 'fulfilled' && job51StatsRes.value?.kpi) nextStats['51job'] = job51StatsRes.value.kpi
      if (zhilianStatsRes.status === 'fulfilled' && zhilianStatsRes.value?.kpi) nextStats.zhilian = zhilianStatsRes.value.kpi
      setChannelStats(nextStats)

      const mergedJobs: RecentJob[] = []
      const bossItems = bossListRes.status === 'fulfilled' ? bossListRes.value?.items || [] : []
      for (const item of bossItems) {
        mergedJobs.push({
          id: `boss-${item.id}`,
          platform: 'boss',
          companyName: item.companyName || '未知公司',
          jobName: item.jobName || '未知岗位',
          salary: item.salary || '面议',
          location: item.location || '',
          deliveryStatus: item.deliveryStatus || '未投递',
          jobUrl: item.jobUrl,
          matchedDirection: item.matchedDirection || '',
          matchScore: typeof item.matchScore === 'number' ? item.matchScore : null,
        })
      }
      if (mergedJobs.length < 6) {
        const liepinItems = liepinListRes.status === 'fulfilled' ? liepinListRes.value?.items || [] : []
        for (const item of liepinItems) {
          if (mergedJobs.length >= 6) break
          mergedJobs.push({
            id: `liepin-${item.jobId}`,
            platform: 'liepin',
            companyName: item.compName || '未知公司',
            jobName: item.jobTitle || '未知岗位',
            salary: item.jobSalaryText || '面议',
            location: item.jobArea || '',
            deliveryStatus: item.delivered === 1 ? '已投递' : '未投递',
            jobUrl: item.jobLink,
          })
        }
      }
      setRecentJobs(mergedJobs)
    } finally {
      if (showSpinner) setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboardData(false)
  }, [loadDashboardData])

  const anyRunning =
    platforms.boss.running || platforms.liepin.running || platforms['51job'].running || platforms.zhilian.running

  useEffect(() => {
    if (!anyRunning) return
    const timer = window.setInterval(() => void loadDashboardData(false), 8000)
    return () => window.clearInterval(timer)
  }, [anyRunning, loadDashboardData])

  const aggregated = useMemo(() => {
    const entries = Object.values(channelStats).filter(Boolean) as ChannelKpi[]
    const total = entries.reduce((acc, cur) => acc + (cur.total || 0), 0)
    const delivered = entries.reduce((acc, cur) => acc + (cur.delivered || 0), 0)
    const filtered = entries.reduce((acc, cur) => acc + (cur.filtered || 0), 0)
    const salaries = entries.map((e) => e.avgMonthlyK).filter((v): v is number => typeof v === 'number' && v > 0)
    const avgMonthlyK = salaries.length ? salaries.reduce((a, b) => a + b, 0) / salaries.length : null
    const deliveryRate = total > 0 ? Math.round((delivered / total) * 100) : 0
    const savedMinutes = Math.round((delivered * 60 + filtered * 25) / 60)
    return { total, delivered, filtered, avgMonthlyK, deliveryRate, savedMinutes }
  }, [channelStats])

  const handleToggleAiInline = async (checked: boolean) => {
    setTogglingAi(true)
    const prev = readiness.enableAi
    setReadiness((s) => ({ ...s, enableAi: checked }))
    try {
      const res = await fetch(apiUrl('/api/boss/config'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enableAi: checked ? 1 : 0 }),
      })
      if (!res.ok) throw new Error('failed')
      toast({
        type: 'success',
        title: checked ? '已启用 AI 定制招呼语' : '已关闭 AI 定制招呼语',
        description: checked ? 'BOSS 直聘将按 JD 实时生成专属开场白' : '将使用默认打招呼文本',
      })
    } catch {
      setReadiness((s) => ({ ...s, enableAi: prev }))
      toast({ type: 'error', title: '切换失败', description: '请检查本地后端连接' })
    } finally {
      setTogglingAi(false)
    }
  }

  const handleRunInlineAi = async () => {
    setGenerating(true)
    const started = performance.now()
    const chosen = INLINE_PERSONAS.find((p) => p.id === personaId) || INLINE_PERSONAS[0]
    try {
      const res = await fetch(apiUrl('/api/ai/route-preview'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobName: 'AI / Python 研发岗',
          keyword: 'AI',
          jd: sandboxJd.trim() || SAMPLE_JD,
          angle: chosen.label,
        }),
      })
      const data = await res.json().catch(() => ({}))
      const ms = Math.round(performance.now() - started)
      if (res.ok && data.success && data.data) {
        const d = data.data
        setAiPreview({
          ok: true,
          text: String(d.greeting || ''),
          ms,
          shouldDeliver: Boolean(d.shouldDeliver),
          score: typeof d.score === 'number' ? d.score : undefined,
          matchedDirection: d.matchedDirection ? String(d.matchedDirection) : '',
          resumeName: d.resumeName ? String(d.resumeName) : '',
          angle: d.angle ? String(d.angle) : chosen.label,
          reason: d.reason ? String(d.reason) : '',
        })
      } else {
        setAiPreview({ ok: false, text: data.message || '请先在「环境」页配置模型 API Key 并启动后端。', ms })
      }
    } catch {
      setAiPreview({
        ok: false,
        text: `无法连接到 ${API_BASE}/api/ai/route-preview，请先启动本地后端服务。`,
        ms: Math.round(performance.now() - started),
      })
    } finally {
      setGenerating(false)
    }
  }

  const channelMeta = useMemo(
    () => [
      {
        id: 'boss' as PlatformId,
        name: 'BOSS 直聘',
        tag: 'AI 核心引擎',
        tagline: '大模型实时读 JD 定制开场白，自动附带图片简历并拦截沉睡 HR。',
        href: '/boss',
        icon: BriefcaseBusiness,
        city: readiness.bossCity || '不限',
        keywords: readiness.bossKeywords,
        command: 'POST /api/boss/start  ·  SSE /api/boss/stream',
      },
      {
        id: 'liepin' as PlatformId,
        name: '猎聘',
        tag: '高吞吐直达',
        tagline: '默认打招呼不设每日上限，广覆盖精准触达猎头与企业直招。',
        href: '/liepin',
        icon: Crosshair,
        city: readiness.liepinCity || '不限',
        keywords: readiness.liepinKeywords,
        command: 'POST /api/liepin/start  ·  GET /api/liepin/stats',
      },
      {
        id: '51job' as PlatformId,
        name: '前程无忧',
        tag: '兼容渠道',
        tagline: '支持多薪资区间筛选与实时 SSE 投递事件推流。',
        href: '/51job',
        icon: Building2,
        city: '配置地区',
        keywords: [] as string[],
        command: 'POST /api/51job/start  ·  SSE /api/51job/stream',
      },
      {
        id: 'zhilian' as PlatformId,
        name: '智联招聘',
        tag: '兼容渠道',
        tagline: '微信扫码持久 Cookie 登录，指定默认简历一键投递。',
        href: '/zhilian',
        icon: Compass,
        city: '配置城市',
        keywords: [] as string[],
        command: 'POST /api/zhilian/start  ·  GET /api/zhilian/stats',
      },
    ],
    [readiness]
  )

  const activeChannelDef = channelMeta.find((c) => c.id === selectedChannel) || channelMeta[0]
  const activeChannelRuntime = platforms[activeChannelDef.id]
  const activeChannelKpi = channelStats[activeChannelDef.id]

  const channelCarouselItems = useMemo(
    () =>
      channelMeta.map((ch) => {
        const Icon = ch.icon
        const rt = platforms[ch.id]
        const kpi = channelStats[ch.id]
        const isSelected = selectedChannel === ch.id
        return {
          id: ch.id,
          content: (
            <div onClick={() => setSelectedChannel(ch.id)} className="h-full cursor-pointer">
              <SpotlightPanel
                className={cn(
                  'h-full p-6 transition-colors',
                  isSelected && 'border-white/25 bg-white/[0.04]'
                )}
              >
                <div className="relative z-10 flex h-full flex-col justify-between gap-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-[#d6d9dc]">
                        <Icon className="h-3.5 w-3.5 text-[#a1a4a5]" />
                        {ch.tag}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-[#878d8f]">
                        <span
                          className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            rt.running
                              ? 'live-dot bg-emerald-400 text-emerald-400'
                              : rt.loggedIn
                                ? 'bg-emerald-400'
                                : 'bg-white/25'
                          )}
                        />
                        {rt.running ? '投递中' : rt.loggedIn ? '已登录' : '待扫码'}
                      </span>
                    </div>

                    <h3 className="mt-5 text-xl font-medium tracking-tight text-white">{ch.name}</h3>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#a1a4a5]">{ch.tagline}</p>
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.08] pt-4">
                    <div>
                      <span className="text-[11px] text-[#6e7679]">已投递 / 扫描</span>
                      <p className="font-mono-data mt-0.5 text-sm font-medium text-white">
                        <span className="text-emerald-400">{(kpi?.delivered || 0).toLocaleString()}</span>
                        <span className="mx-1 text-[#6e7679]">/</span>
                        <span>{(kpi?.total || 0).toLocaleString()}</span>
                      </p>
                    </div>
                    <span className="text-xs text-[#a1a4a5]">{isSelected ? '当前聚焦' : '点击查看'}</span>
                  </div>
                </div>
              </SpotlightPanel>
            </div>
          ),
        }
      }),
    [channelMeta, platforms, channelStats, selectedChannel]
  )

  const featureMatrix = [
    {
      icon: Sparkles,
      title: '大模型个性化破冰',
      status: readiness.enableAi ? '已开启' : '未开启',
      active: readiness.enableAi,
      desc: '自动解析目标岗位 JD 与你的核心经历，实时撰写高契合度开场白，拒绝千篇一律模板话术。',
      href: '/ai-config',
    },
    {
      icon: UserX,
      title: '不活跃 HR 自动拦截',
      status: readiness.filterDeadHr ? '已开启' : '未开启',
      active: readiness.filterDeadHr,
      desc: '跳过数月未登录的沉睡招聘账号，把每日宝贵沟通配额全部留给当下在线的活人 HR。',
      href: '/boss',
    },
    {
      icon: ImageIcon,
      title: '打招呼后直发图片简历',
      status: readiness.sendImgResume ? '已就绪' : readiness.resumeUploaded ? '待开启' : '未上传',
      active: readiness.sendImgResume,
      desc: '首条开场白送达后无需等待对方索要，直接附带高清图片简历，显著缩短初筛回复周期。',
      href: '/boss',
    },
    {
      icon: ShieldBan,
      title: '动态黑名单自动防重投',
      status: `${readiness.blacklistCount} 条规则`,
      active: readiness.blacklistCount > 0,
      desc: '支持公司、岗位、猎头头衔三维度拦截；投递结束后自动收录回复“不合适”的公司。',
      href: '/boss',
    },
    {
      icon: Cookie,
      title: '持久化本地 Cookie 登录态',
      status: platforms.boss.loggedIn || platforms.liepin.loggedIn ? '会话有效' : '待扫码',
      active: platforms.boss.loggedIn || platforms.liepin.loggedIn,
      desc: '凭证仅保存于本机 SQLite，无需每次重启反复扫码，打开控制台即可随时一键开投。',
      href: '/boss',
    },
    {
      icon: Bell,
      title: '企业微信实时投递播报',
      status: readiness.botEnabled ? '推送中' : '未开启',
      active: readiness.botEnabled,
      desc: '后台自动投递期间通过企业微信群机器人实时推送摘要，离开电脑也能掌握每笔进展。',
      href: '/env-config',
    },
  ]

  return (
    <div className="pb-0">
      {/* ===================================================================
          SECTION 1: TRUE 100svh RESEND × REA ASYMMETRIC 12-COL HERO + 3D RUBIK'S CUBE
      =================================================================== */}
      <section className="rea-container relative flex min-h-[calc(100svh-58px)] items-center py-8 sm:py-10">
        {/* Dual Diagonal Backdrop Layers (Resend Floor Crease + Top-Right Light Beam) */}
        <div
          aria-hidden="true"
          className="resend-hero-floor pointer-events-none fixed inset-x-0 top-0 z-0 h-[100svh]"
        />
        <div
          aria-hidden="true"
          className="resend-hero-beam pointer-events-none fixed inset-x-0 -top-16 z-0 h-[100svh]"
        />

        <div className="rea-grid relative z-10 w-full items-center">
          {/* Left: Asymmetric 5-Col Editorial Composition */}
          <div className="col-span-6 lg:col-span-5">
            <p className="rea-eyebrow mb-4">01 / AUTOPILOT CORE</p>

            <h1 className="font-editorial hero-headline text-[clamp(2.5rem,5.2vw,5.1rem)]">
              <span className="block whitespace-nowrap">一键投递</span>
              <span className="block whitespace-nowrap">为效率而生</span>
            </h1>

            <p className="mt-6 max-w-[440px] text-[15px] leading-[1.8] text-[#a1a4a5] sm:text-[16px]">
              自动检索高匹配岗位，拦截沉睡 HR 与黑名单。
              <br />
              由大模型实时结合 JD 撰写专属开场白并附带简历发出。
            </p>

            {/* REA Kinetic Pill Primary CTA + Clean Ghost Secondary */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {platforms.boss.running ? (
                <Button
                  type="button"
                  size="lg"
                  variant="destructive"
                  onMouseEnter={() => setLaunchHovered(true)}
                  onMouseLeave={() => setLaunchHovered(false)}
                  onClick={() => void stopPlatform('boss')}
                >
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  停止自动投递
                </Button>
              ) : platforms.boss.loggedIn && backendStatus === 'online' ? (
                <Button
                  type="button"
                  size="lg"
                  onMouseEnter={() => setLaunchHovered(true)}
                  onMouseLeave={() => setLaunchHovered(false)}
                  onClick={() => void startPlatform('boss')}
                >
                  开始自动投递
                </Button>
              ) : (
                <Button
                  asChild
                  size="lg"
                  onMouseEnter={() => setLaunchHovered(true)}
                  onMouseLeave={() => setLaunchHovered(false)}
                >
                  <Link href="/boss" className="inline-flex items-center gap-2.5">
                    <span aria-hidden="true" className="rea-pill-dot shrink-0" />
                    <span className="rea-pill-label">立即开始投递</span>
                    <ArrowRight aria-hidden="true" className="rea-pill-arrow h-3.5 w-3.5 shrink-0" />
                  </Link>
                </Button>
              )}

              <Button asChild size="lg" variant="ghost">
                <Link href="/ai-config">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  调优 AI 策略
                </Link>
              </Button>
            </div>

            {/* Ultra-restrained monochrome status line (>= 44px touch targets) */}
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#8c9296]">
              <span className="inline-flex min-h-[44px] items-center gap-2">
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    anyRunning
                      ? 'live-dot bg-emerald-400 text-emerald-400'
                      : backendStatus === 'online'
                        ? 'bg-emerald-400'
                        : 'bg-white/30'
                  )}
                />
                {anyRunning ? '自动投递运行中' : backendStatus === 'online' ? '本地引擎在线' : '等待本地服务'}
              </span>
              <Link
                href="/env-config"
                className="inline-flex min-h-[44px] items-center gap-1.5 transition-colors [@media(hover:hover)]:hover:text-white"
              >
                <span>模型</span>
                <span className="font-mono-data text-[#d6d9dc]">
                  {readiness.modelConfigured ? readiness.modelName || '已就绪' : '待配置'}
                </span>
              </Link>
              <span className="inline-flex min-h-[44px] items-center gap-1.5">
                <span>AI 招呼</span>
                <Switch
                  checked={readiness.enableAi}
                  disabled={togglingAi || backendStatus !== 'online'}
                  onCheckedChange={handleToggleAiInline}
                  ariaLabel="切换 AI 定制招呼语"
                />
              </span>
            </div>
          </div>

          {/* Right: Asymmetric 7-Col Hard-Framed aspect-[11/9] 3D Obsidian Rubik's Cube */}
          <div className="col-span-6 flex items-center justify-center lg:col-span-7 lg:justify-end">
            <div className="w-full max-w-[330px] sm:max-w-[520px] lg:max-w-[660px]">
              <EngineCore3D
                running={anyRunning}
                boost={launchHovered}
                eventCount={events.length}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================
          SECTION 2: CURVED TOP-ARC REAL-TIME TELEMETRY BAND (ASYMMETRIC 12-COL)
      =================================================================== */}
      <section className="rea-container mt-16 sm:mt-24">
        <div className="resend-arc-section pt-14 sm:pt-20">
          <div className="rea-grid items-end">
            <div className="col-span-6 lg:col-span-7">
              <p className="rea-eyebrow">02 / REAL-TIME TELEMETRY</p>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#a1a4a5] sm:text-[15px]">
                所有数据实时同步自本机 SQLite 投递记录，透明追踪每一次岗位扫描、无效拦截与 AI 沟通转化。
              </p>
            </div>
            <div className="col-span-6 lg:col-start-10 lg:col-span-3 lg:text-right">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={refreshing}
                onClick={() => {
                  void refreshStatuses()
                  void loadDashboardData(true)
                }}
              >
                <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} aria-hidden="true" />
                刷新实时统计
              </Button>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-2 divide-y divide-white/[0.08] rounded-3xl border border-white/[0.09] bg-black sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <article className="px-6 py-6 text-left">
              <p className="rea-eyebrow">DELIVERED</p>
              <p className="mt-1 text-xs text-[#a1a4a5]">已自动投递</p>
              <p className="font-mono-data mt-3 text-3xl font-medium text-emerald-400 sm:text-4xl">
                {aggregated.delivered.toLocaleString()}
              </p>
              <p className="font-mono-data mt-1 text-[11px] text-[#8c9296]">{aggregated.deliveryRate}% 转化率</p>
            </article>
            <article className="px-6 py-6 text-left">
              <p className="rea-eyebrow">SCANNED</p>
              <p className="mt-1 text-xs text-[#a1a4a5]">累计扫描岗位</p>
              <p className="font-mono-data mt-3 text-3xl font-medium text-white sm:text-4xl">
                {aggregated.total.toLocaleString()}
              </p>
              <p className="mt-1 text-[11px] text-[#8c9296]">覆盖 4 大招聘平台</p>
            </article>
            <article className="px-6 py-6 text-left">
              <p className="rea-eyebrow">FILTERED</p>
              <p className="mt-1 text-xs text-[#a1a4a5]">已自动过滤无效岗位</p>
              <p className="font-mono-data mt-3 text-3xl font-medium text-white sm:text-4xl">
                {aggregated.filtered.toLocaleString()}
              </p>
              <p className="font-mono-data mt-1 text-[11px] text-[#a1a4a5]">累计省时 {aggregated.savedMinutes} 分钟</p>
            </article>
            <article className="px-6 py-6 text-left">
              <p className="rea-eyebrow">AVG SALARY</p>
              <p className="mt-1 text-xs text-[#a1a4a5]">样本平均月薪</p>
              <p className="font-mono-data mt-3 text-3xl font-medium text-white sm:text-4xl">
                {aggregated.avgMonthlyK != null ? `${aggregated.avgMonthlyK.toFixed(1)}K` : '—'}
              </p>
              <p className="mt-1 text-[11px] text-[#8c9296]">SQLite 实时聚合</p>
            </article>
          </div>
        </div>
      </section>

      {/* ===================================================================
          SECTION 3: MULTI-CHANNEL CAROUSEL + TERMINAL DECK (ASYMMETRIC 12-COL)
      =================================================================== */}
      <section className="rea-container mt-24 space-y-8 sm:mt-28">
        <div className="rea-grid items-end">
          <div className="col-span-6 lg:col-span-6">
            <p className="rea-eyebrow">03 / CHANNEL MATRIX</p>
            <h2 className="font-editorial hero-headline mt-3 text-[clamp(2rem,3.6vw,3.3rem)]">
              多渠道并行投递
            </h2>
          </div>
          <p className="col-span-6 text-sm leading-relaxed text-[#a1a4a5] lg:col-start-9 lg:col-span-4 sm:text-[15px]">
            横向滑动切换招聘渠道卡片，直接在下方统一终端面板检视当前配置并一键启停。
          </p>
        </div>

        <AppleCardCarousel items={channelCarouselItems} />

        {/* Focused Channel Resend Terminal Deck */}
        <SpotlightPanel className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-6 py-3.5">
            <div className="flex items-center gap-2.5">
              <Terminal className="h-3.5 w-3.5 text-[#8c9296]" aria-hidden="true" />
              <span className="text-sm font-medium text-white">{activeChannelDef.name}</span>
              <span className="font-mono-data hidden text-xs text-[#8c9296] sm:inline">
                {activeChannelDef.command}
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 font-mono-data text-xs text-[#a1a4a5]">
              <span
                aria-hidden="true"
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  activeChannelRuntime.running
                    ? 'live-dot bg-emerald-400 text-emerald-400'
                    : activeChannelRuntime.loggedIn
                      ? 'bg-emerald-400'
                      : 'bg-white/25'
                )}
              />
              {activeChannelRuntime.running ? 'RUNNING' : activeChannelRuntime.loggedIn ? 'LOGGED IN' : 'WAIT QR LOGIN'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#a1a4a5]">
                <span>
                  目标城市：<strong className="font-medium text-white">{activeChannelDef.city}</strong>
                </span>
                <span>
                  累计投递：<strong className="font-mono-data text-emerald-400">{(activeChannelKpi?.delivered || 0).toLocaleString()}</strong>
                </span>
                <span>
                  累计扫描：<strong className="font-mono-data text-white">{(activeChannelKpi?.total || 0).toLocaleString()}</strong>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {activeChannelDef.keywords.length > 0 ? (
                  activeChannelDef.keywords.slice(0, 8).map((kw) => (
                    <span
                      key={kw}
                      className="rounded-full border border-white/[0.12] bg-white/[0.03] px-3 py-1 text-xs text-[#d6d9dc]"
                    >
                      {kw}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[#8c9296]">
                    {activeChannelDef.tagline}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 lg:col-span-5 lg:justify-end">
              {activeChannelRuntime.running ? (
                <Button type="button" size="default" variant="destructive" onClick={() => void stopPlatform(activeChannelDef.id)}>
                  <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" /> 停止投递
                </Button>
              ) : activeChannelRuntime.loggedIn && backendStatus === 'online' ? (
                <Button
                  type="button"
                  size="default"
                  onClick={() => void startPlatform(activeChannelDef.id)}
                >
                  启动 {activeChannelDef.name}
                </Button>
              ) : (
                <Button asChild size="default">
                  <Link href={activeChannelDef.href} className="inline-flex items-center gap-2.5">
                    <span aria-hidden="true" className="rea-pill-dot shrink-0" />
                    <span className="rea-pill-label">配置 {activeChannelDef.name}</span>
                    <ArrowRight aria-hidden="true" className="rea-pill-arrow h-3.5 w-3.5 shrink-0" />
                  </Link>
                </Button>
              )}
              <Button asChild size="default" variant="outline">
                <Link href={activeChannelDef.href}>
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" /> 精细参数
                </Link>
              </Button>
            </div>
          </div>
        </SpotlightPanel>
      </section>

      {/* ===================================================================
          SECTION 4: LIVE EXECUTION STREAM BENTO (ASYMMETRIC 12-COL)
      =================================================================== */}
      <section className="rea-container mt-24 space-y-8 sm:mt-28">
        <div className="rea-grid items-end">
          <div className="col-span-6 lg:col-span-6">
            <p className="rea-eyebrow">04 / LIVE EXECUTION STREAM</p>
            <h2 className="font-editorial hero-headline mt-3 text-[clamp(2rem,3.6vw,3.3rem)]">
              全透明自动化执行
            </h2>
          </div>
          <p className="col-span-6 text-sm leading-relaxed text-[#a1a4a5] lg:col-start-9 lg:col-span-4 sm:text-[15px]">
            拒绝黑盒运行。每一次岗位扫描、沉睡 HR 拦截与 AI 打招呼发送都实时可见、可回溯。
          </p>
        </div>

        <div className="rea-grid">
          <div className="col-span-6 lg:col-span-7">
            <LiveEventFeed
              events={events}
              sseConnected={sseConnected}
              onClear={clearEvents}
              maxHeightClass="max-h-[430px]"
            />
          </div>

          <div className="col-span-6 lg:col-span-5">
            <SpotlightPanel className="flex h-full flex-col overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-2.5">
                <span className="text-sm font-medium text-white">最近岗位流水</span>
                <Link
                  href="/analytics"
                  className="inline-flex min-h-[44px] items-center gap-1 text-xs text-[#a1a4a5] transition-colors [@media(hover:hover)]:hover:text-white"
                >
                  全部明细 <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
              {recentJobs.length === 0 ? (
                <div className="flex flex-1 items-center justify-center px-6 py-16 text-center text-xs text-[#8c9296]">
                  暂无历史岗位记录。完成扫码登录并运行一次投递后，动态流水将沉淀至此。
                </div>
              ) : (
                <ul className="divide-y divide-white/[0.06]">
                  {recentJobs.map((job) => (
                    <li
                      key={job.id}
                      className="flex items-center justify-between gap-3 px-6 py-3.5 transition-colors [@media(hover:hover)]:hover:bg-white/[0.025]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[13px] font-medium text-white">{job.jobName}</span>
                          {job.jobUrl && (
                            <a
                              href={job.jobUrl}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`查看 ${job.jobName} 原始岗位`}
                              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center text-[#8c9296] [@media(hover:hover)]:hover:text-white"
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-[11.5px] text-[#8c9296]">
                          {job.companyName}
                          {job.location ? ` · ${job.location}` : ''} ·{' '}
                          <span className="font-mono-data text-[#d6d9dc]">{job.salary}</span>
                          {job.matchedDirection ? ` · ${job.matchedDirection}` : ''}
                          {typeof job.matchScore === 'number' ? ` (${job.matchScore}分)` : ''}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium',
                          job.deliveryStatus.includes('已投递')
                            ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-400'
                            : 'border-white/[0.1] bg-white/[0.03] text-[#a1a4a5]'
                        )}
                      >
                        {job.deliveryStatus}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </SpotlightPanel>
          </div>
        </div>
      </section>

      {/* ===================================================================
          SECTION 5: AI GREETING SPLIT INTERACTIVE STUDIO (ASYMMETRIC 12-COL)
      =================================================================== */}
      <section className="rea-container mt-24 space-y-8 sm:mt-28">
        <div className="rea-grid items-end">
          <div className="col-span-6 lg:col-span-6">
            <p className="rea-eyebrow">05 / AI GREETING STUDIO</p>
            <h2 className="font-editorial hero-headline mt-3 text-[clamp(2rem,3.6vw,3.3rem)]">
              AI 定制每一句开场白
            </h2>
          </div>
          <p className="col-span-6 text-sm leading-relaxed text-[#a1a4a5] lg:col-start-9 lg:col-span-4 sm:text-[15px]">
            贴入任意目标岗位 JD，现场调用真实大模型接口预览发送给 HR 的个性化开场白。
          </p>
        </div>

        <SpotlightPanel className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-6 py-3">
            <AppleSegmentedControl<string>
              layoutId="home-ai-persona"
              value={personaId}
              onChange={setPersonaId}
              options={INLINE_PERSONAS.map((p) => ({ value: p.id, label: p.label }))}
            />
            <Link
              href="/ai-config"
              className="inline-flex min-h-[44px] items-center gap-1 text-xs text-[#a1a4a5] transition-colors [@media(hover:hover)]:hover:text-white"
            >
              完整 AI 大脑与简历画像 <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 divide-y divide-white/[0.08] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            <div className="p-6">
              <div className="mb-1 flex items-center justify-between text-xs text-[#8c9296]">
                <label htmlFor="home-sandbox-jd">目标岗位 JD 输入</label>
                <button
                  type="button"
                  onClick={() => setSandboxJd(SAMPLE_JD)}
                  className="inline-flex min-h-[44px] items-center px-2 text-[#a1a4a5] transition-colors [@media(hover:hover)]:hover:text-white"
                >
                  重置示例
                </button>
              </div>
              <Textarea
                id="home-sandbox-jd"
                rows={6}
                value={sandboxJd}
                onChange={(e) => setSandboxJd(e.target.value)}
                className="border-white/[0.08] bg-black/70 text-xs leading-6 text-[#e5e7eb]"
              />
              <div className="mt-4 flex items-center justify-between gap-3">
                <span className="font-mono-data text-[11px] text-[#8c9296]">POST /api/ai/route-preview</span>
                <Button
                  type="button"
                  size="sm"
                  disabled={generating || backendStatus !== 'online'}
                  onClick={() => void handleRunInlineAi()}
                >
                  {generating ? '生成中…' : '立即试跑生成'}
                </Button>
              </div>
            </div>

            <div className="flex flex-col justify-between p-6">
              <div className="mb-2 flex min-h-[44px] items-center justify-between text-xs text-[#8c9296]">
                <span>预计发送给 HR 的开场白</span>
                {aiPreview && (
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-data inline-flex items-center gap-1 text-[#a1a4a5]">
                      <Clock3 className="h-3 w-3" aria-hidden="true" /> {aiPreview.ms}ms
                    </span>
                    {aiPreview.ok && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(aiPreview.text)
                          setCopied(true)
                          window.setTimeout(() => setCopied(false), 1600)
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1 px-2 text-[#d6d9dc] [@media(hover:hover)]:hover:text-white"
                      >
                        {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                        复制
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-5">
                {aiPreview ? (
                  <>
                    {aiPreview.ok && typeof aiPreview.score === 'number' && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          className={cn(
                            'rounded-full border px-2.5 py-0.5 font-medium',
                            aiPreview.shouldDeliver
                              ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-400'
                              : 'border-rose-500/35 bg-rose-500/12 text-rose-300'
                          )}
                        >
                          {aiPreview.shouldDeliver ? '建议投递' : 'AI 跳过'} · {aiPreview.score}分
                        </span>
                        {aiPreview.matchedDirection && (
                          <span className="rounded-full border border-white/[0.12] px-2.5 py-0.5 text-[#d6d9dc]">
                            {aiPreview.matchedDirection}
                          </span>
                        )}
                        {aiPreview.resumeName && (
                          <span className="text-[#a1a4a5]">选用：《{aiPreview.resumeName}》</span>
                        )}
                      </div>
                    )}
                    {aiPreview.text ? (
                      <p className={cn('whitespace-pre-wrap text-sm leading-7', aiPreview.ok ? 'text-[#f0f0f0]' : 'text-rose-300')}>
                        {aiPreview.text}
                      </p>
                    ) : (
                      <p className="text-xs text-rose-300">
                        {aiPreview.reason || '该岗位与当前求职方向不匹配，已自动拦截跳过。'}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="w-full text-center text-xs leading-relaxed text-[#8c9296]">
                    点击左侧「立即试跑生成」，实时检验多方向简历自动选投路由与随机应变开场白。
                  </p>
                )}
              </div>
            </div>
          </div>
        </SpotlightPanel>
      </section>

      {/* ===================================================================
          SECTION 6: COHESIVE TONAL OBSIDIAN ARCHITECTURAL BAND (ASYMMETRIC 12-COL)
          Refined surface-elevation shift (#000000 -> #0a0b0e) keeping Resend obsidian unity
      =================================================================== */}
      <section className="rea-obsidian-band mt-24 py-20 sm:mt-28 sm:py-24">
        <div className="rea-container">
          <div className="rea-grid items-end">
            <div className="col-span-6 lg:col-span-7">
              <p className="rea-eyebrow">06 / SYSTEM ARCHITECTURE</p>
              <h2 className="font-editorial mt-3 text-[clamp(2rem,3.8vw,3.4rem)]">
                <span className="block text-white">精准触达活人 HR，</span>
                <span className="block text-[#6e7679]">拒绝无效内耗。</span>
              </h2>
            </div>
            <div className="col-span-6 lg:col-start-9 lg:col-span-4">
              <p className="text-sm leading-relaxed text-[#a1a4a5] sm:text-[15px]">
                六大底层自动化能力全部运行于本机 SQLite 与 Playwright 隔离进程，数据零上传、规则全透明。
              </p>
            </div>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-px overflow-hidden rounded-3xl border border-white/[0.09] bg-white/[0.08] sm:grid-cols-2 lg:grid-cols-3">
            {featureMatrix.map((feat, idx) => {
              const Icon = feat.icon
              return (
                <article
                  key={feat.title}
                  className="group bg-[#060709] p-7 transition-colors duration-200 [@media(hover:hover)]:hover:bg-[#0d0f14]"
                >
                  <Link href={feat.href} className="flex h-full flex-col justify-between gap-6">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.03] text-[#e4e6ef] transition-colors [@media(hover:hover)]:group-hover:border-white/25 [@media(hover:hover)]:group-hover:text-white">
                          <Icon className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                        </span>
                        <span
                          className={cn(
                            'font-mono-data rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                            feat.active
                              ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-400'
                              : 'border-white/[0.1] bg-white/[0.03] text-[#8c9296]'
                          )}
                        >
                          0{idx + 1} · {feat.status}
                        </span>
                      </div>
                      <h3 className="mt-5 text-[16px] font-medium text-white">
                        {feat.title}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#8c9296]">{feat.desc}</p>
                    </div>
                    <span className="inline-flex min-h-[44px] items-center gap-1.5 font-mono-data text-[11px] uppercase tracking-wider text-[#a1a4a5] transition-colors [@media(hover:hover)]:group-hover:text-white">
                      配置此能力 <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      {/* ===================================================================
          SECTION 7: PURE #000 FINALE CTA + OVERSIZED CLIPPED WATERMARK FOOTER
      =================================================================== */}
      <section className="rea-container bg-black pt-24 text-center sm:pt-28">
        <p className="rea-eyebrow">07 / LAUNCH SEQUENCE</p>
        <h2 className="font-editorial hero-headline mt-4 text-[clamp(2.25rem,4.5vw,4rem)]">
          求职自动化，此刻开启。
        </h2>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {platforms.boss.loggedIn && backendStatus === 'online' ? (
            <Button type="button" size="lg" onClick={() => void startPlatform('boss')}>
              立即启动自动投递
            </Button>
          ) : (
            <Button asChild size="lg">
              <Link href="/boss" className="inline-flex items-center gap-2.5">
                <span aria-hidden="true" className="rea-pill-dot shrink-0" />
                <span className="rea-pill-label">扫码登录后启动</span>
                <ArrowRight aria-hidden="true" className="rea-pill-arrow h-3.5 w-3.5 shrink-0" />
              </Link>
            </Button>
          )}
          <Button asChild size="lg" variant="ghost">
            <Link href="/analytics">查看投递分析 →</Link>
          </Button>
        </div>

        {/* Resend-Style Clipped Giant Watermark Footer */}
        <footer className="relative mt-20 overflow-hidden border-t border-white/[0.1] pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-10 text-left">
          <div
            aria-hidden="true"
            className="pointer-events-none select-none text-center font-editorial text-[clamp(4.5rem,13vw,11rem)] leading-[0.88] text-white/[0.045]"
          >
            一键投递
          </div>

          <div className="mt-8 flex flex-col items-start justify-between gap-4 border-t border-white/[0.07] pt-6 text-xs text-[#8c9296] sm:flex-row sm:items-center">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className={cn(
                  'h-2 w-2 rounded-full',
                  backendStatus === 'online' ? 'bg-emerald-400' : 'bg-white/25'
                )}
              />
              <span>
                {backendStatus === 'online' ? '所有本地自动化模块运行正常' : '等待本地服务启动'} ·{' '}
                <code className="font-mono-data text-[#a1a4a5]">{API_BASE.replace(/^https?:\/\//, '')}</code>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#a1a4a5]">
              {(['boss', 'liepin', '51job', 'zhilian'] as PlatformId[]).map((id) => (
                <Link
                  key={id}
                  href={PLATFORM_META[id].href}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 transition-colors [@media(hover:hover)]:hover:text-white"
                >
                  {PLATFORM_META[id].name}
                </Link>
              ))}
              <Link
                href="/ai-config"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 transition-colors [@media(hover:hover)]:hover:text-white"
              >
                AI 大脑
              </Link>
              <Link
                href="/env-config"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2 transition-colors [@media(hover:hover)]:hover:text-white"
              >
                环境
              </Link>
            </div>
          </div>
        </footer>
      </section>
    </div>
  )
}
