/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          900: '#1b3a2b',
          800: '#245239',
          700: '#2d6a48',
          600: '#368257',
          500: '#4a9c6d',
          400: '#6bb389',
          300: '#8fc9a6',
          200: '#b6dec5',
          100: '#dcefe3',
          50: '#f0f8f3',
        },
      },
    },
  },
  plugins: [],
};
