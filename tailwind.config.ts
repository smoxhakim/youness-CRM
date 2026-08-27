import type { Config } from 'tailwindcss';

/**
 * Counter POS design system.
 *
 * Every colour is a CSS variable defined in globals.css, so one utility class
 * (`bg-panel`, `text-ink`) renders correctly in both themes. Hard-coded palette
 * classes like `bg-white` or `text-slate-900` must not come back: they only
 * work in one theme and are how a dark mode rots.
 *
 * The accent is deliberately two tokens. `accent` is a BACKGROUND, always
 * paired with `accent-ink`. `accent-text` is the accent used as text, which has
 * to darken in light mode: lime on white measures 1.24:1 contrast.
 */
const config: Config = {
  content: ['./src/app/**/*.{ts,tsx}', './src/components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // surfaces
        surface: 'var(--surface)',
        'surface-deep': 'var(--surface-deep)',
        panel: 'var(--panel)',
        'panel-2': 'var(--panel-2)',
        line: 'var(--line)',
        // text
        ink: 'var(--ink)',
        muted: 'var(--muted)',
        faint: 'var(--faint)',
        // accent
        accent: 'var(--accent)',
        'accent-ink': 'var(--accent-ink)',
        'accent-text': 'var(--accent-text)',
        // status
        amber: 'var(--amber)',
        'amber-text': 'var(--amber-text)',
        danger: 'var(--danger)',
        'danger-text': 'var(--danger-text)',
        'tint-ok': 'var(--tint-ok)',
        'tint-low': 'var(--tint-low)',
        'tint-out': 'var(--tint-out)',
        'tint-mut': 'var(--tint-mut)'
      },
      fontFamily: {
        sans: ['var(--font-archivo)', 'system-ui', 'sans-serif'],
        // Condensed: headings, labels, buttons. Always uppercase in this system.
        cond: ['var(--font-archivo-narrow)', 'var(--font-archivo)', 'system-ui', 'sans-serif']
      },
      borderRadius: {
        // Nearly square. This system is not bubbly.
        DEFAULT: '4px',
        md: '4px',
        lg: '4px',
        xl: '4px',
        '2xl': '6px'
      },
      spacing: {
        touch: '3rem', // 48px, above the 44px floor
        nav: '4rem'
      },
      minHeight: { touch: '3rem' },
      minWidth: { touch: '3rem' },
      boxShadow: {
        // Flat in dark, a hairline lift in light where borders alone are weak.
        card: 'var(--shadow)'
      }
    }
  },
  plugins: []
};

export default config;
