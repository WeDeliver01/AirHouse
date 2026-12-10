import { cn } from '../../lib/utils'

export function Card({ className, children, hover = false, glass = false, ...props }) {
  return (
    <div
      className={cn(
        'bg-white border border-black/[0.05] rounded-3xl p-6 shadow-card transition-all duration-300 ease-apple',
        hover && 'hover:shadow-card-hover hover:-translate-y-0.5 cursor-pointer',
        glass && 'glass',
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export function CardHeader({ className, children, ...props }) {
  return (
    <div className={cn('mb-4', className)} {...props}>
      {children}
    </div>
  )
}

export function CardTitle({ className, children, ...props }) {
  return (
    <h3 className={cn('text-[17px] font-semibold tracking-[-0.015em] text-on-surface', className)} {...props}>
      {children}
    </h3>
  )
}

export function CardDescription({ className, children, ...props }) {
  return (
    <p className={cn('text-sm text-gray-500 mt-1', className)} {...props}>
      {children}
    </p>
  )
}

export function CardContent({ className, children, ...props }) {
  return (
    <div className={cn('', className)} {...props}>
      {children}
    </div>
  )
}

export function CardFooter({ className, children, ...props }) {
  return (
    <div className={cn('mt-5 pt-5 border-t border-outline-variant', className)} {...props}>
      {children}
    </div>
  )
}

export default Card
