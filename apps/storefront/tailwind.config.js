/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './pages/**/*.{vue,ts}',
    './layouts/**/*.{vue,ts}',
    './components/**/*.{vue,ts}',
    './plugins/**/*.ts',
    './composables/**/*.ts',
    './app.vue',
    './error.vue',
  ],
  theme: {
    extend: {
      colors: {
        primary: 'var(--color-primary)',
        'primary-hover': 'var(--color-primary-hover)',
        secondary: 'var(--color-secondary)',
        accent: 'var(--color-accent)',
      },
    },
  },
  plugins: [],
}
