/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      // Where pages start: under the header bar, or higher on a tablet without one (App.tsx)
      spacing: { app: 'var(--app-top)' },
      colors: {
        // Wand Digital brand (shop.wanddigital.com); day-to-day UI uses Tailwind `sky`
        brand: {
          DEFAULT: '#00adef',
          dark: '#0088bd',
          light: '#8ed9f8',
          navy: '#002f5e',
          // Buttons that save or finish something. The cyan above is too light for white text (2.55:1)
          action: '#1f78b8',
          'action-dark': '#1b6ca6',
        },
        // Store level color, the same scale as Studio's (tailwind.config.js there)
        wand: {
          magenta: {
            50: '#fdf4fd',
            100: '#fbe8fb',
            200: '#f7d1f7',
            300: '#f3aaf3',
            400: '#eb74eb',
            500: '#de38de',
            600: '#c820c8',
            700: '#a518a5',
            800: '#851485',
            900: '#6b116b',
          },
        },
        // WAND custom scales (2026-12-12), listed in docs/build-guide.md → Color → Custom scales.
        // Category colors for dayparts; each one is reserved for the job the guide gives it.
        coffee: { // Breakfast
          50: '#f8f4f0',
          100: '#f1e8df',
          200: '#e2d1bf',
          300: '#ddbe9c',
          400: '#c69466',
          500: '#8b5a2b',
          600: '#7a4e25',
          700: '#6b4423',
          800: '#57391f',
          900: '#45301c',
        },
        olive: { // Brunch
          50: '#f7f7ee',
          100: '#f1f0e0',
          200: '#e3e1c0',
          300: '#dad79a',
          400: '#b5b25a',
          500: '#7c7a2e',
          600: '#6b6926',
          700: '#5c5a1f',
          800: '#4a4819',
          900: '#3b3a15',
        },
        terracotta: { // reserved for the next standard daypart
          50: '#fcf4f0',
          100: '#f8e9e1',
          200: '#ebc8b6',
          300: '#f0b89d',
          400: '#d9774c',
          500: '#b4532a',
          600: '#a34a25',
          700: '#8f3f1f',
          800: '#7a3a1f',
          900: '#5e2c18',
        },
        gray: {
          750: '#2d3748',
          850: '#1a202e',
        },
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};