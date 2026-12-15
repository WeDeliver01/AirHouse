import { cn } from '../../lib/utils'

/**
 * Card: the primary surface for listings, dashboards and data modules.
 * White, large radius, hairline edge and a soft resting shadow. `elevated`
 * lifts it further.
 */
export default function Card({
  className,
  children,
  elevated = false,
  padding = 'md',
  as: Tag = 'div',
  ...props
}) {
  const padMap = {
    none: '',
    sm: 'p-sm',
    md: 'p-md',
    lg: 'p-lg',
  }
  return (
    <Tag
      className={cn(
        'bg-surface border border-black/[0.05] rounded-3xl shadow-card',
        padMap[padding] ?? padMap.md,
        elevated && 'shadow-card-hover',
        className,
      )}
      {...props}
    >
      {children}
    </Tag>
  )
}

export function CardHeader({ className, children, ...props }) {
  return (
    <div className={cn('mb-md', className)} {...props}>
      {children}
    </div>
  )
}

export function CardTitle({ className, children, ...props }) {
  return (
    <h3
      className={cn('text-[19px] leading-7 font-semibold tracking-[-0.02em] text-on-surface', className)}
      {...props}
    >
      {children}
    </h3>
  )
}

export function CardDescription({ className, children, ...props }) {
  return (
    <p
      className={cn('font-body-sm text-body-sm text-on-surface-variant mt-xs', className)}
      {...props}
    >
      {children}
    </p>
  )
}

export function CardContent({ className, children, ...props }) {
  return (
    <div className={cn('font-body-md text-body-md text-on-surface', className)} {...props}>
      {children}
    </div>
  )
}

export function CardFooter({ className, children, ...props }) {
  return (
    <div
      className={cn('mt-md pt-md border-t border-outline-variant/70', className)}
      {...props}
    >
      {children}
    </div>
  )
}
