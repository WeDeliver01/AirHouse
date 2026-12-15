import { forwardRef, useId } from 'react'
import { cn } from '../../lib/utils'

/**
 * Stitch Input — high-trust text field. Always-visible label above the field
 * (label-md), 1px outline that thickens to primary on focus, sharp 4px corners.
 * Wrapper around the native <input> element so existing form code keeps working.
 */
const Input = forwardRef(function Input(
  { className, label, error, helperText, id, type = 'text', ...props },
  ref,
) {
  const reactId = useId()
  const inputId = id || reactId
  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-[13px] font-medium tracking-[-0.005em] text-on-surface mb-1.5"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        ref={ref}
        type={type}
        className={cn(
          'w-full h-11 bg-white text-on-surface px-3.5 rounded-xl',
          'border font-body-md text-body-md transition-all duration-200',
          'placeholder:text-ink-faint',
          'focus:outline-none',
          error
            ? 'border-error focus:border-error'
            : 'border-outline-variant hover:border-outline focus:border-secondary',
          className,
        )}
        {...props}
      />
      {(error || helperText) && (
        <p
          className={cn(
            'mt-xs font-body-sm text-body-sm',
            error ? 'text-error' : 'text-on-surface-variant',
          )}
        >
          {error || helperText}
        </p>
      )}
    </div>
  )
})

export default Input
