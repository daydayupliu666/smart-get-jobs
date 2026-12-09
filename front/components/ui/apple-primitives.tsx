'use client'

import React from 'react'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

/**
 * Resend-style monochrome fading surface panel (rounded-3xl, 1px white/10 hairline,
 * top 3% specular wash melting into pure #000, subtle pointer-tracking edge highlight).
 */
export function SpotlightPanel({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return
    const rect = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`)
    e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`)
  }

  return (
    <div
      onPointerMove={handleMove}
      className={cn('spotlight-panel obsidian-glass relative overflow-hidden rounded-3xl', className)}
    >
      {children}
    </div>
  )
}

export interface SegmentOption<T extends string> {
  value: T
  label: string
  badge?: string | number
  icon?: React.ReactNode
}

/**
 * Resend × Apple spring-sliding control tab bar (rounded-2xl monochrome chrome).
 */
export function AppleSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  className,
}: {
  options: SegmentOption<T>[]
  value: T
  onChange: (value: T) => void
  layoutId: string
  className?: string
}) {
  return (
    <div
      role="tablist"
      className={cn(
        'inline-flex flex-wrap items-center gap-1 rounded-full border border-white/[0.1] bg-[#0a0b0c] p-1',
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'relative inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors',
              active ? 'text-white' : 'text-[#8c9296] [@media(hover:hover)]:hover:text-[#f0f0f0]'
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-full bg-white/[0.1] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] ring-1 ring-inset ring-white/[0.12]"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {opt.icon}
              {opt.label}
              {opt.badge !== undefined && (
                <span className="font-mono-data rounded-md bg-white/[0.08] px-1.5 py-0.5 text-[10px] leading-none text-white/80">
                  {opt.badge}
                </span>
              )}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function SettingRow({
  label,
  description,
  htmlFor,
  children,
  vertical = false,
  className,
}: {
  label: string
  description?: string
  htmlFor?: string
  children: React.ReactNode
  vertical?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        'px-6 py-4 transition-colors hover:bg-white/[0.015]',
        vertical
          ? 'space-y-3'
          : 'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6',
        className
      )}
    >
      <div className={cn('min-w-0', !vertical && 'sm:max-w-[52%]')}>
        {htmlFor ? (
          <label htmlFor={htmlFor} className="block text-[13.5px] font-medium text-[#f0f0f0]">
            {label}
          </label>
        ) : (
          <p className="text-[13.5px] font-medium text-[#f0f0f0]">{label}</p>
        )}
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-[#878d8f]">{description}</p>
        )}
      </div>
      <div className={cn(!vertical && 'sm:min-w-[240px] sm:max-w-[420px] sm:flex-1 sm:flex sm:justify-end')}>
        {children}
      </div>
    </div>
  )
}
