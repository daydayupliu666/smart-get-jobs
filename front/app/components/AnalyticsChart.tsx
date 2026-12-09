'use client'

import { useEffect, useRef } from 'react'
import { useTheme } from 'next-themes'
import type { Chart } from 'chart.js'

const DARK_PALETTE = [
  '#f0f0f0',
  '#10b981',
  '#a1a4a5',
  '#6e7679',
  '#d6d9dc',
  '#4b5054',
  '#878d8f',
  '#323639',
]

const LIGHT_PALETTE = [
  '#111315',
  '#059669',
  '#475569',
  '#64748b',
  '#94a3b8',
  '#334155',
]

type ChartType = 'pie' | 'bar' | 'line'

export default function AnalyticsChart({
  type,
  labels,
  data,
  title,
  varied,
}: {
  type: ChartType
  labels: string[]
  data: number[]
  title?: string
  varied?: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { resolvedTheme } = useTheme()

  useEffect(() => {
    const element = canvas.current
    if (!element) return
    let cancelled = false
    let chart: Chart<ChartType, number[], string> | undefined
    const dark = resolvedTheme !== 'light'
    const ink = dark ? '#878d8f' : '#475569'
    const grid = dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(15, 23, 42, 0.06)'
    const primaryColor = dark ? '#e5e7eb' : '#111315'
    const palette = dark ? DARK_PALETTE : LIGHT_PALETTE

    const colors =
      varied || type === 'pie'
        ? labels.map((label, i) => {
            if (/^(已投递|投递成功)$/.test(label)) return '#10b981'
            if (/已过滤/.test(label)) return dark ? '#a1a4a5' : '#64748b'
            if (/失败/.test(label)) return '#e11d48'
            return palette[i % palette.length]
          })
        : primaryColor

    void import('chart.js/auto')
      .then(({ default: ChartJS }) => {
        if (cancelled) return
        chart = new ChartJS<ChartType, number[], string>(element, {
          type,
          data: {
            labels,
            datasets: [
              {
                label: title || '',
                data,
                backgroundColor: type === 'line' ? (dark ? 'rgba(255,255,255,0.12)' : 'rgba(17,19,21,0.1)') : colors,
                borderColor: type === 'pie' ? (dark ? '#000000' : '#FFFFFF') : type === 'line' ? primaryColor : colors,
                borderWidth: type === 'line' ? 2 : type === 'pie' ? 2 : 0,
                borderRadius: type === 'bar' ? 6 : 0,
                fill: type === 'line',
                tension: type === 'line' ? 0.3 : 0,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 260 },
            plugins: {
              legend: {
                display: type === 'pie',
                position: 'bottom',
                labels: { color: ink, usePointStyle: true, padding: 14, font: { size: 11 } },
              },
              title: { display: false },
            },
            scales:
              type === 'pie'
                ? undefined
                : {
                    x: { grid: { display: false }, ticks: { autoSkip: true, maxRotation: 25, color: ink, font: { size: 11 } } },
                    y: { beginAtZero: true, grid: { color: grid }, ticks: { color: ink, font: { size: 11 } } },
                  },
          },
        })
      })
      .catch((error) => console.error('加载投递分析图表失败', error))

    return () => {
      cancelled = true
      chart?.destroy()
    }
  }, [type, labels, data, title, varied, resolvedTheme])

  if (!labels.length || data.every((v) => v === 0)) {
    return (
      <div className="flex h-60 w-full items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 text-xs text-muted-foreground">
        暂无统计数据
      </div>
    )
  }

  return (
    <div className="relative h-60 w-full">
      <canvas ref={canvas} aria-label={title || '岗位分析图表'} role="img" />
    </div>
  )
}
