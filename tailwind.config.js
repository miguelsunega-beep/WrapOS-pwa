/** Cor vinda de variável CSS (canais RGB separados por espaço), pra aceitar /opacidade. */
const tom = nome => `rgb(var(--${nome}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        accent: {
          /* space-separated so rgb(var(--wrap-accent-rgb) / <alpha>) works */
          DEFAULT: 'rgb(var(--wrap-accent-rgb) / <alpha-value>)',
        },
        surface: {
          900: 'var(--surface-900)',
          800: 'var(--surface-800)',
          700: 'var(--surface-700)',
          600: 'var(--surface-600)',
          500: 'var(--surface-500)',
        },
        ui: {
          border: 'var(--ui-border)',
          text:   'var(--ui-text)',
        },
        /* Tons de TEXTO: escuros no tema claro, claros no tema escuro (valores em
           src/index.css). Só os tons usados como texto foram trocados; os de fundo
           (ex.: bg-emerald-500/10) continuam os padrões do Tailwind. */
        gray: {
          300: tom('tom-cinza-300'),
          400: tom('tom-cinza-400'),
          500: tom('tom-cinza-500'),
          600: tom('tom-cinza-600'),
          700: tom('tom-cinza-700'),
        },
        emerald: { 400: tom('tom-verde') },
        red:     { 400: tom('tom-vermelho') },
        amber:   { 400: tom('tom-ambar') },
        orange:  { 400: tom('tom-laranja') },
        blue:    { 300: tom('tom-azul'), 400: tom('tom-azul') },
        purple:  { 400: tom('tom-roxo') },
      },
      /* Cor da loja como FUNDO (letra branca em cima) é outra variável: no escuro a cor de
         texto clareia e o branco sumiria em cima dela. Ver coresDoTema em utils/colors.ts. */
      backgroundColor: {
        accent: 'rgb(var(--wrap-accent-fundo-rgb) / <alpha-value>)',
      },
      fontFamily: {
        sans:    ['Manrope', 'system-ui', 'sans-serif'],
        display: ['Manrope', 'system-ui', 'sans-serif'],
        mono:    ['Manrope', 'system-ui', 'sans-serif'],
        placa:   ['"Barlow Semi Condensed"', '"Arial Narrow"', 'sans-serif'],
      },
      boxShadow: {
        card: 'var(--card-shadow)',
      },
      keyframes: {
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%':      { transform: 'translateX(-4px)' },
          '40%':      { transform: 'translateX(4px)' },
          '60%':      { transform: 'translateX(-4px)' },
          '80%':      { transform: 'translateX(4px)' },
        },
        shimmer: {
          '0%':   { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
      animation: {
        shake:   'shake 0.4s ease-in-out',
        shimmer: 'shimmer 1.5s infinite linear',
      },
    },
  },
  plugins: [],
}
