import { forwardRef, useId } from 'react'
import { cn } from '../../lib/utils'

/**
 * Stitch Textarea — same visual treatment as Stitch Input, but for multi-line.
 */
const Textarea = forwardRef(function Textarea(
  { className, label, error, helperText, rows = 4, id, ...props },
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
      <textarea
        id={inputId}
        ref={ref}
        rows={rows}
        className={cn(
          'w-full bg-white text-on-surface px-3.5 py-3 rounded-xl',
          'border font-body-md text-body-md transition-all duration-200 resize-y',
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

export default Textarea
