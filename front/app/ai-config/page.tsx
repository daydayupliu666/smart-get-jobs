'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Save,
  Sparkles,
  Play,
  Copy,
  Check,
  KeyRound,
  AlertCircle,
  Clock3,
  ArrowUpRight,
  Wand2,
  Send,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { SettingRow, SpotlightPanel } from '@/components/ui/apple-primitives'
import { AppleCardCarousel } from '@/components/ui/apple-carousel'
import MultiResumeVault from '@/app/components/MultiResumeVault'
import { useWorkspace } from '@/components/WorkspaceProvider'
import { apiUrl } from '@/lib/api'
import { cn } from '@/lib/utils'

const SAMPLE_JD = `岗位：AI Agent 应用开发实习生
职责：负责基于大模型与 LangGraph 构建多智能体自动化工作流，完成 RAG 检索增强、Tool-Use 工具调用及 Prompt 效果评测与稳定性治理。
要求：计算机/人工智能相关专业，熟悉 Python / FastAPI，有 LLM / Agent / Playwright 自动化实战项目经验优先。`

const QUICK_SAMPLE_JDS = [
  {
    label: 'AI Agent 岗',
    jobName: 'AI Agent 开发实习生',
    jd: SAMPLE_JD,
  },
  {
    label: 'Python 后端岗',
    jobName: 'Python 后端开发实习生',
    jd: '岗位：Python 后端开发实习生\n职责：负责核心业务 API 接口设计与性能调优，基于 FastAPI / Django、MySQL、Redis 与异步队列构建高可用后端服务。\n要求：熟悉 Python 异步编程、SQL 索引调优与 Linux 部署，具备良好的工程代码规范。',
  },
  {
    label: '计算机视觉岗',
    jobName: '计算机视觉应用实习生',
    jd: '岗位：计算机视觉算法应用实习生\n职责：负责工业质检与视频流目标检测/分割模型的训练、剪枝加速与工程化部署（PyTorch / OpenCV / ONNX / TensorRT）。\n要求：熟悉 YOLO / 多模态视觉模型及图像处理管线，具备实际数据集清洗与调优经验。',
  },
  {
    label: '无关销售岗',
    jobName: '电话课程销售顾问',
    jd: '岗位：电销顾问\n职责：每日外呼 200 通陌生电话邀约家长试听课程，完成月度签约业绩指标。\n要求：抗压能力强，热爱电话销售，无需技术背景。',
  },
]

const STRATEGY_CARDS = [
  {
    id: 'pragmatic',
    badge: '高回复率推荐',
    title: '精炼务实架构派',
    subtitle: '80-120字直击最契合的2项硬核经验，零客套废话，不卑不亢。',
    aura: 'radial-gradient(85% 65% at 85% 0%, rgba(255,255,255,0.09), transparent 70%)',
    prompt:
      '请根据我的个人经历与目标岗位 JD，用第一人称写一段 80-120 字的 Boss 直聘打招呼语：先点出最匹配的 2 个核心经验或量化成果，语气自然真诚不卑不亢，结尾礼貌表达进一步沟通意愿，不要出现客套废话和 Markdown 格式。',
  },
  {
    id: 'metrics',
    badge: '数据冲击',
    title: '量化成果直击派',
    subtitle: '优先提取性能提升、QPS、营收与落地规模等硬指标，快速抓住技术总监眼球。',
    aura: 'radial-gradient(85% 65% at 85% 0%, rgba(255,255,255,0.08), transparent 70%)',
    prompt:
      '你是顶级求职沟通顾问。请结合候选人背景与岗位要求，提炼最具说服力的量化数据成果与技术栈契合点，输出一段 100 字以内的简短开场白，纯文本输出，禁止项目符号。',
  },
  {
    id: 'painpoint',
    badge: '精准破局',
    title: '业务痛点切入派',
    subtitle: '先共鸣 JD 中的核心业务挑战，再抛出自己过往同类解法，显得极度专业。',
    aura: 'radial-gradient(85% 65% at 85% 0%, rgba(255,255,255,0.075), transparent 70%)',
    prompt:
      '请分析目标岗位 JD 中最核心的 1 个业务或技术痛点，结合我的过往相似项目解法，用第一人称写一段 90-120 字的精炼开场白，展现出“来就能上手解决该问题”的资深感，纯文本输出。',
  },
  {
    id: 'natural',
    badge: '亲和自然',
    title: '自然破冰对话派',
    subtitle: '像同事发消息一样轻松真诚，避免“AI味”与简历复读感，适合创业团队与新锐公司。',
    aura: 'radial-gradient(85% 65% at 85% 0%, rgba(255,255,255,0.06), transparent 70%)',
    prompt:
      '请用自然、真诚、像真人日常聊天的口吻，结合我的背景与该岗位写一段 70-100 字的打招呼消息：不要套话，不要使用“贵司”“深耕”“赋能”等公文词，自然表达匹配点与交流意愿。',
  },
]

export default function AiConfigPage() {
  const { backendStatus, toast } = useWorkspace()

  const [aiConfig, setAiConfig] = useState({ introduce: '', prompt: '' })
  const [enableAi, setEnableAi] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toggling, setToggling] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [activePresetId, setActivePresetId] = useState<string | null>(null)

  const [sampleJd, setSampleJd] = useState('')
  const [sampleJobName, setSampleJobName] = useState('AI Agent 开发实习生')
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{
    ok: boolean
    text: string
    latencyMs: number
    shouldDeliver?: boolean
    score?: number
    threshold?: number
    resumeId?: number | null
    resumeName?: string
    matchedDirection?: string
    angle?: string
    reason?: string
  } | null>(null)
  const [copied, setCopied] = useState(false)

  const loadData = useCallback(async () => {
    try {
      const [aiRes, bossRes] = await Promise.allSettled([
        fetch(apiUrl('/api/ai/config')).then((r) => (r.ok ? r.json() : null)),
        fetch(apiUrl('/api/boss/config')).then((r) => (r.ok ? r.json() : null)),
      ])
      if (aiRes.status === 'fulfilled' && aiRes.value?.success && aiRes.value?.data) {
        setAiConfig({
          introduce: aiRes.value.data.introduce || '',
          prompt: aiRes.value.data.prompt || '',
        })
      }
      if (bossRes.status === 'fulfilled' && bossRes.value?.config) {
        const raw = bossRes.value.config.enableAi
        const val = String(raw ?? '').trim().toLowerCase()
        setEnableAi(val === '1' || val === 'true' || val === 'on' || Number(raw) === 1)
      }
      setDirty(false)
    } catch (e) {
      console.error('加载 AI 策略失败:', e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleToggleAi = async (next: boolean) => {
    setToggling(true)
    const prev = enableAi
    setEnableAi(next)
    try {
      const res = await fetch(apiUrl('/api/boss/config'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enableAi: next ? 1 : 0 }),
      })
      if (!res.ok) throw new Error('failed')
      toast({
        type: 'success',
        title: next ? '已启用 AI 智能招呼语' : '已暂停 AI 智能招呼语',
        description: next ? 'BOSS 直聘将按岗位 JD 实时生成开场白' : '将回退使用默认招呼文本',
      })
    } catch {
      setEnableAi(prev)
      toast({ type: 'error', title: '切换失败', description: '请确认本地后端服务已启动' })
    } finally {
      setToggling(false)
    }
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await fetch(apiUrl('/api/ai/config'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(aiConfig),
      })
      const result = await res.json().catch(() => ({}))
      if (res.ok && result.success) {
        setDirty(false)
        toast({ type: 'success', title: 'AI 策略已保存', description: '简历画像与提示词已写入本地库。' })
      } else {
        toast({ type: 'error', title: '保存失败', description: result.message || '服务返回异常' })
      }
    } catch {
      toast({ type: 'error', title: '保存失败', description: '无法连接本地后端' })
    } finally {
      setSaving(false)
    }
  }

  const handleTestGenerate = async () => {
    const jd = sampleJd.trim() || SAMPLE_JD
    if (!sampleJd.trim()) setSampleJd(SAMPLE_JD)
    setTesting(true)
    const started = performance.now()
    try {
      const res = await fetch(apiUrl('/api/ai/route-preview'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobName: sampleJobName,
          keyword: sampleJobName,
          jd,
        }),
      })
      const data = await res.json().catch(() => ({}))
      const latencyMs = Math.round(performance.now() - started)

      if (res.ok && data.success && data.data) {
        const d = data.data
        setTestResult({
          ok: true,
          text: String(d.greeting || ''),
          latencyMs,
          shouldDeliver: Boolean(d.shouldDeliver),
          score: typeof d.score === 'number' ? d.score : undefined,
          threshold: typeof d.threshold === 'number' ? d.threshold : undefined,
          resumeId: typeof d.resumeId === 'number' ? d.resumeId : null,
          resumeName: d.resumeName ? String(d.resumeName) : '',
          matchedDirection: d.matchedDirection ? String(d.matchedDirection) : '',
          angle: d.angle ? String(d.angle) : '',
          reason: d.reason ? String(d.reason) : '',
        })
      } else {
        setTestResult({
          ok: false,
          text: data.message || '模型调用失败，请检查「环境」页中的 BASE_URL / API_KEY / MODEL 配置。',
          latencyMs,
        })
      }
    } catch {
      setTestResult({
        ok: false,
        text: '无法连接到后端 /api/ai/route-preview 接口，请确认本地后端服务正在运行。',
        latencyMs: Math.round(performance.now() - started),
      })
    } finally {
      setTesting(false)
    }
  }

  const handleCopyPreview = async () => {
    if (!testResult?.text) return
    try {
      await navigator.clipboard.writeText(testResult.text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
      toast({ type: 'info', title: '已复制到剪贴板' })
    } catch {
      toast({ type: 'error', title: '复制失败' })
    }
  }

  const presetCarouselItems = STRATEGY_CARDS.map((card) => {
    const selected = activePresetId === card.id || aiConfig.prompt.trim() === card.prompt.trim()
    return {
      id: card.id,
      content: (
        <SpotlightPanel className="h-full rounded-[22px] p-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-85"
            style={{ background: card.aura }}
          />
          <div className="relative z-10 flex h-full flex-col justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full border border-foreground/12 bg-foreground/[0.04] px-2.5 py-0.5 text-[10.5px] font-medium text-foreground/85">
                <Sparkles className="h-3 w-3 text-[#d6d9dc]" />
                {card.badge}
              </span>
              <h3 className="mt-3 text-lg font-semibold tracking-tight text-foreground">{card.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{card.subtitle}</p>
            </div>
            <Button
              type="button"
              size="sm"
              variant={selected ? 'success' : 'outline'}
              className="w-full"
              onClick={() => {
                setAiConfig((prev) => ({ ...prev, prompt: card.prompt }))
                setActivePresetId(card.id)
                setDirty(true)
                toast({ type: 'info', title: `已套用「${card.title}」`, description: '点击右上角保存策略即可生效' })
              }}
            >
              <Wand2 className="h-3.5 w-3.5" />
              {selected ? '当前已选用' : '套用此策略'}
            </Button>
          </div>
        </SpotlightPanel>
      ),
    }
  })

  if (loading) {
    return (
      <div className="space-y-6 pt-4">
        <div className="h-12 w-60 animate-pulse rounded-xl bg-foreground/[0.06]" />
        <div className="h-72 animate-pulse rounded-2xl bg-foreground/[0.04]" />
      </div>
    )
  }

  return (
    <div className="space-y-8 pt-10">
      {/* Open Editorial Intro */}
      <section aria-labelledby="ai-page-heading" className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="rea-eyebrow mb-2" style={{ color: 'var(--route-accent)' }}>
            05 / AI STUDIO
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 id="ai-page-heading" className="font-editorial hero-headline text-4xl sm:text-5xl">
              AI 大脑与简历
            </h1>
            <span className="inline-flex items-center gap-2 rounded-full border border-foreground/12 bg-foreground/[0.04] px-3 py-1 text-xs text-foreground/85">
              <span>BOSS 自动生成</span>
              <Switch
                checked={enableAi}
                disabled={toggling || backendStatus !== 'online'}
                onCheckedChange={(v) => void handleToggleAi(v)}
                ariaLabel="启用 AI 智能打招呼"
              />
            </span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            定义你的核心优势画像与沟通风格，每次投递自动读取岗位 JD 生成高回复率开场白。
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {dirty && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
              <AlertCircle className="h-3.5 w-3.5" /> 未保存
            </span>
          )}
          <Button asChild size="sm" variant="outline">
            <Link href="/env-config">
              <KeyRound className="h-3.5 w-3.5" /> 模型配置 <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
          <Button type="button" size="sm" disabled={saving} onClick={() => void handleSave()}>
            <Save className="h-3.5 w-3.5" />
            {saving ? '保存中…' : '保存 AI 策略'}
          </Button>
        </div>
      </section>

      {/* Multi-Direction PDF/Image Resume Asset Library */}
      <MultiResumeVault highlightedResumeId={testResult?.shouldDeliver ? testResult.resumeId : null} />

      {/* Apple-Style Strategy Preset Card Carousel */}
      <AppleCardCarousel
        title="精选招呼语人格"
        subtitle="滑动浏览不同沟通策略卡片，一键写入下方提示词并可立即实测效果。"
        cardWidthClass="w-[270px] sm:w-[300px] lg:w-[318px]"
        items={presetCarouselItems}
      />

      {/* Split Studio: Left Pure Inset Writing Surface | Right Chat-Bubble Live Sandbox */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">简历画像与提示词</p>
          <SpotlightPanel>
            <div className="divide-y divide-foreground/[0.06]">
              <SettingRow
                vertical
                htmlFor="ai-introduce"
                label={`候选人核心经历画像（${aiConfig.introduce.length} 字）`}
                description="写出你的年限、核心技术栈、代表项目与量化成果，AI 会按每个岗位 JD 自动挑选最契合的亮点。"
              >
                <Textarea
                  id="ai-introduce"
                  rows={8}
                  value={aiConfig.introduce}
                  onChange={(e) => {
                    setAiConfig((prev) => ({ ...prev, introduce: e.target.value }))
                    setDirty(true)
                  }}
                  placeholder="例如：5年全栈与后端研发经验，主导日活百万级高并发系统重构，熟悉 Java / Spring Boot / Python 及 AI Agent 工程化落地…"
                  className="bg-background/45 text-sm leading-7"
                />
              </SettingRow>

              <SettingRow
                vertical
                htmlFor="ai-prompt"
                label="打招呼提示词（Prompt 规则）"
                description="控制开场白字数、语气、禁区与输出格式。"
              >
                <Textarea
                  id="ai-prompt"
                  rows={6}
                  value={aiConfig.prompt}
                  onChange={(e) => {
                    setAiConfig((prev) => ({ ...prev, prompt: e.target.value }))
                    setActivePresetId(null)
                    setDirty(true)
                  }}
                  placeholder="定义 AI 撰写招呼语的规则…"
                  className="font-mono-data bg-background/45 text-xs leading-6"
                />
              </SettingRow>
            </div>
          </SpotlightPanel>
        </div>

        {/* Right: Smart Routing + Adaptive Chat-Bubble Live Sandbox */}
        <div className="lg:col-span-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-xs font-medium text-muted-foreground">多简历智能路由试跑沙盒</p>
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_SAMPLE_JDS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setSampleJobName(preset.jobName)
                    setSampleJd(preset.jd)
                  }}
                  className="rounded-full border border-white/[0.1] bg-white/[0.03] px-2.5 py-0.5 text-[11px] text-[#a1a4a5] transition-colors [@media(hover:hover)]:hover:border-white/25 [@media(hover:hover)]:hover:text-white"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <SpotlightPanel className="p-5">
            <Textarea
              id="sandbox-jd"
              rows={5}
              value={sampleJd}
              onChange={(e) => setSampleJd(e.target.value)}
              placeholder="粘贴任意招聘岗位 JD，实时检验 AI 如何从多份简历中选出最匹配的一份，并随机应变生成开场白…"
              className="bg-background/45 text-xs leading-6"
            />

            <Button
              type="button"
              className="mt-3.5 w-full"
              size="default"
              disabled={testing || backendStatus !== 'online'}
              onClick={() => void handleTestGenerate()}
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {testing ? '智能路由分析与生成中…' : '试跑智能路由与开场白'}
            </Button>

            {/* Structured Routing Decision + Chat Preview Stage */}
            <div className="mt-5 rounded-2xl border border-foreground/[0.07] bg-background/50 p-4">
              <div className="mb-3 flex items-center justify-between text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Send className="h-3 w-3 text-[#d6d9dc]" />
                  AI 路由决策与发送预览
                </span>
                {testResult && (
                  <div className="flex items-center gap-2">
                    <span className="font-mono-data inline-flex items-center gap-1">
                      <Clock3 className="h-3 w-3" /> {testResult.latencyMs}ms
                    </span>
                    {testResult.ok && testResult.text && (
                      <button
                        type="button"
                        onClick={() => void handleCopyPreview()}
                        className="inline-flex items-center gap-1 rounded-full bg-foreground/[0.08] px-2 py-0.5 text-foreground hover:bg-foreground/15"
                      >
                        {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                        复制
                      </button>
                    )}
                  </div>
                )}
              </div>

              {testResult ? (
                <div className="space-y-3">
                  {testResult.ok && typeof testResult.score === 'number' && (
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                            testResult.shouldDeliver
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                              : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                          )}
                        >
                          {testResult.shouldDeliver ? '建议投递' : 'AI 自动跳过'} · {testResult.score}分
                          {testResult.threshold != null ? ` (阈值≥${testResult.threshold})` : ''}
                        </span>
                        {testResult.angle && (
                          <span className="font-mono-data text-[10.5px] text-[#a1a4a5]">
                            切入角度：{testResult.angle}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-[#d6d9dc]">
                        {testResult.matchedDirection && <span>命中方向：{testResult.matchedDirection}</span>}
                        {testResult.resumeName && <span>选用简历：《{testResult.resumeName}》</span>}
                      </div>
                      {testResult.reason && (
                        <p className="mt-1.5 text-[11px] leading-relaxed text-[#8c9296]">
                          理由：{testResult.reason}
                        </p>
                      )}
                    </div>
                  )}

                  {testResult.text ? (
                    <div
                      className={cn(
                        'ml-auto max-w-[96%] rounded-2xl rounded-tr-sm px-4 py-3 text-[13px] leading-relaxed',
                        testResult.ok
                          ? 'bg-white/[0.06] text-[#f0f0f0] ring-1 ring-inset ring-white/[0.12]'
                          : 'bg-rose-500/12 text-rose-300 ring-1 ring-inset ring-rose-500/25'
                      )}
                    >
                      <p className="whitespace-pre-wrap">{testResult.text}</p>
                    </div>
                  ) : (
                    <p className="py-2 text-center text-xs text-rose-300/90">
                      本次判定不匹配，已自动跳过，不会发送任何打招呼消息。
                    </p>
                  )}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  点击上方 4 个示例岗位或贴入任意 JD，实时验证多简历选投路由与随机应变开场白。
                </p>
              )}
            </div>
          </SpotlightPanel>
        </div>
      </div>
    </div>
  )
}
