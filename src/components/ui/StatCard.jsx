import { cn } from '../../lib/utils'

const StatCard = ({ 
  label, 
  value, 
  className,
  trend,
  trendValue,
  icon: Icon,
  ...props 
}) => {
  return (
    <div
      className={cn('stat-card', className)}
      {...props}
    >
      <div className="relative z-10">
        {Icon && (
          <div className="w-10 h-10 rounded-full bg-surface-container-low flex items-center justify-center mb-4">
            <Icon className="w-5 h-5 text-on-surface" />
          </div>
        )}
        <p className="text-[13px] font-medium text-on-surface-variant mb-1">{label}</p>
        <p className="text-[32px] leading-tight font-semibold tracking-[-0.03em] text-on-surface tabular">{value}</p>
        {trend && (
          <p className={cn(
            'text-xs mt-2 font-medium',
            trend === 'up' ? 'text-success' : trend === 'down' ? 'text-danger' : 'text-text-secondary'
          )}>
            {trend === 'up' && '↑ '}
            {trend === 'down' && '↓ '}
            {trendValue}
          </p>
        )}
      </div>
    </div>
  )
}

export default StatCard
