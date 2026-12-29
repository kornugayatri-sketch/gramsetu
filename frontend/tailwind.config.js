/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#eef4fb',
          100: '#d7e5f5',
          200: '#b0cbeb',
          600: '#1b4b82',
          700: '#133b6e',
          800: '#0f294a',
          900: '#091b33',
        },
        tealbrand: {
          50: '#ecfafa',
          100: '#cef2f2',
          200: '#9fe5e5',
          500: '#0f969c',
          600: '#0d7a7b',
          700: '#0a5f61',
          800: '#08484a',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Noto Sans Telugu"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 2px 14px -3px rgba(15, 41, 74, 0.08), 0 1px 4px -1px rgba(15, 41, 74, 0.05)',
        card: '0 4px 20px -4px rgba(15, 41, 74, 0.10)',
      },
    },
  },
  plugins: [],
};
