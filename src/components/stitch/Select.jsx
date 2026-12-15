import { forwardRef, useId } from 'react'
import { cn } from '../../lib/utils'

/**
 * Stitch Select — wraps the native <select> with the Stitch field skin.
 * Pass `options` ([{ value, label }]) or render <option> children directly.
 */
const Select = forwardRef(function Select(
  {
    className,
    label,
    error,
    helperText,
    placeholder,
    options,
    children,
    id,
    ...props
  },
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
      <div className="relative">
        <select
          id={inputId}
          ref={ref}
          className={cn(
            'w-full h-11 appearance-none bg-white text-on-surface cursor-pointer',
            'px-3.5 rounded-xl border font-body-md text-body-md transition-all duration-200',
            'focus:outline-none',
            error
              ? 'border-error focus:border-error'
              : 'border-outline-variant hover:border-outline focus:border-secondary',
            className,
          )}
          {...props}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options
            ? options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))
            : children}
        </select>
      </div>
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

export default Select
