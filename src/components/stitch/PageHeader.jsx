import { cn } from '../../lib/utils'

/**
 * Stitch PageHeader — sits at the top of a content area to anchor the page.
 * `eyebrow` (label-md), `title` (headline-lg), `description` (body-md).
 * `actions` slot lives on the right on desktop, stacks below on mobile.
 */
export default function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
  children,
  ...props
}) {
  return (
    <div
      className={cn(
        'flex flex-col md:flex-row md:items-end md:justify-between gap-md',
        className,
      )}
      {...props}
    >
      <div className="min-w-0">
        {eyebrow && (
          <div className="text-[13px] font-semibold text-secondary mb-1.5">
            {eyebrow}
          </div>
        )}
        {title && (
          <h1 className="text-[30px] sm:text-[34px] leading-[1.1] font-bold tracking-[-0.03em] text-on-surface">{title}</h1>
        )}
        {description && (
          <p className="text-[16px] leading-relaxed text-on-surface-variant mt-2 max-w-2xl">
            {description}
          </p>
        )}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-sm">{actions}</div>}
    </div>
  )
}
