'use client'

import * as React from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search } from 'lucide-react'
import { cn } from '@/lib/utils'

type OptionItem = { value: string; label: React.ReactNode; searchText: string }

export interface SelectProps {
  value?: string
  onChange?: (e: { target: { value: string } }) => void
  placeholder?: string
  className?: string
  id?: string
  disabled?: boolean
  children?: React.ReactNode
}

const Select = React.forwardRef<HTMLDivElement, SelectProps>(
  ({ className, children, value, onChange, placeholder, disabled, id, ...props }, ref) => {
    const [open, setOpen] = React.useState(false)
    const [mounted, setMounted] = React.useState(false)
    const [query, setQuery] = React.useState('')
    const wrapperRef = React.useRef<HTMLDivElement>(null)
    const buttonRef = React.useRef<HTMLButtonElement>(null)
    const dropdownRef = React.useRef<HTMLDivElement>(null)
    const [dropdownPosition, setDropdownPosition] = React.useState({ top: 0, left: 0, width: 200 })

    React.useEffect(() => {
      setMounted(true)
    }, [])

    const options = React.useMemo<OptionItem[]>(() => {
      return React.Children.toArray(children)
        .filter((c) => React.isValidElement(c) && (c as React.ReactElement).type === 'option')
        .map((c) => {
          const el = c as React.ReactElement<{ value?: string; children?: React.ReactNode }>
          const val = String(el.props.value ?? el.props.children ?? '')
          const text = typeof el.props.children === 'string' ? el.props.children : val
          return { value: val, label: el.props.children, searchText: `${text} ${val}`.toLowerCase() }
        })
    }, [children])

    const filtered = React.useMemo(() => {
      const q = query.trim().toLowerCase()
      if (!q) return options
      return options.filter((o) => o.searchText.includes(q))
    }, [options, query])

    const selected = options.find((o) => String(value ?? '') === String(o.value))
    const emitChange = (val: string) => onChange?.({ target: { value: val } })

    const updatePosition = React.useCallback(() => {
      if (!buttonRef.current) return
      const rect = buttonRef.current.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const panelHeight = 250
      const top = spaceBelow < panelHeight && rect.top > panelHeight ? rect.top - panelHeight - 6 : rect.bottom + 6
      setDropdownPosition({
        top,
        left: rect.left,
        width: Math.max(rect.width, 160),
      })
    }, [])

    React.useEffect(() => {
      if (!open) {
        setQuery('')
        return
      }
      updatePosition()
      const handleUpdate = () => updatePosition()
      const handleClickOutside = (event: MouseEvent) => {
        const target = event.target as Node
        if (!wrapperRef.current?.contains(target) && !dropdownRef.current?.contains(target)) {
          setOpen(false)
        }
      }
      const handleEscape = (event: KeyboardEvent) => {
        if (event.key === 'Escape') setOpen(false)
      }
      window.addEventListener('scroll', handleUpdate, true)
      window.addEventListener('resize', handleUpdate)
      document.addEventListener('mousedown', handleClickOutside)
      document.addEventListener('keydown', handleEscape)
      return () => {
        window.removeEventListener('scroll', handleUpdate, true)
        window.removeEventListener('resize', handleUpdate)
        document.removeEventListener('mousedown', handleClickOutside)
        document.removeEventListener('keydown', handleEscape)
      }
    }, [open, updatePosition])

    return (
      <div ref={ref} {...props}>
        <div ref={wrapperRef} className="relative">
          <button
            ref={buttonRef}
            id={id}
            type="button"
            disabled={disabled}
            onClick={() => setOpen((v) => !v)}
            className={cn(
              'flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-left text-sm transition-colors',
              disabled
                ? 'cursor-not-allowed opacity-50'
                : 'hover:border-muted-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20',
              open && 'border-primary ring-2 ring-primary/15',
              className
            )}
          >
            <span className={cn('truncate text-sm', !selected && 'text-muted-foreground')}>
              {selected ? selected.label : (placeholder ?? '请选择')}
            </span>
            <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
          </button>

          {open &&
            mounted &&
            createPortal(
              <div
                ref={dropdownRef}
                className="fixed z-[120] overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-xl"
                style={{
                  top: `${dropdownPosition.top}px`,
                  left: `${dropdownPosition.left}px`,
                  width: `${dropdownPosition.width}px`,
                }}
              >
                {options.length > 10 && (
                  <div className="flex items-center gap-2 border-b border-border px-2.5 py-2">
                    <Search className="h-3.5 w-3.5 text-muted-foreground" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="搜索选项…"
                      className="w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
                    />
                  </div>
                )}
                <ul className="max-h-56 overflow-y-auto p-1">
                  {filtered.length === 0 ? (
                    <li className="py-4 text-center text-xs text-muted-foreground">无匹配项</li>
                  ) : (
                    filtered.map((o) => {
                      const active = String(value ?? '') === String(o.value)
                      return (
                        <li
                          key={String(o.value)}
                          className={cn(
                            'flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors',
                            active ? 'bg-primary/10 font-medium text-foreground' : 'text-foreground hover:bg-muted'
                          )}
                          onClick={() => {
                            emitChange(String(o.value))
                            setOpen(false)
                          }}
                        >
                          <span className="truncate">{o.label}</span>
                          {active && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                        </li>
                      )
                    })
                  )}
                </ul>
              </div>,
              document.body
            )}
        </div>
      </div>
    )
  }
)
Select.displayName = 'Select'

export { Select }
