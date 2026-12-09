'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  Edit3,
  FileText,
  Image as ImageIcon,
  Plus,
  Save,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { SpotlightPanel } from '@/components/ui/apple-primitives'
import { useWorkspace } from '@/components/WorkspaceProvider'
import { apiUrl } from '@/lib/api'
import { cn } from '@/lib/utils'

export interface ResumeProfileItem {
  id: number
  name: string
  direction: string
  tags: string
  fileType: 'pdf' | 'image'
  originalFileName: string
  pageCount: number
  fileSize: number
  extractedText: string
  highlights: string
  isDefault: boolean
  enabled: boolean
  previewUrl: string
  originalUrl: string
  updatedAt?: string
}

const DEFAULT_DIRECTIONS = [
  { name: 'AI 应用开发', hint: 'LLM 应用 / RAG / FastAPI / 前后端集成' },
  { name: 'Python 后端开发', hint: 'FastAPI / Django / MySQL / Redis / 微服务' },
  { name: 'AI Agent 开发', hint: 'LangGraph / Multi-Agent / Tool-Use / MCP' },
  { name: '计算机视觉应用', hint: 'PyTorch / OpenCV / YOLO / 目标检测 / 多模态' },
]

const THRESHOLD_PRESETS = [
  { score: 70, label: '均衡 ≥70分', desc: '覆盖较广，兼顾精准度与投递量' },
  { score: 75, label: '精准 ≥75分（推荐）', desc: '拒绝擦边标注/外包/硬凑迁移，聚焦真研发岗' },
  { score: 82, label: '严格 ≥82分', desc: '宁缺毋滥，只投高度对口核心研发岗' },
]

function formatBytes(size: number): string {
  if (!size) return '0 B'
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(2)} MB`
}

export default function MultiResumeVault({
  onChange,
  highlightedResumeId,
}: {
  onChange?: (items: ResumeProfileItem[]) => void
  highlightedResumeId?: number | null
}) {
  const { backendStatus, toast } = useWorkspace()
  const [items, setItems] = useState<ResumeProfileItem[]>([])
  const [minMatchScore, setMinMatchScore] = useState<number>(60)
  const [loading, setLoading] = useState(true)

  // Upload form state
  const [showUpload, setShowUpload] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadDirection, setUploadDirection] = useState(DEFAULT_DIRECTIONS[0].name)
  const [uploadName, setUploadName] = useState('')
  const [uploadTags, setUploadTags] = useState(DEFAULT_DIRECTIONS[0].hint)
  const [uploadHighlights, setUploadHighlights] = useState('')
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Inline edit state
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editDraft, setEditDraft] = useState({ name: '', direction: '', tags: '', highlights: '' })
  const [savingEdit, setSavingEdit] = useState(false)

  // Preview & delete modal
  const [previewItem, setPreviewItem] = useState<ResumeProfileItem | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ResumeProfileItem | null>(null)

  const loadResumes = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/resumes'))
      if (!res.ok) return
      const data = await res.json()
      const list: ResumeProfileItem[] = Array.isArray(data.items) ? data.items : []
      setItems(list)
      if (typeof data.minMatchScore === 'number') {
        setMinMatchScore(data.minMatchScore)
      }
      onChange?.(list)
    } catch {
      // ignore offline
    } finally {
      setLoading(false)
    }
  }, [onChange])

  useEffect(() => {
    void loadResumes()
  }, [loadResumes])

  useEffect(() => {
    if (!previewItem) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewItem(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [previewItem])

  const openUploadForDirection = (dirName: string, defaultHint?: string) => {
    setUploadDirection(dirName)
    setUploadName(`${dirName}简历`)
    setUploadTags(defaultHint || '')
    setUploadHighlights('')
    setUploadFile(null)
    setShowUpload(true)
  }

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!uploadFile) {
      toast({ type: 'warning', title: '请选择 PDF 或图片简历文件' })
      return
    }
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', uploadFile)
      fd.append('name', uploadName.trim() || uploadFile.name.replace(/\.[^.]+$/, ''))
      fd.append('direction', uploadDirection.trim() || 'AI 应用开发')
      fd.append('tags', uploadTags.trim())
      if (uploadHighlights.trim()) fd.append('highlights', uploadHighlights.trim())

      const res = await fetch(apiUrl('/api/resumes'), { method: 'POST', body: fd })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        throw new Error(data.message || `HTTP ${res.status}`)
      }
      toast({
        type: 'success',
        title: data.message || '简历上传成功',
        description: data.item?.fileType === 'pdf'
          ? `已提取 ${String(data.item?.extractedText || '').length} 字内容并拼接为高清长图`
          : undefined,
      })
      setShowUpload(false)
      setUploadFile(null)
      await loadResumes()
    } catch (err) {
      toast({
        type: 'error',
        title: '上传失败',
        description: err instanceof Error ? err.message : '请确认文件格式为 PDF / PNG / JPG',
      })
    } finally {
      setUploading(false)
    }
  }

  const handleSaveThreshold = async (score: number) => {
    setMinMatchScore(score)
    try {
      const res = await fetch(apiUrl('/api/resumes/settings'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ minMatchScore: score }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) {
        toast({ type: 'success', title: `智能路由阈值已切换为 ≥ ${score} 分` })
      }
    } catch {
      toast({ type: 'error', title: '保存阈值失败' })
    }
  }

  const handlePatchItem = async (id: number, patch: Record<string, unknown>, successMsg?: string) => {
    try {
      const res = await fetch(apiUrl(`/api/resumes/${id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) throw new Error(data.message || '更新失败')
      if (successMsg) toast({ type: 'success', title: successMsg })
      await loadResumes()
    } catch (err) {
      toast({ type: 'error', title: err instanceof Error ? err.message : '更新失败' })
    }
  }

  const handleSaveEdit = async (id: number) => {
    setSavingEdit(true)
    try {
      await handlePatchItem(id, editDraft, '简历方向与亮点已保存')
      setEditingId(null)
    } finally {
      setSavingEdit(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteTarget(null)
    try {
      const res = await fetch(apiUrl(`/api/resumes/${target.id}`), { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) throw new Error(data.message || '删除失败')
      toast({ type: 'success', title: `已删除「${target.name}」` })
      await loadResumes()
    } catch {
      toast({ type: 'error', title: '删除失败' })
    }
  }

  return (
    <section className="space-y-6" aria-labelledby="resume-vault-heading">
      {/* Header + Threshold Selector */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="rea-eyebrow">MULTI-DIRECTION RESUME VAULT</p>
          <h2 id="resume-vault-heading" className="font-editorial hero-headline mt-1.5 text-2xl sm:text-3xl">
            多方向简历库（支持 PDF 与图片）
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#a1a4a5] sm:text-sm">
            上传 PDF 时自动提取全文作为 AI 匹配依据，并将多页自动纵向拼接为 1 张高清长图，投递时按岗位 JD 智能选出最对口的一份发出。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-white/[0.1] bg-[#0a0b0c] p-1">
            {THRESHOLD_PRESETS.map((preset) => {
              const active = minMatchScore === preset.score
              return (
                <button
                  key={preset.score}
                  type="button"
                  title={preset.desc}
                  onClick={() => void handleSaveThreshold(preset.score)}
                  className={cn(
                    'min-h-[44px] sm:min-h-[32px] rounded-full px-3 text-[11.5px] font-medium transition-colors',
                    active
                      ? 'bg-white/[0.14] text-white'
                      : 'text-[#8c9296] [@media(hover:hover)]:hover:text-white'
                  )}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>

          <Button
            type="button"
            size="sm"
            disabled={backendStatus !== 'online'}
            onClick={() => openUploadForDirection(DEFAULT_DIRECTIONS[0].name, DEFAULT_DIRECTIONS[0].hint)}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> 上传简历
          </Button>
        </div>
      </div>

      {/* 4 Preset Direction Quick-Coverage Bar */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {DEFAULT_DIRECTIONS.map((dir) => {
          const matched = items.filter((r) => r.enabled && r.direction.includes(dir.name.replace(/\s+/g, '')) || r.direction === dir.name)
          const ready = matched.length > 0
          return (
            <button
              key={dir.name}
              type="button"
              onClick={() => openUploadForDirection(dir.name, dir.hint)}
              className={cn(
                'group flex min-h-[78px] flex-col justify-between rounded-2xl border p-4 text-left transition-colors',
                ready
                  ? 'border-emerald-500/30 bg-emerald-500/[0.04] [@media(hover:hover)]:hover:border-emerald-400/50'
                  : 'border-white/[0.09] bg-[#08090c] [@media(hover:hover)]:hover:border-white/25'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">{dir.name}</span>
                <span
                  className={cn(
                    'font-mono-data inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px]',
                    ready ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/[0.05] text-[#8c9296]'
                  )}
                >
                  {ready ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> {matched.length} 份就绪
                    </>
                  ) : (
                    '+ 待上传'
                  )}
                </span>
              </div>
              <p className="mt-2 line-clamp-1 text-[11px] text-[#8c9296]">{dir.hint}</p>
            </button>
          )
        })}
      </div>

      {/* Upload Panel */}
      {showUpload && (
        <SpotlightPanel className="p-6">
          <form onSubmit={handleUploadSubmit} className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Upload className="h-4 w-4 text-white" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-white">上传新方向简历（PDF / PNG / JPG）</h3>
              </div>
              <button
                type="button"
                aria-label="关闭上传面板"
                onClick={() => setShowUpload(false)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#8c9296] [@media(hover:hover)]:hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label htmlFor="upload-direction" className="mb-1.5 block text-xs text-[#a1a4a5]">
                  所属投递方向
                </label>
                <Input
                  id="upload-direction"
                  value={uploadDirection}
                  onChange={(e) => setUploadDirection(e.target.value)}
                  placeholder="如：AI Agent 开发"
                  list="direction-presets"
                />
                <datalist id="direction-presets">
                  {DEFAULT_DIRECTIONS.map((d) => (
                    <option key={d.name} value={d.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label htmlFor="upload-name" className="mb-1.5 block text-xs text-[#a1a4a5]">
                  简历展示名称
                </label>
                <Input
                  id="upload-name"
                  value={uploadName}
                  onChange={(e) => setUploadName(e.target.value)}
                  placeholder="如：AI Agent 实习简历_v2"
                />
              </div>
              <div>
                <label htmlFor="upload-tags" className="mb-1.5 block text-xs text-[#a1a4a5]">
                  核心技术标签（辅助路由）
                </label>
                <Input
                  id="upload-tags"
                  value={uploadTags}
                  onChange={(e) => setUploadTags(e.target.value)}
                  placeholder="LangGraph, RAG, Python, FastAPI"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="md:col-span-5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,application/pdf,image/png,image/jpeg,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null
                    setUploadFile(f)
                    if (f && !uploadName.trim()) {
                      setUploadName(f.name.replace(/\.[^.]+$/, ''))
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-h-[116px] w-full flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-white/[0.02] px-4 py-5 text-center transition-colors [@media(hover:hover)]:hover:border-white/40 [@media(hover:hover)]:hover:bg-white/[0.04]"
                >
                  {uploadFile ? (
                    <>
                      {uploadFile.name.toLowerCase().endsWith('.pdf') ? (
                        <FileText className="h-6 w-6 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <ImageIcon className="h-6 w-6 text-emerald-400" aria-hidden="true" />
                      )}
                      <p className="mt-2 max-w-full truncate text-xs font-medium text-white">{uploadFile.name}</p>
                      <p className="font-mono-data mt-1 text-[11px] text-[#8c9296]">
                        {formatBytes(uploadFile.size)} · 点击更换文件
                      </p>
                    </>
                  ) : (
                    <>
                      <Upload className="h-5 w-5 text-[#a1a4a5]" aria-hidden="true" />
                      <p className="mt-2 text-xs font-medium text-white">点击选择 PDF 或图片简历</p>
                      <p className="mt-1 text-[11px] text-[#8c9296]">PDF 自动提取文字并拼高清长图 · ≤ 15MB</p>
                    </>
                  )}
                </button>
              </div>

              <div className="md:col-span-7">
                <label htmlFor="upload-highlights" className="mb-1.5 block text-xs text-[#a1a4a5]">
                  该方向核心亮点（上传 PDF 可留空，系统会自动提取全文）
                </label>
                <Textarea
                  id="upload-highlights"
                  rows={4}
                  value={uploadHighlights}
                  onChange={(e) => setUploadHighlights(e.target.value)}
                  placeholder="可选：补充你想让 AI 在投递该方向时优先强调的项目成果或指标…"
                  className="bg-black/60 text-xs leading-6"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setShowUpload(false)}>
                取消
              </Button>
              <Button type="submit" size="sm" disabled={uploading || !uploadFile}>
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {uploading ? '解析渲染中…' : '确认上传并解析'}
              </Button>
            </div>
          </form>
        </SpotlightPanel>
      )}

      {/* Uploaded Resume Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="h-44 animate-pulse rounded-3xl bg-white/[0.04]" />
          <div className="h-44 animate-pulse rounded-3xl bg-white/[0.04]" />
        </div>
      ) : items.length === 0 ? (
        <SpotlightPanel className="p-8 text-center">
          <Sparkles className="mx-auto h-6 w-6 text-[#a1a4a5]" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-white">尚未上传多方向简历</p>
          <p className="mt-1 text-xs text-[#8c9296]">
            点击上方任意方向卡片上传 PDF 或图片简历，AI 投递时会自动按岗位职责挑选最契合的一份发出。
          </p>
        </SpotlightPanel>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {items.map((item) => {
            const isHighlighted = highlightedResumeId != null && highlightedResumeId === item.id
            const isEditing = editingId === item.id
            const previewSrc = `${apiUrl(item.previewUrl)}?v=${encodeURIComponent(item.updatedAt || String(item.id))}`

            return (
              <article
                key={item.id}
                className={cn(
                  'obsidian-glass relative overflow-hidden rounded-3xl p-5 transition-all',
                  isHighlighted && 'ring-2 ring-emerald-400/80 shadow-[0_0_32px_-8px_rgba(16,185,129,0.5)]',
                  !item.enabled && 'opacity-60'
                )}
              >
                <div className="flex gap-4">
                  {/* Thumbnail Preview */}
                  <button
                    type="button"
                    aria-label={`放大预览 ${item.name}`}
                    onClick={() => setPreviewItem(item)}
                    className="group relative h-28 w-20 shrink-0 overflow-hidden rounded-xl border border-white/[0.12] bg-black"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewSrc}
                      alt={item.name}
                      className="h-full w-full object-cover object-top"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition-opacity [@media(hover:hover)]:group-hover:opacity-100">
                      <ZoomIn className="h-4 w-4 text-white" aria-hidden="true" />
                    </span>
                  </button>

                  {/* Metadata */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border border-white/[0.15] bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-white">
                          {item.direction}
                        </span>
                        <span className="font-mono-data rounded-full border border-white/[0.1] bg-black px-2 py-0.5 text-[10px] uppercase text-[#a1a4a5]">
                          {item.fileType === 'pdf' ? `PDF · ${item.pageCount}页长图` : 'IMAGE'}
                        </span>
                        {item.isDefault && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/12 px-2 py-0.5 text-[10px] text-amber-300">
                            <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" /> 默认兜底
                          </span>
                        )}
                        {isHighlighted && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" /> AI 本次命中
                          </span>
                        )}
                      </div>

                      <Switch
                        checked={item.enabled}
                        ariaLabel={`启用或停用 ${item.name}`}
                        onCheckedChange={(v) => void handlePatchItem(item.id, { enabled: v })}
                      />
                    </div>

                    <h3 className="mt-1.5 truncate text-sm font-semibold text-white">{item.name}</h3>
                    <p className="font-mono-data mt-0.5 truncate text-[11px] text-[#8c9296]">
                      {item.originalFileName} · {formatBytes(item.fileSize)}
                      {item.extractedText ? ` · 已提取 ${item.extractedText.length} 字` : ''}
                    </p>

                    {!isEditing && (
                      <>
                        {item.tags && (
                          <p className="mt-2 truncate text-[11px] text-[#d6d9dc]">标签：{item.tags}</p>
                        )}
                        <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-[#8c9296]">
                          {item.highlights || item.extractedText || '未填写补充亮点，将结合全局简历画像匹配。'}
                        </p>
                      </>
                    )}
                  </div>
                </div>

                {/* Inline Edit Form */}
                {isEditing ? (
                  <div className="mt-4 space-y-3 border-t border-white/[0.08] pt-4">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <Input
                        value={editDraft.name}
                        onChange={(e) => setEditDraft((p) => ({ ...p, name: e.target.value }))}
                        placeholder="简历名称"
                      />
                      <Input
                        value={editDraft.direction}
                        onChange={(e) => setEditDraft((p) => ({ ...p, direction: e.target.value }))}
                        placeholder="投递方向"
                      />
                    </div>
                    <Input
                      value={editDraft.tags}
                      onChange={(e) => setEditDraft((p) => ({ ...p, tags: e.target.value }))}
                      placeholder="技能标签（逗号分隔）"
                    />
                    <Textarea
                      rows={4}
                      value={editDraft.highlights}
                      onChange={(e) => setEditDraft((p) => ({ ...p, highlights: e.target.value }))}
                      placeholder="该份简历的核心经历与项目亮点（AI 生成该方向招呼语时优先引用）"
                      className="bg-black/70 text-xs leading-6"
                    />
                    <div className="flex justify-end gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => setEditingId(null)}>
                        取消
                      </Button>
                      <Button type="button" size="sm" disabled={savingEdit} onClick={() => void handleSaveEdit(item.id)}>
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        {savingEdit ? '保存中…' : '保存修改'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(item.id)
                          setEditDraft({
                            name: item.name,
                            direction: item.direction,
                            tags: item.tags || '',
                            highlights: item.highlights || item.extractedText || '',
                          })
                        }}
                        className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1 rounded-full border border-white/[0.1] px-3 text-[11.5px] text-[#d6d9dc] transition-colors [@media(hover:hover)]:hover:border-white/25 [@media(hover:hover)]:hover:text-white"
                      >
                        <Edit3 className="h-3 w-3" aria-hidden="true" /> 编辑亮点
                      </button>
                      {!item.isDefault && (
                        <button
                          type="button"
                          onClick={() => void handlePatchItem(item.id, { isDefault: true }, `已将「${item.name}」设为默认兜底简历`)}
                          className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1 rounded-full border border-white/[0.1] px-3 text-[11.5px] text-[#a1a4a5] transition-colors [@media(hover:hover)]:hover:border-white/25 [@media(hover:hover)]:hover:text-white"
                        >
                          <Star className="h-3 w-3" aria-hidden="true" /> 设为默认
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      aria-label={`删除简历 ${item.name}`}
                      onClick={() => setDeleteTarget(item)}
                      className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1 rounded-full px-3 text-[11.5px] text-[#8c9296] transition-colors [@media(hover:hover)]:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> 删除
                    </button>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {/* High-DPI Rendered Resume Lightbox */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`预览 ${previewItem.name}`}
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0a0b0e]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3">
              <div>
                <p className="text-sm font-semibold text-white">{previewItem.name}</p>
                <p className="font-mono-data text-[11px] text-[#8c9296]">
                  {previewItem.direction} · {previewItem.fileType === 'pdf' ? `PDF ${previewItem.pageCount} 页纵向拼接长图（发给 HR 的实际效果）` : '原始图片简历'}
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭预览"
                onClick={() => setPreviewItem(null)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#a1a4a5] [@media(hover:hover)]:hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="overflow-y-auto bg-black p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`${apiUrl(previewItem.previewUrl)}?v=${encodeURIComponent(previewItem.updatedAt || String(previewItem.id))}`}
                alt={previewItem.name}
                className="mx-auto w-full max-w-2xl rounded-xl border border-white/10"
              />
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`删除「${deleteTarget?.name || ''}」？`}
        description="将同时删除本地保存的原始文件与高清渲染图，此操作不可撤销。"
        confirmLabel="确认删除"
        destructive
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  )
}
