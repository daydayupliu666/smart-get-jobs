'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface CarouselCardItem {
  id: string
  content: React.ReactNode
}

/**
 * Resend × REA Spatial Card Carousel:
 * Smooth snap track, GPU-only transform/opacity depth scaling, 44x44px accessible controls & semantic <article> slides.
 */
export function AppleCardCarousel({
  title,
  subtitle,
  action,
  items,
  cardWidthClass = 'w-[300px] sm:w-[340px] lg:w-[368px]',
  className,
}: {
  title?: string
  subtitle?: string
  action?: React.ReactNode
  items: CarouselCardItem[]
  cardWidthClass?: string
  className?: string
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(items.length > 1)

  const syncScrollState = useCallback(() => {
    const el = trackRef.current
    if (!el) return
    const { scrollLeft, scrollWidth, clientWidth } = el
    setCanPrev(scrollLeft > 8)
    setCanNext(scrollLeft + clientWidth < scrollWidth - 8)

    const children = Array.from(el.children) as HTMLElement[]
    if (children.length === 0) return
    let bestIdx = 0
    let bestDist = Infinity
    children.forEach((child, idx) => {
      const dist = Math.abs(child.offsetLeft - scrollLeft - 4)
      if (dist < bestDist) {
        bestDist = dist
        bestIdx = idx
      }
    })
    setActiveIndex(bestIdx)
  }, [])

  useEffect(() => {
    syncScrollState()
    const el = trackRef.current
    if (!el) return
    const ro = new ResizeObserver(syncScrollState)
    ro.observe(el)
    return () => ro.disconnect()
  }, [syncScrollState, items.length])

  const scrollToIndex = (index: number) => {
    const el = trackRef.current
    if (!el) return
    const clamped = Math.max(0, Math.min(items.length - 1, index))
    const target = el.children[clamped] as HTMLElement | undefined
    if (target) {
      el.scrollTo({ left: target.offsetLeft, behavior: 'smooth' })
      setActiveIndex(clamped)
    }
  }

  return (
    <div className={cn('space-y-4', className)}>
      {(title || action) && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            {title && (
              <h2 className="hero-headline text-2xl font-semibold tracking-tight sm:text-[28px]">
                {title}
              </h2>
            )}
            {subtitle && <p className="mt-1 text-sm text-[#a1a4a5]">{subtitle}</p>}
          </div>

          <div className="flex items-center gap-3">
            {action}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!canPrev}
                onClick={() => scrollToIndex(activeIndex - 1)}
                aria-label="上一张卡片"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.03] text-white transition-transform duration-200 active:scale-95 disabled:pointer-events-none disabled:opacity-25 [@media(hover:hover)]:hover:border-white/30 [@media(hover:hover)]:hover:bg-white/[0.09]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={!canNext}
                onClick={() => scrollToIndex(activeIndex + 1)}
                aria-label="下一张卡片"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.12] bg-white/[0.03] text-white transition-transform duration-200 active:scale-95 disabled:pointer-events-none disabled:opacity-25 [@media(hover:hover)]:hover:border-white/30 [@media(hover:hover)]:hover:bg-white/[0.09]"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="relative">
        <div
          ref={trackRef}
          onScroll={syncScrollState}
          className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 pt-1 scroll-smooth"
        >
          {items.map((item, idx) => {
            const isFocused = idx === activeIndex
            return (
              <motion.article
                key={item.id}
                onClick={() => setActiveIndex(idx)}
                animate={{
                  scale: isFocused ? 1 : 0.985,
                  opacity: isFocused ? 1 : 0.86,
                }}
                whileHover={{ y: -4, scale: 1.005, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                className={cn('shrink-0 snap-start', cardWidthClass)}
              >
                {item.content}
              </motion.article>
            )
          })}
        </div>

        {items.length > 1 && (
          <div className="mt-2 flex items-center justify-center">
            {items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                aria-label={`切换到第 ${idx + 1} 项`}
                aria-current={idx === activeIndex ? 'true' : undefined}
                onClick={() => scrollToIndex(idx)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'block h-1.5 rounded-full transition-all duration-300',
                    idx === activeIndex ? 'w-6 bg-white/90' : 'w-1.5 bg-white/25'
                  )}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
