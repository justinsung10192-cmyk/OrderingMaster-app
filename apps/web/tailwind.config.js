/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#2563eb',
        brand: {
          DEFAULT: '#f97316',
          dark: '#c2410c',
        },
      },
    },
  },
  plugins: [],
};
