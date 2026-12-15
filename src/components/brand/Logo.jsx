import { cn } from '../../lib/utils'

/**
 * AirHouse mark: a house whose roofline is cut by a rising arrow.
 * Drawn as strokes in `currentColor` so it stays crisp at any size and
 * follows the surrounding text colour.
 */
export function LogoGlyph({ className, strokeWidth = 2.5, ...props }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M3.6 12.9 12 4.4l2.9 2.9" />
      <path d="M6.2 11v9.2h11.6v-9.9l2.6 2.6" />
      <path d="M7 19.4 19.8 5.6" />
      <path d="M16.4 4.9h3.9v3.9" />
    </svg>
  )
}

/** Rounded-square app-icon tile holding the glyph. */
export function LogoMark({ size = 32, tone = 'ink', className }) {
  const tones = {
    ink: 'bg-[#1d1d1f] text-white',
    light: 'bg-white text-[#1d1d1f]',
    glass: 'bg-white/15 text-white ring-1 ring-inset ring-white/25 backdrop-blur-md',
  }
  return (
    <span
      className={cn('inline-flex items-center justify-center flex-shrink-0', tones[tone] || tones.ink, className)}
      style={{ width: size, height: size, borderRadius: size * 0.27 }}
    >
      <LogoGlyph style={{ width: size * 0.62, height: size * 0.62 }} strokeWidth={2.4} />
    </span>
  )
}

/** Mark + wordmark lockup. */
export default function Logo({ size = 30, tone = 'ink', className, wordmarkClassName, subtitle }) {
  const onDark = tone === 'glass' || tone === 'light'
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={size} tone={tone} />
      <span className="leading-none">
        <span
          className={cn(
            'block font-semibold tracking-[-0.03em]',
            onDark ? 'text-white' : 'text-on-surface',
            wordmarkClassName,
          )}
          style={{ fontSize: Math.round(size * 0.6) }}
        >
          AirHouse
        </span>
        {subtitle && (
          <span className={cn('block mt-1 text-[11px] tracking-normal', onDark ? 'text-white/60' : 'text-on-surface-variant')}>
            {subtitle}
          </span>
        )}
      </span>
    </span>
  )
}
