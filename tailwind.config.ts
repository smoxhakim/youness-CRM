import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/app/**/*.{ts,tsx}',
    './src/components/**/*.{ts,tsx}'
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#1e3a8a'
        }
      },
      spacing: {
        // Minimum comfortable touch target (Apple HIG / Material both land ~44-48px)
        touch: '2.75rem',
        // Height of the employee bottom nav; used as bottom padding on scrollable pages
        nav: '4rem'
      },
      minHeight: {
        touch: '2.75rem'
      },
      minWidth: {
        touch: '2.75rem'
      }
    }
  },
  plugins: []
};

export default config;
