import { cn } from '../../lib/utils'
import Button from './Button'

const EmptyState = ({
  icon: Icon,
  title,
  description,
  action,
  actionLabel,
  className,
}) => {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center py-16 px-4 text-center',
        className
      )}
    >
      {Icon && (
        <div className="w-16 h-16 rounded-[20px] bg-white shadow-card border border-black/[0.04] flex items-center justify-center mb-5">
          <Icon className="w-7 h-7 text-on-surface" strokeWidth={1.6} />
        </div>
      )}
      {title && (
        <h3 className="text-[19px] font-semibold tracking-[-0.02em] text-on-surface mb-1.5">
          {title}
        </h3>
      )}
      {description && (
        <p className="text-[15px] leading-relaxed text-on-surface-variant max-w-sm mb-5">
          {description}
        </p>
      )}
      {action && actionLabel && (
        <Button onClick={action} variant="primary">
          {actionLabel}
        </Button>
      )}
    </div>
  )
}

export default EmptyState
