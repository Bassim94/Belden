import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}', '../../packages/ui-web/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#2f6fe0',
          600: '#1d5fd6',
          700: '#1848a8',
          800: '#15397f',
          900: '#112d63',
        },
      },
    },
  },
  plugins: [],
};

export default config;
