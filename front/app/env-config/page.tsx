'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { Save, Eye, EyeOff, CheckCircle2, AlertCircle, Zap, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { SettingRow, SpotlightPanel } from '@/components/ui/apple-primitives'
import { useWorkspace } from '@/components/WorkspaceProvider'
import { API_BASE, apiUrl } from '@/lib/api'
import { cn } from '@/lib/utils'

const MODEL_PRESETS = ['gpt-5-nano', 'gpt-4o-mini', 'deepseek-chat', 'qwen-plus']

export default function EnvConfigPage() {
  const { backendStatus, toast } = useWorkspace()

  const [envConfig, setEnvConfig] = useState({
    hookUrl: '',
    baseUrl: '',
    apiKey: '',
    model: '',
    botIsSend: 0,
  })
  const [showApiKey, setShowApiKey] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [testingConn, setTestingConn] = useState(false)
  const [testingBot, setTestingBot] = useState(false)
  const [connResult, setConnResult] = useState<{ ok: boolean; detail: string; latencyMs: number } | null>(null)

  const fetchConfig = useCallback(async () => {
    try {
      setLoading(true)
      const response = await fetch(apiUrl('/api/config'))
      if (!response.ok) throw new Error('获取配置失败')
      const result = await response.json()
      if (result.success && result.data) {
        const rawBot = String(result.data.BOT_IS_SEND ?? '').trim().toLowerCase()
        setEnvConfig({
          hookUrl: result.data.HOOK_URL || '',
          baseUrl: result.data.BASE_URL || '',
          apiKey: result.data.API_KEY || '',
          model: result.data.MODEL || '',
          botIsSend: rawBot === '1' || rawBot === 'true' ? 1 : 0,
        })
      }
      setDirty(false)
    } catch (error) {
      console.error('获取环境配置失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchConfig()
  }, [fetchConfig])

  const patch = (next: Partial<typeof envConfig>) => {
    setEnvConfig((prev) => ({ ...prev, ...next }))
    setDirty(true)
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await fetch(apiUrl('/api/config'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          HOOK_URL: envConfig.hookUrl,
          BASE_URL: envConfig.baseUrl,
          API_KEY: envConfig.apiKey,
          MODEL: envConfig.model,
          BOT_IS_SEND: String(envConfig.botIsSend ?? 0),
        }),
      })
      const result = await res.json().catch(() => ({}))
      if (res.ok && result.success) {
        setDirty(false)
        toast({ type: 'success', title: '环境配置已保存', description: '模型连接与推送参数已写入本地数据库。' })
      } else {
        toast({ type: 'error', title: '保存失败', description: result.message || '后端返回异常' })
      }
    } catch {
      toast({ type: 'error', title: '保存失败', description: '请检查本地后端服务' })
    } finally {
      setSaving(false)
    }
  }

  const handleTestModel = async () => {
    setTestingConn(true)
    setConnResult(null)
    const started = performance.now()
    try {
      if (dirty) await handleSave()
      const res = await fetch(apiUrl(`/api/ai/chat?content=${encodeURIComponent('请只回复：连接正常')}`))
      const data = await res.json().catch(() => ({}))
      const latencyMs = Math.round(performance.now() - started)
      if (res.ok && data.success && data.data) {
        setConnResult({ ok: true, detail: `模型响应正常：${String(data.data).slice(0, 60)}`, latencyMs })
      } else {
        setConnResult({ ok: false, detail: data.message || '接口返回错误，请核对地址、密钥或模型名', latencyMs })
      }
    } catch {
      setConnResult({ ok: false, detail: `无法访问 ${API_BASE}/api/ai/chat`, latencyMs: Math.round(performance.now() - started) })
    } finally {
      setTestingConn(false)
    }
  }

  const handleTestBot = async () => {
    setTestingBot(true)
    setConnResult(null)
    const started = performance.now()
    try {
      if (dirty) await handleSave()
      const res = await fetch(apiUrl('/api/config/test-bot'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hookUrl: envConfig.hookUrl }),
      })
      const data = await res.json().catch(() => ({}))
      const latencyMs = Math.round(performance.now() - started)
      if (res.ok && data.success) {
        setConnResult({ ok: true, detail: data.message || '企业微信测试消息已发送，请查看群聊', latencyMs })
        toast({ type: 'success', title: '企业微信推送测试成功', description: '请检查企业微信群是否已收到测试卡片' })
      } else {
        setConnResult({ ok: false, detail: data.message || '企业微信推送失败，请检查 Webhook 地址', latencyMs })
      }
    } catch {
      setConnResult({ ok: false, detail: `无法访问 ${API_BASE}/api/config/test-bot`, latencyMs: Math.round(performance.now() - started) })
    } finally {
      setTestingBot(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 pt-4">
        <div className="h-12 w-56 animate-pulse rounded-xl bg-foreground/[0.06]" />
        <div className="h-72 animate-pulse rounded-2xl bg-foreground/[0.04]" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8 pt-10">
      {/* Open Editorial Intro */}
      <section aria-labelledby="env-page-heading" className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="rea-eyebrow mb-2" style={{ color: 'var(--route-accent)' }}>
            07 / RUNTIME ENV
          </p>
          <h1 id="env-page-heading" className="font-editorial hero-headline text-4xl sm:text-5xl">
            模型与环境
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            所有凭据仅保存在本地 SQLite 数据库（<code className="font-mono-data text-xs">db/getjobs.db</code>）。
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {dirty && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300">
              <AlertCircle className="h-3.5 w-3.5" /> 未保存
            </span>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={testingConn || backendStatus !== 'online'}
            onClick={() => void handleTestModel()}
          >
            <Zap className="h-3.5 w-3.5 text-[#d6d9dc]" />
            {testingConn ? '检测中…' : '测连通性'}
          </Button>
          <Button type="button" size="sm" disabled={saving} onClick={() => void handleSave()}>
            <Save className="h-3.5 w-3.5" />
            {saving ? '保存中…' : '保存配置'}
          </Button>
        </div>
      </section>

      {connResult && (
        <div
          className={cn(
            'flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs',
            connResult.ok
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
          )}
        >
          <span className="flex items-center gap-2">
            {connResult.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
            {connResult.detail}
          </span>
          <span className="font-mono-data shrink-0 opacity-80">{connResult.latencyMs}ms</span>
        </div>
      )}

      {/* Group 1: LLM API */}
      <section>
        <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">OpenAI 兼容大模型接口</p>
        <SpotlightPanel>
          <div className="divide-y divide-foreground/[0.06]">
            <SettingRow htmlFor="env-base-url" label="接口地址" description="BASE_URL，支持官方或个人中转。">
              <Input
                id="env-base-url"
                value={envConfig.baseUrl}
                onChange={(e) => patch({ baseUrl: e.target.value })}
                placeholder="https://api.openai.com"
                className="font-mono-data w-full text-xs"
              />
            </SettingRow>

            <SettingRow htmlFor="env-api-key" label="访问密钥" description="API_KEY，仅存本地库。">
              <div className="relative w-full">
                <Input
                  id="env-api-key"
                  type={showApiKey ? 'text' : 'password'}
                  value={envConfig.apiKey}
                  onChange={(e) => patch({ apiKey: e.target.value })}
                  placeholder="sk-..."
                  className="font-mono-data w-full pr-10 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                  aria-label={showApiKey ? '隐藏密钥' : '显示密钥'}
                >
                  {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </SettingRow>

            <SettingRow htmlFor="env-model" label="模型名称" description="MODEL，轻量化模型每日成本约数美分。">
              <div className="w-full space-y-2">
                <Input
                  id="env-model"
                  value={envConfig.model}
                  onChange={(e) => patch({ model: e.target.value })}
                  placeholder="gpt-5-nano"
                  className="font-mono-data w-full text-xs"
                />
                <div className="flex flex-wrap gap-1.5">
                  {MODEL_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => patch({ model: m })}
                      className={cn(
                        'font-mono-data rounded-full border px-2.5 py-0.5 text-[11px] transition-colors',
                        envConfig.model === m
                          ? 'border-white/35 bg-white/[0.12] text-white'
                          : 'border-white/10 bg-white/[0.03] text-[#878d8f] hover:text-white'
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
            </SettingRow>
          </div>
        </SpotlightPanel>
      </section>

      {/* Group 2: Notifications & Local Engine */}
      <section>
        <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">消息推送与运行环境</p>
        <SpotlightPanel>
          <div className="divide-y divide-foreground/[0.06]">
            <SettingRow label="企业微信实时推送" description="开启后在任务启停及每笔投递成功时向企业微信群发送 Markdown 播报。">
              <Switch
                id="env-bot-send"
                ariaLabel="启用企业微信实时推送"
                checked={envConfig.botIsSend === 1}
                onCheckedChange={(checked) => patch({ botIsSend: checked ? 1 : 0 })}
              />
            </SettingRow>

            <SettingRow htmlFor="env-hook-url" label="Webhook 链接" description="HOOK_URL，企业微信群机器人地址。">
              <div className="flex w-full flex-col gap-2 sm:flex-row">
                <Input
                  id="env-hook-url"
                  value={envConfig.hookUrl}
                  onChange={(e) => patch({ hookUrl: e.target.value })}
                  placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=..."
                  className="font-mono-data w-full flex-1 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={testingBot || backendStatus !== 'online' || !envConfig.hookUrl.trim()}
                  onClick={() => void handleTestBot()}
                  className="shrink-0"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  {testingBot ? '发送中…' : '测企业微信'}
                </Button>
              </div>
            </SettingRow>

            <SettingRow label="本地引擎接口" description="前端实时通信的 Spring Boot 服务地址。">
              <div className="flex items-center gap-2 font-mono-data text-xs">
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    backendStatus === 'online' ? 'bg-emerald-400' : 'bg-rose-500/80'
                  )}
                />
                <span className="text-foreground">{API_BASE}</span>
              </div>
            </SettingRow>
          </div>
        </SpotlightPanel>
      </section>
    </div>
  )
}
