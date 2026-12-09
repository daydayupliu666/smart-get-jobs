'use client'

import React from 'react'
import { cn } from '@/lib/utils'

interface SwitchProps {
  id?: string
  checked: boolean
  disabled?: boolean
  onCheckedChange: (checked: boolean) => void
  ariaLabel?: string
  ariaLabelledBy?: string
  className?: string
}

/**
 * Accessible macOS/REA Switch:
 * Visual track stays compact (40x24px) while the interactive <button> hit area is >= 44x44px.
 */
export function Switch({
  id,
  checked,
  disabled,
  onCheckedChange,
  ariaLabel,
  ariaLabelledBy,
  className,
}: SwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      disabled={disabled}
      onClick={() => !disabled && onCheckedChange(!checked)}
      className={cn(
        'inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full',
        disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer',
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-flex h-6 w-10 items-center rounded-full border border-transparent transition-colors duration-200',
          checked
            ? 'bg-emerald-500 shadow-[0_0_14px_-2px_rgba(16,185,129,0.6)]'
            : 'bg-white/15'
        )}
      >
        <span
          className={cn(
            'pointer-events-none block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.4,0,0.1,1)]',
            checked ? 'translate-x-[18px]' : 'translate-x-[2px]'
          )}
        />
      </span>
    </button>
  )
}
