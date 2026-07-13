import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#1F2F4D',
          deep: '#16233B',
          soft: '#33456A',
        },
        cream: {
          DEFAULT: '#FAF6EF',
          dark: '#F1EADD',
        },
        ember: {
          DEFAULT: '#C65A2E',
          soft: '#D97B52',
        },
        ink: '#2A2A28',
      },
      fontFamily: {
        display: ['Georgia', '"Times New Roman"', 'serif'],
        body: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'Helvetica',
          'Arial',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};

export default config;
