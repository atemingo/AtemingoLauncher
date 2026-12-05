/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        night: { 950: '#080A18', 900: '#171A35', 800: '#252744' },
        // Vurgu paleti CSS değişkenlerinden gelir; ayarlardan tema değişince tüm arayüz döner.
        accent: {
          200: 'color-mix(in srgb, var(--accent-a) 30%, white)',
          300: 'color-mix(in srgb, var(--accent-a) 55%, white)',
          400: 'color-mix(in srgb, var(--accent-a) 78%, white)',
          500: 'rgb(var(--accent-a-rgb) / <alpha-value>)',
          600: 'color-mix(in srgb, var(--accent-a) 86%, black)',
          700: 'color-mix(in srgb, var(--accent-a) 70%, black)',
          800: 'color-mix(in srgb, var(--accent-a) 55%, black)',
          900: 'color-mix(in srgb, var(--accent-a) 40%, black)',
        },
        // Eski violet/cyan kullanımları da temayı izlesin diye ölçekler yeniden tanımlı.
        violet: {
          200: 'rgb(var(--accent-a-200-rgb) / <alpha-value>)',
          300: 'rgb(var(--accent-a-300-rgb) / <alpha-value>)',
          400: 'rgb(var(--accent-a-400-rgb) / <alpha-value>)',
          500: 'rgb(var(--accent-a-500-rgb) / <alpha-value>)',
          600: 'rgb(var(--accent-a-600-rgb) / <alpha-value>)',
        },
        cyan: {
          50: 'rgb(var(--accent-b-100-rgb) / <alpha-value>)',
          100: 'rgb(var(--accent-b-100-rgb) / <alpha-value>)',
          200: 'rgb(var(--accent-b-200-rgb) / <alpha-value>)',
          300: 'rgb(var(--accent-b-300-rgb) / <alpha-value>)',
          400: 'rgb(var(--accent-b-400-rgb) / <alpha-value>)',
          500: 'rgb(var(--accent-b-500-rgb) / <alpha-value>)',
          600: 'rgb(var(--accent-b-600-rgb) / <alpha-value>)',
          700: 'rgb(var(--accent-b-700-rgb) / <alpha-value>)',
          800: 'rgb(var(--accent-b-800-rgb) / <alpha-value>)',
          900: 'rgb(var(--accent-b-900-rgb) / <alpha-value>)',
          950: 'rgb(var(--accent-b-950-rgb) / <alpha-value>)',
        },
      },
    },
  },
  plugins: [],
};
