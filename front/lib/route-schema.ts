/**
 * Strongly-typed REA Route & Channel Chameleon Schema
 * Drives per-route CSS custom properties (--route-*) and consistent metadata across the workspace.
 */
export interface RouteThemeSpec {
  id: string
  pathPrefix: string
  code: string
  label: string
  /** High-contrast accent token verified >= 4.5:1 against #000000 */
  accent: string
  accentSoft: string
  accentBorder: string
  btnBg: string
  btnText: string
  btnHoverBg: string
  btnHoverText: string
}

export const ROUTE_THEMES: readonly RouteThemeSpec[] = [
  {
    id: 'command',
    pathPrefix: '/',
    code: '00 / COMMAND DECK',
    label: '指挥台',
    accent: '#f0f0f0',
    accentSoft: 'rgba(255, 255, 255, 0.08)',
    accentBorder: 'rgba(255, 255, 255, 0.22)',
    btnBg: 'rgba(255, 255, 255, 0.1)',
    btnText: '#ffffff',
    btnHoverBg: '#f0f1fa',
    btnHoverText: '#000000',
  },
  {
    id: 'boss',
    pathPrefix: '/boss',
    code: '01 / BOSS ZHIPIN',
    label: 'BOSS 直聘',
    accent: '#64e1ce',
    accentSoft: 'rgba(100, 225, 206, 0.12)',
    accentBorder: 'rgba(100, 225, 206, 0.34)',
    btnBg: 'rgba(100, 225, 206, 0.12)',
    btnText: '#f0f1fa',
    btnHoverBg: '#64e1ce',
    btnHoverText: '#0a0b0d',
  },
  {
    id: 'liepin',
    pathPrefix: '/liepin',
    code: '02 / LIEPIN',
    label: '猎聘',
    accent: '#f5c469',
    accentSoft: 'rgba(245, 196, 105, 0.12)',
    accentBorder: 'rgba(245, 196, 105, 0.34)',
    btnBg: 'rgba(245, 196, 105, 0.12)',
    btnText: '#f0f1fa',
    btnHoverBg: '#f5c469',
    btnHoverText: '#0a0b0d',
  },
  {
    id: '51job',
    pathPrefix: '/51job',
    code: '03 / 51JOB',
    label: '前程无忧',
    accent: '#d6d9dc',
    accentSoft: 'rgba(214, 217, 220, 0.1)',
    accentBorder: 'rgba(214, 217, 220, 0.28)',
    btnBg: 'rgba(255, 255, 255, 0.09)',
    btnText: '#ffffff',
    btnHoverBg: '#f0f1fa',
    btnHoverText: '#000000',
  },
  {
    id: 'zhilian',
    pathPrefix: '/zhilian',
    code: '04 / ZHILIAN',
    label: '智联招聘',
    accent: '#cbd5e1',
    accentSoft: 'rgba(203, 213, 225, 0.1)',
    accentBorder: 'rgba(203, 213, 225, 0.28)',
    btnBg: 'rgba(255, 255, 255, 0.09)',
    btnText: '#ffffff',
    btnHoverBg: '#f0f1fa',
    btnHoverText: '#000000',
  },
  {
    id: 'ai-config',
    pathPrefix: '/ai-config',
    code: '05 / AI STUDIO',
    label: 'AI 大脑',
    accent: '#e2e8f0',
    accentSoft: 'rgba(226, 232, 240, 0.11)',
    accentBorder: 'rgba(226, 232, 240, 0.3)',
    btnBg: 'rgba(255, 255, 255, 0.1)',
    btnText: '#ffffff',
    btnHoverBg: '#f0f1fa',
    btnHoverText: '#000000',
  },
  {
    id: 'analytics',
    pathPrefix: '/analytics',
    code: '06 / ANALYTICS',
    label: '投递分析',
    accent: '#34d399',
    accentSoft: 'rgba(52, 211, 153, 0.12)',
    accentBorder: 'rgba(52, 211, 153, 0.34)',
    btnBg: 'rgba(52, 211, 153, 0.12)',
    btnText: '#f0f1fa',
    btnHoverBg: '#34d399',
    btnHoverText: '#0a0b0d',
  },
  {
    id: 'env-config',
    pathPrefix: '/env-config',
    code: '07 / RUNTIME ENV',
    label: '模型与环境',
    accent: '#d6d9dc',
    accentSoft: 'rgba(214, 217, 220, 0.1)',
    accentBorder: 'rgba(214, 217, 220, 0.28)',
    btnBg: 'rgba(255, 255, 255, 0.09)',
    btnText: '#ffffff',
    btnHoverBg: '#f0f1fa',
    btnHoverText: '#000000',
  },
] as const

export function resolveRouteTheme(pathname: string | null | undefined): RouteThemeSpec {
  const clean = (pathname || '/').replace(/\/$/, '') || '/'
  if (clean === '/') return ROUTE_THEMES[0]
  const match = ROUTE_THEMES.find(
    (item) => item.pathPrefix !== '/' && (clean === item.pathPrefix || clean.startsWith(`${item.pathPrefix}/`))
  )
  return match ?? ROUTE_THEMES[0]
}

export function routeThemeToCssVars(theme: RouteThemeSpec): Record<string, string> {
  return {
    '--route-accent': theme.accent,
    '--route-accent-soft': theme.accentSoft,
    '--route-accent-border': theme.accentBorder,
    '--project-details-highlight': theme.accent,
    '--project-details-btn-bg': theme.btnBg,
    '--project-details-btn-text': theme.btnText,
    '--project-details-btn-bg-hover': theme.btnHoverBg,
    '--project-details-btn-text-hover': theme.btnHoverText,
  }
}
