/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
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
