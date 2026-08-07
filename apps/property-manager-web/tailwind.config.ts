import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}', '../../packages/ui-web/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef6ff',
          600: '#1d5fd6',
          700: '#1848a8',
        },
      },
    },
  },
  plugins: [],
};

export default config;
