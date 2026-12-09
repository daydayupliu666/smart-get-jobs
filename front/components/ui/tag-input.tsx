'use client'

import React, { useState } from 'react'
import { X, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

interface TagInputProps {
  id?: string
  value: string // comma-separated string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}

export function parseTags(raw: string): string[] {
  return (raw || '')
    .replace(/，/g, ',')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function TagInput({ id, value, onChange, placeholder = '输入关键词后回车添加', className }: TagInputProps) {
  const [draft, setDraft] = useState('')
  const tags = parseTags(value)

  const commitDraft = (inputValue: string) => {
    const incoming = parseTags(inputValue)
    if (incoming.length === 0) return
    const merged = Array.from(new Set([...tags, ...incoming]))
    onChange(merged.join(', '))
    setDraft('')
  }

  const removeTag = (target: string) => {
    onChange(tags.filter((t) => t !== target).join(', '))
  }

  return (
    <div
      className={cn(
        'flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-2.5 py-1.5 text-sm transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15',
        className
      )}
    >
      {tags.map((tag) => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 rounded-md border border-primary/20 bg-primary/8 px-2 py-0.5 text-xs font-medium text-foreground dark:bg-primary/15"
        >
          {tag}
          <button
            type="button"
            onClick={() => removeTag(tag)}
            className="rounded-sm p-0.5 text-muted-foreground transition-colors hover:bg-primary/15 hover:text-foreground"
            aria-label={`移除 ${tag}`}
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <div className="flex min-w-[140px] flex-1 items-center gap-1">
        <input
          id={id}
          type="text"
          value={draft}
          onChange={(e) => {
            const v = e.target.value
            if (v.includes(',') || v.includes('，')) {
              commitDraft(v)
            } else {
              setDraft(v)
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitDraft(draft)
            } else if (e.key === 'Backspace' && !draft && tags.length > 0) {
              removeTag(tags[tags.length - 1])
            }
          }}
          onBlur={() => {
            if (draft.trim()) commitDraft(draft)
          }}
          placeholder={tags.length === 0 ? placeholder : '继续添加…'}
          className="h-7 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        {draft.trim() && (
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault()
              commitDraft(draft)
            }}
            className="inline-flex h-6 items-center gap-0.5 rounded bg-primary px-1.5 text-[11px] font-medium text-primary-foreground"
          >
            <Plus className="h-3 w-3" /> 添加
          </button>
        )}
      </div>
    </div>
  )
}
