/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        /* Colours that mean "light on dark" in the markup (white text, slate
           greys, the dark surface steps) read their value from CSS variables,
           so the public site can run white without touching every class.
           The values live in index.css: light at :root, the true Tailwind
           values under [data-tgx] (dashboard) and .tw-dark (kept-dark blocks). */
        white: 'rgb(var(--tw-white) / <alpha-value>)',
        slate: {
          50: 'rgb(var(--tw-slate-50) / <alpha-value>)',
          100: 'rgb(var(--tw-slate-100) / <alpha-value>)',
          200: 'rgb(var(--tw-slate-200) / <alpha-value>)',
          300: 'rgb(var(--tw-slate-300) / <alpha-value>)',
          400: 'rgb(var(--tw-slate-400) / <alpha-value>)',
          500: 'rgb(var(--tw-slate-500) / <alpha-value>)',
          600: 'rgb(var(--tw-slate-600) / <alpha-value>)',
          700: 'rgb(var(--tw-slate-700) / <alpha-value>)',
          800: 'rgb(var(--tw-slate-800) / <alpha-value>)',
          900: 'rgb(var(--tw-slate-900) / <alpha-value>)',
          950: 'rgb(var(--tw-slate-950) / <alpha-value>)',
        },
        surface: {
          50: 'rgb(var(--tw-surface-50) / <alpha-value>)',
          100: 'rgb(var(--tw-surface-100) / <alpha-value>)',
          200: 'rgb(var(--tw-surface-200) / <alpha-value>)',
          300: 'rgb(var(--tw-surface-300) / <alpha-value>)',
          400: 'rgb(var(--tw-surface-400) / <alpha-value>)',
          500: 'rgb(var(--tw-surface-500) / <alpha-value>)',
          600: 'rgb(var(--tw-surface-600) / <alpha-value>)',
          700: 'rgb(var(--tw-surface-700) / <alpha-value>)',
          800: 'rgb(var(--tw-surface-800) / <alpha-value>)',
          900: 'rgb(var(--tw-surface-900) / <alpha-value>)',
          950: 'rgb(var(--tw-surface-950) / <alpha-value>)',
        },
        /* Pale accent shades (200-400) are "text on dark" in the markup; on
           the white site they resolve to the 600/700 of the same hue. */
        emerald: { 200: 'rgb(var(--tw-emerald-200) / <alpha-value>)', 300: 'rgb(var(--tw-emerald-300) / <alpha-value>)', 400: 'rgb(var(--tw-emerald-400) / <alpha-value>)' },
        teal: { 200: 'rgb(var(--tw-teal-200) / <alpha-value>)', 300: 'rgb(var(--tw-teal-300) / <alpha-value>)', 400: 'rgb(var(--tw-teal-400) / <alpha-value>)' },
        violet: { 200: 'rgb(var(--tw-violet-200) / <alpha-value>)', 300: 'rgb(var(--tw-violet-300) / <alpha-value>)', 400: 'rgb(var(--tw-violet-400) / <alpha-value>)' },
        purple: { 200: 'rgb(var(--tw-purple-200) / <alpha-value>)', 300: 'rgb(var(--tw-purple-300) / <alpha-value>)', 400: 'rgb(var(--tw-purple-400) / <alpha-value>)' },
        rose: { 200: 'rgb(var(--tw-rose-200) / <alpha-value>)', 300: 'rgb(var(--tw-rose-300) / <alpha-value>)', 400: 'rgb(var(--tw-rose-400) / <alpha-value>)' },
        red: { 200: 'rgb(var(--tw-red-200) / <alpha-value>)', 300: 'rgb(var(--tw-red-300) / <alpha-value>)', 400: 'rgb(var(--tw-red-400) / <alpha-value>)' },
        amber: { 200: 'rgb(var(--tw-amber-200) / <alpha-value>)', 300: 'rgb(var(--tw-amber-300) / <alpha-value>)', 400: 'rgb(var(--tw-amber-400) / <alpha-value>)' },
        sky: { 200: 'rgb(var(--tw-sky-200) / <alpha-value>)', 300: 'rgb(var(--tw-sky-300) / <alpha-value>)', 400: 'rgb(var(--tw-sky-400) / <alpha-value>)' },
        green: { 200: 'rgb(var(--tw-green-200) / <alpha-value>)', 300: 'rgb(var(--tw-green-300) / <alpha-value>)', 400: 'rgb(var(--tw-green-400) / <alpha-value>)' },
        yellow: { 200: 'rgb(var(--tw-yellow-200) / <alpha-value>)', 300: 'rgb(var(--tw-yellow-300) / <alpha-value>)', 400: 'rgb(var(--tw-yellow-400) / <alpha-value>)' },
        orange: { 200: 'rgb(var(--tw-orange-200) / <alpha-value>)', 300: 'rgb(var(--tw-orange-300) / <alpha-value>)', 400: 'rgb(var(--tw-orange-400) / <alpha-value>)' },
        blue: { 200: 'rgb(var(--tw-blue-200) / <alpha-value>)', 300: 'rgb(var(--tw-blue-300) / <alpha-value>)', 400: 'rgb(var(--tw-blue-400) / <alpha-value>)' },
        accent: {
          DEFAULT: '#00d4aa',
          hover: '#00e4b8',
          muted: 'rgba(0, 212, 170, 0.12)',
          light: '#34ebc6',
        },
        gold: {
          DEFAULT: '#f0b429',
          light: '#ffd066',
          muted: 'rgba(240, 180, 41, 0.12)',
        },
        danger: '#ef4444',
        success: '#22c55e',
      },
      textColor: {
        surface: { 950: '#0d0f14', 900: '#1a1e27' },
        /* Mint as TEXT: bright on dark, the readable deep green on white. */
        accent: { DEFAULT: 'rgb(var(--tw-accent-text) / <alpha-value>)', hover: '#00e4b8', light: 'rgb(var(--tw-accent-text) / <alpha-value>)' },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        /* Public site headings are Inter too; the dashboard sets its own
           heading face under [data-tgx] in index.css. */
        display: ['Inter', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        '4.5xl': ['2.5rem', { lineHeight: '1.15' }],
        '5.5xl': ['3.5rem', { lineHeight: '1.1' }],
        '6.5xl': ['4rem', { lineHeight: '1.05' }],
      },
      animation: {
        'fade-in': 'fadeIn 0.6s ease-out',
        'slide-up': 'slideUp 0.6s ease-out',
        'glow': 'glow 3s ease-in-out infinite alternate',
        'float': 'float 6s ease-in-out infinite',
        'shimmer': 'shimmer 2.5s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        glow: {
          '0%': { boxShadow: '0 0 20px rgba(0, 212, 170, 0.15)' },
          '100%': { boxShadow: '0 0 60px rgba(0, 212, 170, 0.25)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'grid-pattern': 'linear-gradient(to right, rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.02) 1px, transparent 1px)',
      },
      backgroundSize: {
        'grid': '60px 60px',
      },
      boxShadow: {
        'glow': '0 0 40px rgba(0, 212, 170, 0.12)',
        'glow-lg': '0 0 80px rgba(0, 212, 170, 0.18)',
        'glow-sm': '0 0 20px rgba(0, 212, 170, 0.08)',
        'glass': '0 8px 32px rgba(0, 0, 0, 0.3)',
        'card': '0 4px 24px rgba(0, 0, 0, 0.2)',
        'card-hover': '0 8px 40px rgba(0, 0, 0, 0.3)',
      },
      backdropBlur: {
        xs: '2px',
      },
      borderRadius: {
        '4xl': '2rem',
      },
    },
  },
  plugins: [],
}
