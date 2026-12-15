import { cn } from '../../lib/utils'
import { LogoMark } from '../brand/Logo'

/**
 * Two-column frame for sign-in, sign-up and password screens: the form on
 * the left, a photographic welcome panel on the right (hidden on small
 * screens, where the form gets the full width).
 */
export default function AuthShell({
  title,
  subtitle,
  children,
  wide = false,
  image = 'bg-hero-property',
  panelTitle = 'Find your next space. Feel at home.',
  panelBody = 'Listings with their own page, real enquiries and the numbers to prove it.',
}) {
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-white">
      <div className="max-w-content mx-auto px-5 sm:px-8 py-8 sm:py-12 lg:py-10 grid lg:grid-cols-2 gap-10 lg:gap-16 items-stretch">
        <div className="flex flex-col justify-center py-4 lg:py-10">
          <div className={cn('w-full mx-auto lg:mx-0', wide ? 'max-w-[560px]' : 'max-w-[420px]')}>
            <LogoMark size={44} className="mb-8" />
            <h1 className="text-[34px] sm:text-[40px] leading-[1.08] font-bold tracking-[-0.035em] text-on-surface">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-3 text-[16px] leading-relaxed text-on-surface-variant">{subtitle}</p>
            )}
            <div className="mt-8">{children}</div>
          </div>
        </div>

        <div className="hidden lg:block relative min-h-[640px] rounded-[36px] overflow-hidden bg-surface-container">
          <div className={cn('absolute inset-0 bg-cover bg-center', image)} aria-hidden />
          <div className="absolute inset-x-5 bottom-5 rounded-[28px] glass-dark p-7 text-white">
            <LogoMark size={40} tone="light" />
            <p className="mt-5 text-[28px] leading-[1.1] font-bold tracking-[-0.03em]">{panelTitle}</p>
            <p className="mt-2 text-[15px] leading-relaxed text-white/70">{panelBody}</p>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Shared field styling for the auth forms. */
export const authInput = (hasError) =>
  cn(
    'w-full h-12 px-4 bg-surface-container-low border rounded-xl text-[16px] text-on-surface placeholder:text-ink-faint',
    'focus:outline-none focus:bg-white transition-all',
    hasError
      ? 'border-error focus:border-error'
      : 'border-transparent hover:border-outline-variant focus:border-secondary'
  )

export const authLabel = 'text-[13px] font-medium text-on-surface'

export const authPrimaryButton =
  'w-full h-12 inline-flex items-center justify-center gap-2 rounded-full bg-primary text-on-primary text-[15px] font-medium hover:bg-black active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-all'

export const authSecondaryButton =
  'w-full h-12 inline-flex items-center justify-center rounded-full bg-surface-container-low text-on-surface text-[15px] font-medium hover:bg-surface-container transition-colors'
