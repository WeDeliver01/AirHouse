import { cn } from '../../lib/utils'
import Icon from './Icon'

/**
 * Chip: small pill for status, tags and filters. Soft tint of the status
 * colour with a darker text tone.
 */
const TONES = {
  neutral:   'bg-surface-container text-on-surface-variant',
  primary:   'bg-primary text-on-primary',
  secondary: 'bg-secondary-container text-on-secondary-container',
  tertiary:  'bg-tertiary-fixed text-on-tertiary-fixed-variant',
  success:   'bg-success-soft text-success',
  warning:   'bg-warning-soft text-warning',
  danger:    'bg-error-container text-on-error-container',
}

export default function Chip({
  children,
  tone = 'neutral',
  icon,
  onRemove,
  className,
  ...props
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] leading-4 font-medium',
        TONES[tone] || TONES.neutral,
        className,
      )}
      {...props}
    >
      {icon && <Icon name={icon} size={14} />}
      {children}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="inline-flex items-center justify-center hover:opacity-70"
          aria-label="Remove"
        >
          <Icon name="close" size={14} />
        </button>
      )}
    </span>
  )
}
