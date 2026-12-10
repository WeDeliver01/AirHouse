import { forwardRef, useId } from 'react'
import { cn } from '../../lib/utils'

const Select = forwardRef(({
  id,
  className,
  label,
  error,
  helperText,
  options = [],
  placeholder = 'Select an option',
  children,
  ...props
}, ref) => {
  // Associate the label with the control so screen readers announce it
  // and so it can be found by its accessible name.
  const reactId = useId()
  const controlId = id || reactId
  return (
    <div className="w-full">
      {label && (
        <label htmlFor={controlId} className="label">
          {label}
        </label>
      )}
      <div className="relative">
        <select
        id={controlId}
          ref={ref}
          className={cn(
            'w-full h-11 px-4 rounded-xl border border-outline-variant text-sm bg-white text-on-surface',
            'hover:border-outline focus:outline-none focus:border-secondary',
            'appearance-none cursor-pointer',
            'transition-all duration-200',
            error && 'border-danger focus:border-danger',
            className
          )}
          style={{ WebkitAppearance: 'none', MozAppearance: 'none' }}
          {...props}
        >
          {children ? (
            children
          ) : (
            <>
              <option value="" disabled>
                {placeholder}
              </option>
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </>
          )}
        </select>
      </div>
      {(error || helperText) && (
        <p className={cn(
          'mt-1.5 text-xs',
          error ? 'text-danger' : 'text-on-surface-variant'
        )}>
          {error || helperText}
        </p>
      )}
    </div>
  )
})

Select.displayName = 'Select'

export default Select
