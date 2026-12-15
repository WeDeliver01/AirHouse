/** @type {import('tailwindcss').Config} */

/*
 * AirHouse design system, v2.
 *
 * Monochrome ink-on-white foundation with a single blue accent, soft
 * neutral surfaces, generous radii and quiet elevation. The M3-style token
 * names from the previous (Stitch) system are kept so every page picks up
 * the new look without per-page class changes:
 *
 *   primary   -> ink (#1d1d1f): main buttons, emphasis, active states
 *   secondary -> blue (#0071e3): accent, links, call-to-action highlights
 *   tertiary  -> amber: ratings, "featured" and attention tags
 */

const SANS = [
  '-apple-system',
  'BlinkMacSystemFont',
  '"SF Pro Display"',
  '"SF Pro Text"',
  'Inter',
  '"Helvetica Neue"',
  'Helvetica',
  'Arial',
  'system-ui',
  'sans-serif',
]

const MONO = ['"SF Mono"', 'ui-monospace', 'Menlo', 'Consolas', 'monospace']

// Apple-style neutral ramp. Replaces Tailwind's blue-tinted `gray` so the
// many legacy `text-gray-*` / `bg-gray-*` classes sit on the same neutrals.
const NEUTRAL = {
  50: '#fafafa',
  100: '#f5f5f7',
  200: '#e8e8ed',
  300: '#d2d2d7',
  400: '#aeaeb2',
  500: '#86868b',
  600: '#6e6e73',
  700: '#48484a',
  800: '#2c2c2e',
  900: '#1d1d1f',
  950: '#111112',
}

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        gray: NEUTRAL,
        ink: {
          DEFAULT: '#1d1d1f',
          soft: '#424245',
          muted: '#6e6e73',
          faint: '#86868b',
        },
        blue: {
          50: '#eef5fe',
          100: '#dcebfd',
          200: '#b9d6fb',
          300: '#86b8f6',
          400: '#4a95ef',
          500: '#0a84ff',
          600: '#0071e3',
          700: '#0058b0',
          800: '#004286',
          900: '#002e5e',
        },

        // Surfaces
        'surface': '#ffffff',
        'surface-dim': '#e8e8ed',
        'surface-bright': '#ffffff',
        'surface-container-lowest': '#ffffff',
        'surface-container-low': '#f5f5f7',
        'surface-container': '#efeff2',
        'surface-container-high': '#e8e8ed',
        'surface-container-highest': '#dedee3',
        'surface-variant': '#f0f0f3',
        'surface-tint': '#1d1d1f',
        'inverse-surface': '#1d1d1f',
        'inverse-on-surface': '#f5f5f7',

        // Text on surfaces / background
        'on-surface': '#1d1d1f',
        'on-surface-variant': '#6e6e73',
        'background': '#f5f5f7',
        'on-background': '#1d1d1f',

        // Hairlines
        'outline': '#aeaeb2',
        'outline-variant': '#e3e3e8',

        // Primary: ink
        'on-primary': '#ffffff',
        'primary-container': '#ececf0',
        'on-primary-container': '#1d1d1f',
        'inverse-primary': '#86b8f6',
        'primary-fixed': '#ececf0',
        'primary-fixed-dim': '#dcdce2',
        'on-primary-fixed': '#1d1d1f',
        'on-primary-fixed-variant': '#424245',

        // Secondary: blue accent
        'secondary': '#0071e3',
        'on-secondary': '#ffffff',
        'secondary-container': '#e8f2fe',
        'on-secondary-container': '#0058b0',
        'secondary-fixed': '#e8f2fe',
        'secondary-fixed-dim': '#c5dcf7',
        'on-secondary-fixed': '#002e5e',
        'on-secondary-fixed-variant': '#0058b0',

        // Tertiary: amber
        'tertiary': '#c27803',
        'on-tertiary': '#ffffff',
        'tertiary-container': '#fff5e0',
        'on-tertiary-container': '#6b4300',
        'tertiary-fixed': '#fff5e0',
        'tertiary-fixed-dim': '#f6dca6',
        'on-tertiary-fixed': '#3d2600',
        'on-tertiary-fixed-variant': '#8a5600',

        // Error
        'error': '#d70015',
        'on-error': '#ffffff',
        'error-container': '#ffeced',
        'on-error-container': '#a1000f',

        // Legacy aliases (kept for back-compat)
        bg: '#f5f5f7',
        card: '#ffffff',
        border: '#e3e3e8',

        'text-primary': '#1d1d1f',
        'text-secondary': '#6e6e73',

        primary: {
          DEFAULT: '#1d1d1f',
          soft: '#f0f0f3',
          dark: '#000000',
        },
        accent: {
          DEFAULT: '#0071e3',
          soft: '#e8f2fe',
        },
        success: {
          DEFAULT: '#1f8a3d',
          soft: '#e7f6ec',
        },
        warning: {
          DEFAULT: '#b25e00',
          soft: '#fff4e3',
        },
        danger: {
          DEFAULT: '#d70015',
          soft: '#ffeced',
        },
        airhouse: NEUTRAL,
      },
      fontFamily: {
        sans: SANS,
        display: SANS,
        mono: MONO,
        'headline-xl': SANS,
        'headline-lg': SANS,
        'headline-md': SANS,
        'body-lg':     SANS,
        'body-md':     SANS,
        'body-sm':     SANS,
        'label-lg':    SANS,
        'label-md':    SANS,
        'data-mono':   SANS,
      },
      fontSize: {
        // Marketing display scale
        'display-2xl': ['88px', { lineHeight: '0.98', letterSpacing: '-0.045em', fontWeight: '700' }],
        'display-xl':  ['72px', { lineHeight: '1.0', letterSpacing: '-0.04em', fontWeight: '700' }],
        'display-lg':  ['56px', { lineHeight: '1.04', letterSpacing: '-0.035em', fontWeight: '700' }],
        'display-md':  ['44px', { lineHeight: '1.08', letterSpacing: '-0.03em', fontWeight: '700' }],
        'display-sm':  ['34px', { lineHeight: '1.12', letterSpacing: '-0.025em', fontWeight: '700' }],

        // Product scale (token names kept from the previous system)
        'headline-xl': ['40px', { lineHeight: '44px', letterSpacing: '-0.03em', fontWeight: '700' }],
        'headline-lg': ['30px', { lineHeight: '36px', letterSpacing: '-0.025em', fontWeight: '650' }],
        'headline-md': ['21px', { lineHeight: '28px', letterSpacing: '-0.018em', fontWeight: '600' }],
        'body-lg':     ['18px', { lineHeight: '28px', letterSpacing: '-0.012em', fontWeight: '400' }],
        'body-md':     ['15px', { lineHeight: '24px', letterSpacing: '-0.006em', fontWeight: '400' }],
        'body-sm':     ['14px', { lineHeight: '20px', letterSpacing: '-0.004em', fontWeight: '400' }],
        'label-lg':    ['14px', { lineHeight: '20px', letterSpacing: '-0.006em', fontWeight: '500' }],
        'label-md':    ['12px', { lineHeight: '16px', letterSpacing: '0.01em', fontWeight: '500' }],
        'data-mono':   ['14px', { lineHeight: '20px', fontWeight: '500' }],
      },
      spacing: {
        base:   '8px',
        xs:     '4px',
        sm:     '12px',
        md:     '24px',
        lg:     '48px',
        xl:     '80px',
        gutter: '24px',
        margin: '32px',
      },
      borderRadius: {
        sm:      '6px',
        DEFAULT: '10px',
        md:      '10px',
        lg:      '12px',
        xl:      '16px',
        '2xl':   '20px',
        '3xl':   '28px',
        '4xl':   '36px',
        full:    '9999px',

        // Legacy aliases
        'card':    '20px',
        'card-lg': '22px',
        'button':  '9999px',
        'badge':   '9999px',
      },
      boxShadow: {
        'xs':         '0 1px 2px rgba(0, 0, 0, 0.04)',
        'sm':         '0 1px 2px rgba(0, 0, 0, 0.04), 0 1px 3px rgba(0, 0, 0, 0.04)',
        DEFAULT:      '0 1px 2px rgba(0, 0, 0, 0.04), 0 2px 8px rgba(0, 0, 0, 0.05)',
        'md':         '0 2px 4px rgba(0, 0, 0, 0.04), 0 8px 20px rgba(0, 0, 0, 0.06)',
        'lg':         '0 4px 8px rgba(0, 0, 0, 0.04), 0 16px 40px rgba(0, 0, 0, 0.08)',
        'xl':         '0 8px 16px rgba(0, 0, 0, 0.05), 0 24px 60px rgba(0, 0, 0, 0.10)',
        '2xl':        '0 12px 24px rgba(0, 0, 0, 0.06), 0 40px 90px rgba(0, 0, 0, 0.16)',
        'card':       '0 1px 2px rgba(0, 0, 0, 0.04), 0 2px 8px rgba(0, 0, 0, 0.04)',
        'card-hover': '0 4px 8px rgba(0, 0, 0, 0.04), 0 16px 40px rgba(0, 0, 0, 0.08)',
        'ambient':    '0 1px 2px rgba(0, 0, 0, 0.04), 0 8px 28px rgba(0, 0, 0, 0.06)',
        'ring':       '0 0 0 4px rgba(0, 113, 227, 0.16)',
      },
      transitionTimingFunction: {
        'apple': 'cubic-bezier(0.25, 0.1, 0.25, 1)',
        'spring': 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      maxWidth: {
        'content': '1200px',
      },
    },
  },
  plugins: [],
}
