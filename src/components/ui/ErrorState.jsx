import { cn } from '../../lib/utils'
import Button from './Button'
import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react'

const ErrorState = ({
  title = 'Something went wrong',
  message = 'We couldn\'t load this page. Please try again.',
  onRetry,
  retryLabel = 'Try Again',
  icon: CustomIcon,
  variant = 'default',
  className,
}) => {
  const Icon = CustomIcon || (variant === 'network' ? WifiOff : AlertTriangle)

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center py-16 px-4 text-center',
        className
      )}
    >
      <div className={cn(
        'w-16 h-16 rounded-[20px] flex items-center justify-center mb-5',
        variant === 'network' ? 'bg-warning-soft' : 'bg-danger-soft'
      )}>
        <Icon className={cn(
          'w-7 h-7',
          variant === 'network' ? 'text-warning' : 'text-danger'
        )} />
      </div>
      <h3 className="text-[19px] font-semibold tracking-[-0.02em] text-on-surface mb-1.5">
        {title}
      </h3>
      <p className="text-[15px] leading-relaxed text-on-surface-variant max-w-sm mb-6">
        {message}
      </p>
      {onRetry && (
        <Button onClick={onRetry} variant="secondary" size="sm">
          <RefreshCw className="w-4 h-4" />
          {retryLabel}
        </Button>
      )}
    </div>
  )
}

export default ErrorState
