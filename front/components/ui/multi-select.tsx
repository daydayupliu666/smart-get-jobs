'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface MultiSelectOption {
  id?: number | string
  name: string
  code: string
}

interface MultiSelectProps {
  options: MultiSelectOption[]
  selected: string[]
  onChange: (selected: string[]) => void
  placeholder?: string
  maxSelections?: number
  className?: string
}

export function MultiSelect({
  options,
  selected,
  onChange,
  placeholder = '不限 / 点击选择',
  maxSelections,
  className,
}: MultiSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [mounted, setMounted] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ top: 0, left: 0, width: 240 })

  useEffect(() => setMounted(true), [])

  const updatePosition = useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom
    const panelHeight = 264
    const top = spaceBelow < panelHeight && rect.top > panelHeight ? rect.top - panelHeight - 6 : rect.bottom + 6
    setPos({ top, left: rect.left, width: Math.max(rect.width, 220) })
  }, [])

  useEffect(() => {
    if (!open) return
    updatePosition()
    const onMove = () => updatePosition()
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (!triggerRef.current?.contains(target) && !panelRef.current?.contains(target)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', onMove)
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('scroll', onMove, true)
      window.removeEventListener('resize', onMove)
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, updatePosition])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => o.name.toLowerCase().includes(q) || o.code.toLowerCase().includes(q))
  }, [options, query])

  const selectedNames = useMemo(
    () =>
      selected
        .map((code) => options.find((o) => o.code === code)?.name || code)
        .filter(Boolean),
    [options, selected]
  )

  const toggle = (code: string) => {
    if (selected.includes(code)) {
      onChange(selected.filter((c) => c !== code))
    } else {
      if (maxSelections && selected.length >= maxSelections) return
      onChange([...selected, code])
    }
  }

  return (
    <div className={cn('relative', className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-sm transition-colors hover:border-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/20',
          open && 'border-primary ring-2 ring-primary/15'
        )}
      >
        <span className={cn('truncate', selectedNames.length === 0 && 'text-muted-foreground')}>
          {selectedNames.length === 0
            ? placeholder
            : selectedNames.length <= 2
              ? selectedNames.join('、')
              : `${selectedNames.slice(0, 2).join('、')} +${selectedNames.length - 2}`}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {selected.length > 0 && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation()
                onChange([])
              }}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              title="清空已选"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform', open && 'rotate-180')} />
        </span>
      </button>

      {open &&
        mounted &&
        createPortal(
          <div
            ref={panelRef}
            style={{ top: pos.top, left: pos.left, width: pos.width }}
            className="fixed z-[120] overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-xl"
          >
            {options.length > 8 && (
              <div className="flex items-center gap-2 border-b border-border px-2.5 py-2">
                <Search className="h-3.5 w-3.5 text-muted-foreground" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="快速筛选选项…"
                  className="w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
                />
              </div>
            )}
            <div className="max-h-52 overflow-y-auto p-1">
              {filtered.length === 0 ? (
                <div className="py-5 text-center text-xs text-muted-foreground">无匹配选项</div>
              ) : (
                filtered.map((opt) => {
                  const checked = selected.includes(opt.code)
                  const atLimit = Boolean(maxSelections && selected.length >= maxSelections && !checked)
                  return (
                    <button
                      key={`${opt.code}-${opt.id ?? opt.name}`}
                      type="button"
                      disabled={atLimit}
                      onClick={() => toggle(opt.code)}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors',
                        checked
                          ? 'bg-primary/10 font-medium text-foreground'
                          : 'text-foreground hover:bg-muted',
                        atLimit && 'cursor-not-allowed opacity-40'
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                          checked
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-input bg-background'
                        )}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                      <span className="truncate">{opt.name}</span>
                    </button>
                  )
                })
              )}
            </div>
            {maxSelections && (
              <div className="border-t border-border bg-muted/40 px-2.5 py-1.5 text-[11px] text-muted-foreground">
                已选 {selected.length} / {maxSelections} 项
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  )
}
