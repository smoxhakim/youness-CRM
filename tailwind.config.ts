import type { Config } from 'tailwindcss';

// TODO: tune theme (colors, spacing) for mobile-first touch targets
const config: Config = {
  content: [
    './src/app/**/*.{ts,tsx}',
    './src/components/**/*.{ts,tsx}'
  ],
  theme: {
    extend: {
      colors: {
        // TODO: brand palette
      }
    }
  },
  plugins: []
};

export default config;
