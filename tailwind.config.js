/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#060B16',
          900: '#0B1220',
          850: '#0E1729',
          800: '#101D33',
          700: '#16294A',
          600: '#1E3559',
        },
        brand: {
          50: '#EFF5FF',
          100: '#DBE8FE',
          200: '#BFD5FE',
          300: '#93BAFD',
          400: '#6096FA',
          500: '#3B7DF6',
          600: '#2563EB',
          700: '#1D4ED8',
          800: '#1E40AF',
          900: '#1E3A8A',
        },
        teal: {
          50: '#ECFDF9',
          100: '#D0FAF1',
          200: '#A5F3E4',
          300: '#6EE7D5',
          400: '#2DD4BF',
          500: '#14B8A6',
          600: '#0D9488',
          700: '#0F766E',
        },
        surface: '#F4F6FB',
        ink: {
          900: '#0B1220',
          700: '#334155',
          500: '#64748B',
          400: '#94A3B8',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 1px 2px rgba(15, 23, 42, 0.04), 0 10px 30px -18px rgba(15, 23, 42, 0.18)',
        lifted: '0 18px 40px -24px rgba(15, 23, 42, 0.35)',
        glow: '0 12px 30px -12px rgba(37, 99, 235, 0.45)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'pulse-ring': {
          '0%': { transform: 'scale(0.9)', opacity: '0.7' },
          '70%': { transform: 'scale(1.6)', opacity: '0' },
          '100%': { opacity: '0' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.45s ease-out both',
        'fade-in': 'fade-in 0.3s ease-out both',
        'pulse-ring': 'pulse-ring 2.2s ease-out infinite',
      },
    },
  },
  plugins: [],
};
