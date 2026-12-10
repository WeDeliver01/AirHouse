import { forwardRef } from 'react'
import { cn } from '../../lib/utils'
import Icon from './Icon'

const VARIANTS = {
  primary:
    'bg-primary text-on-primary hover:bg-black shadow-sm disabled:bg-surface-container-high disabled:text-on-surface-variant disabled:shadow-none',
  secondary:
    'bg-white text-on-surface border border-black/[0.08] shadow-xs hover:bg-surface-container-low disabled:text-on-surface-variant',
  accent:
    'bg-secondary text-on-secondary hover:bg-blue-700 shadow-sm disabled:bg-surface-container-high disabled:text-on-surface-variant disabled:shadow-none',
  ghost:
    'bg-transparent text-on-surface hover:bg-surface-container-low active:bg-surface-container disabled:text-on-surface-variant',
  destructive:
    'bg-error text-on-error hover:opacity-90 disabled:bg-surface-container-high disabled:text-on-surface-variant',
}

const SIZES = {
  sm: 'h-8 px-3.5 text-[13px] font-medium',
  md: 'h-10 px-5 text-[14px] font-medium',
  lg: 'h-12 px-7 text-[15px] font-medium',
}

/**
 * Button: primary (ink) | secondary (white, hairline) | accent (blue) |
 * ghost | destructive. Pill shaped, with a subtle press-down scale.
 */
const Button = forwardRef(function Button(
  {
    className,
    variant = 'primary',
    size = 'md',
    icon,
    iconRight,
    disabled,
    children,
    type = 'button',
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full whitespace-nowrap tracking-[-0.01em]',
        'transition-all duration-200 ease-apple active:scale-[0.98] disabled:active:scale-100',
        'disabled:cursor-not-allowed',
        VARIANTS[variant] || VARIANTS.primary,
        SIZES[size] || SIZES.md,
        className,
      )}
      {...props}
    >
      {icon && <Icon name={icon} size={18} />}
      {children}
      {iconRight && <Icon name={iconRight} size={18} />}
    </button>
  )
})

export default Button
