import { forwardRef } from 'react'
import { cn } from '../../lib/utils'
import { Loader2 } from 'lucide-react'

const Button = forwardRef(({
  className,
  variant = 'primary',
  size = 'default',
  isLoading = false,
  disabled,
  children,
  ...props
}, ref) => {
  const variants = {
    primary: 'btn-primary',
    secondary: 'btn-secondary',
    danger: 'btn-danger',
    accent: 'btn-accent',
    ghost: 'bg-transparent border-transparent hover:bg-surface-container-low',
    link: 'bg-transparent border-transparent text-secondary hover:underline p-0 h-auto',
  }

  const sizes = {
    sm: 'btn-sm',
    default: '',
    lg: 'btn-lg',
  }

  return (
    <button
      ref={ref}
      className={cn(
        'btn',
        variants[variant],
        sizes[size],
        isLoading && 'opacity-70 cursor-wait',
        className
      )}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading && (
        <Loader2 className="w-4 h-4 animate-spin" />
      )}
      {children}
    </button>
  )
})

Button.displayName = 'Button'

export default Button
