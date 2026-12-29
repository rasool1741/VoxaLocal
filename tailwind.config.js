/** @type {import('tailwindcss').Config} */
// VoxaLocal design system - "Saffron & Tile" (زعفران و کاشی)
// All colors resolve from CSS variables in src/index.css so the dark ("شبستان")
// and light ("کاغذ") themes share the same component classes.
const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          950: v('ink-950'),
          900: v('ink-900'),
          850: v('ink-850'),
          800: v('ink-800'),
          700: v('ink-700'),
          600: v('ink-600'),
        },
        cream: {
          50: v('cream-50'),
          100: v('cream-100'),
          200: v('cream-200'),
          300: v('cream-300'),
          400: v('cream-400'),
          500: v('cream-500'),
          600: v('cream-600'),
        },
        // "saffron" is the primary accent. Legacy names used across the app
        // (cyan / amber) are aliased to it so every screen updates together.
        saffron: {
          50: v('saffron-100'),
          100: v('saffron-100'),
          200: v('saffron-200'),
          300: v('saffron-300'),
          400: v('saffron-400'),
          500: v('saffron-500'),
          600: v('saffron-600'),
          700: v('saffron-600'),
          800: v('saffron-600'),
          900: v('saffron-600'),
        },
        // "tile" is the turquoise secondary accent (legacy indigo / purple / blue / teal).
        tile: {
          50: v('tile-100'),
          100: v('tile-100'),
          200: v('tile-200'),
          300: v('tile-300'),
          400: v('tile-400'),
          500: v('tile-500'),
          600: v('tile-600'),
          700: v('tile-600'),
          800: v('tile-600'),
          900: v('tile-600'),
        },
        // "mint" = success (legacy emerald / green).
        mint: {
          50: v('mint-300'),
          100: v('mint-300'),
          200: v('mint-300'),
          300: v('mint-300'),
          400: v('mint-400'),
          500: v('mint-500'),
          600: v('mint-600'),
          700: v('mint-600'),
          800: v('mint-600'),
          900: v('mint-600'),
        },
        // "pomegranate" = error / destructive (legacy rose / red).
        pom: {
          50: v('pom-300'),
          100: v('pom-300'),
          200: v('pom-300'),
          300: v('pom-300'),
          400: v('pom-400'),
          500: v('pom-500'),
          600: v('pom-600'),
          700: v('pom-600'),
          800: v('pom-600'),
          900: v('pom-600'),
        },
        // Legacy family aliases -> new palette
        cyan: {
          50: v('saffron-100'), 100: v('saffron-100'), 200: v('saffron-200'), 300: v('saffron-300'),
          400: v('saffron-400'), 500: v('saffron-500'), 600: v('saffron-600'), 700: v('saffron-600'),
          800: v('saffron-600'), 900: v('saffron-600'), 950: v('saffron-600'),
        },
        amber: {
          50: v('saffron-100'), 100: v('saffron-100'), 200: v('saffron-200'), 300: v('saffron-300'),
          400: v('saffron-400'), 500: v('saffron-500'), 600: v('saffron-600'), 700: v('saffron-600'),
          800: v('saffron-600'), 900: v('saffron-600'), 950: v('saffron-600'),
        },
        indigo: {
          50: v('tile-100'), 100: v('tile-100'), 200: v('tile-200'), 300: v('tile-300'),
          400: v('tile-400'), 500: v('tile-500'), 600: v('tile-600'), 700: v('tile-600'),
          800: v('tile-600'), 900: v('tile-600'), 950: v('tile-600'),
        },
        purple: {
          50: v('tile-100'), 100: v('tile-100'), 200: v('tile-200'), 300: v('tile-300'),
          400: v('tile-400'), 500: v('tile-500'), 600: v('tile-600'), 700: v('tile-600'),
          800: v('tile-600'), 900: v('tile-600'), 950: v('tile-600'),
        },
        blue: {
          50: v('tile-100'), 100: v('tile-100'), 200: v('tile-200'), 300: v('tile-300'),
          400: v('tile-400'), 500: v('tile-500'), 600: v('tile-600'), 700: v('tile-600'),
          800: v('tile-600'), 900: v('tile-600'), 950: v('tile-600'),
        },
        teal: {
          50: v('tile-100'), 100: v('tile-100'), 200: v('tile-200'), 300: v('tile-300'),
          400: v('tile-400'), 500: v('tile-500'), 600: v('tile-600'), 700: v('tile-600'),
          800: v('tile-600'), 900: v('tile-600'), 950: v('tile-600'),
        },
        emerald: {
          50: v('mint-300'), 100: v('mint-300'), 200: v('mint-300'), 300: v('mint-300'),
          400: v('mint-400'), 500: v('mint-500'), 600: v('mint-600'), 700: v('mint-600'),
          800: v('mint-600'), 900: v('mint-600'), 950: v('mint-600'),
        },
        rose: {
          50: v('pom-300'), 100: v('pom-300'), 200: v('pom-300'), 300: v('pom-300'),
          400: v('pom-400'), 500: v('pom-500'), 600: v('pom-600'), 700: v('pom-600'),
          800: v('pom-600'), 900: v('pom-600'), 950: v('pom-600'),
        },
        // Legacy neutral scale -> warm cream text / ink surfaces.
        // 900/950 stay dark in both themes because they are used as "on-accent" ink.
        slate: {
          50: v('cream-50'), 100: v('cream-100'), 200: v('cream-200'), 300: v('cream-300'),
          400: v('cream-400'), 500: v('cream-500'), 600: v('cream-600'), 700: v('cream-600'),
          800: v('ink-800'), 900: '#201A14', 950: '#1A130A',
        },
        navy: {
          950: v('ink-950'),
          900: v('ink-900'),
          850: v('ink-850'),
          800: v('ink-800'),
          700: v('ink-700'),
          600: v('ink-600'),
        },
        white: '#FFFDF8',
      },
      fontFamily: {
        sans: ['"Vazirmatn Variable"', '"Manrope Variable"', 'Tahoma', 'system-ui', 'sans-serif'],
        display: ['"Manrope Variable"', '"Vazirmatn Variable"', 'Tahoma', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono Variable"', '"Cascadia Mono"', 'Consolas', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 0 0 rgb(var(--c-cream-100) / 0.04) inset, 0 12px 32px -16px rgb(0 0 0 / 0.55)',
        'card-hover': '0 1px 0 0 rgb(var(--c-cream-100) / 0.07) inset, 0 18px 40px -18px rgb(0 0 0 / 0.65)',
        'saffron-glow': '0 0 0 1px rgb(var(--c-saffron-500) / 0.35), 0 14px 34px -12px rgb(var(--c-saffron-500) / 0.45)',
        'tile-glow': '0 0 0 1px rgb(var(--c-tile-400) / 0.30), 0 14px 34px -14px rgb(var(--c-tile-400) / 0.40)',
        'pom-glow': '0 0 0 1px rgb(var(--c-pom-500) / 0.35), 0 14px 34px -12px rgb(var(--c-pom-500) / 0.5)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'soft-pulse': {
          '0%, 100%': { opacity: '0.55' },
          '50%': { opacity: '1' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.35s cubic-bezier(0.16, 1, 0.3, 1) both',
        'soft-pulse': 'soft-pulse 2.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
