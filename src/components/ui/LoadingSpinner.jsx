import { cn } from '../../lib/utils'
import { Loader2 } from 'lucide-react'

const LoadingSpinner = ({
  size = 'default',
  className,
  text,
}) => {
  const sizes = {
    sm: 'w-4 h-4',
    default: 'w-6 h-6',
    lg: 'w-8 h-8',
    xl: 'w-12 h-12',
  }

  return (
    <div className={cn('flex flex-col items-center justify-center', className)}>
      <Loader2 className={cn('animate-spin text-on-surface-variant', sizes[size])} strokeWidth={1.8} />
      {text && (
        <p className="mt-3 text-sm text-on-surface-variant">{text}</p>
      )}
    </div>
  )
}

export const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-background">
    <LoadingSpinner size="lg" />
  </div>
)

export default LoadingSpinner
