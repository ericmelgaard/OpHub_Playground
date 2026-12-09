/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Wand Digital brand (shop.wanddigital.com); day-to-day UI uses Tailwind `sky`
        brand: {
          DEFAULT: '#00adef',
          dark: '#0088bd',
          light: '#8ed9f8',
          navy: '#002f5e',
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