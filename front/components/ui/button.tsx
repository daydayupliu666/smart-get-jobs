'use client'

import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { ArrowRight } from 'lucide-react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

/**
 * REA Kinetic Displacement Pill × Resend Monochrome Surface:
 * - Full pill (--radius-pill: 6.25em) with GPU-only transform/opacity hover displacement
 * - All :hover transitions wrapped in @media (hover: hover) in globals.css
 * - >= 44px touch height on mobile viewports for WCAG / REA compliance
 */
const buttonVariants = cva(
  [
    'group relative inline-flex items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-full font-medium',
    'transition-[transform,opacity,background-color,border-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.4,0,0.1,1)]',
    'active:scale-[0.97]',
    'disabled:pointer-events-none disabled:opacity-40',
    '[&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  ].join(' '),
  {
    variants: {
      variant: {
        // Resend smoked-glass -> glowing solid inversion + REA kinetic dot/arrow displacement
        default: 'resend-btn-primary rea-kinetic-pill font-semibold',
        // High-contrast dark pill for REA #f0f1fa light field sections
        solidDark:
          'rea-kinetic-pill border border-[#0a0b0d] bg-[#0a0b0d] text-[#f0f1fa] font-semibold [@media(hover:hover)]:hover:bg-[#2b2e3a] [@media(hover:hover)]:hover:border-[#2b2e3a]',
        // Subtle monochrome architectural outline
        outline:
          'border border-white/[0.14] bg-white/[0.03] text-[#e4e6ef] [@media(hover:hover)]:hover:border-white/[0.3] [@media(hover:hover)]:hover:bg-white/[0.08] [@media(hover:hover)]:hover:text-white',
        secondary:
          'border border-white/[0.09] bg-[#141517] text-[#e5e7eb] [@media(hover:hover)]:hover:bg-[#1c1e22] [@media(hover:hover)]:hover:text-white',
        destructive:
          'border border-rose-500/45 bg-rose-500/15 text-rose-100 [@media(hover:hover)]:hover:bg-rose-500 [@media(hover:hover)]:hover:text-white [@media(hover:hover)]:hover:shadow-[0_0_24px_-4px_rgba(244,63,94,0.6)]',
        success:
          'border border-emerald-500/45 bg-emerald-500/15 text-emerald-100 font-semibold [@media(hover:hover)]:hover:bg-emerald-400 [@media(hover:hover)]:hover:text-black',
        // Resend secondary CTA: clean transparent text -> crisp white
        ghost:
          'border border-transparent bg-transparent text-[#a1a4a5] [@media(hover:hover)]:hover:text-white',
        link: 'text-[#e4e6ef] underline-offset-4 [@media(hover:hover)]:hover:text-white [@media(hover:hover)]:hover:underline rounded-md',
      },
      size: {
        default: 'min-h-[44px] px-5 text-sm',
        sm: 'min-h-[44px] sm:min-h-[36px] px-4 text-[13px]',
        lg: 'min-h-[48px] px-6 text-[15px]',
        icon: 'h-11 w-11 sm:h-10 sm:w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  /** Enables REA status-dot <-> sliding-arrow kinetic displacement inside pill */
  kinetic?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, kinetic, children, ...props }, ref) => {
    const showKineticChrome = kinetic ?? (variant === undefined || variant === 'default' || variant === 'solidDark')
    const hasIconChild = React.Children.toArray(children).some((child) => React.isValidElement(child))

    if (asChild) {
      return (
        <Slot className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props}>
          {children}
        </Slot>
      )
    }

    return (
      <button className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props}>
        {showKineticChrome ? (
          <span className="relative z-10 inline-flex items-center gap-2.5">
            {!hasIconChild && <span aria-hidden="true" className="rea-pill-dot shrink-0" />}
            <span className="rea-pill-label inline-flex items-center gap-2">{children}</span>
            <ArrowRight aria-hidden="true" className="rea-pill-arrow h-3.5 w-3.5 shrink-0" />
          </span>
        ) : (
          <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
        )}
      </button>
    )
  }
)
Button.displayName = 'Button'

export { Button, buttonVariants }
