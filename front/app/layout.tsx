import type { Metadata, Viewport } from 'next'
import { ThemeProvider } from 'next-themes'
import type { ReactNode } from 'react'
import { WorkspaceProvider } from '@/components/WorkspaceProvider'
import ContentArea from './components/ContentArea'
import './globals.css'

export const metadata: Metadata = {
  title: '一键投递 · AI 自动求职引擎',
  description: '实时 3D 空间交互的 AI 简历自动投递与岗位匹配引擎。',
  icons: { icon: '/getjobs-mark.svg' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#000000',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
          <WorkspaceProvider>
            <ContentArea>{children}</ContentArea>
          </WorkspaceProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
