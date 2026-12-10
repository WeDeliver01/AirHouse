import { cn } from '../../lib/utils'
import Icon from './Icon'

/**
 * Stitch EmptyState — used inside cards/tables when there is no data yet.
 * Centered icon (in a tonal tile), short headline, supporting text, optional CTA.
 */
export default function EmptyState({
  icon = 'inbox',
  title,
  description,
  action,
  className,
  ...props
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center px-md py-lg',
        className,
      )}
      {...props}
    >
      <span className="w-14 h-14 rounded-[18px] bg-white shadow-card border border-black/[0.04] text-on-surface inline-flex items-center justify-center mb-md">
        <Icon name={icon} size={26} />
      </span>
      {title && (
        <h3 className="text-[19px] leading-7 font-semibold tracking-[-0.02em] text-on-surface">{title}</h3>
      )}
      {description && (
        <p className="font-body-md text-body-md text-on-surface-variant mt-xs max-w-md">
          {description}
        </p>
      )}
      {action && <div className="mt-md">{action}</div>}
    </div>
  )
}
