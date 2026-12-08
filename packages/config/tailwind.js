/** @type {import('tailwindcss').Config} */
export const tailwindPreset = {
  content: [],
  theme: {
    extend: {
      colors: {
        // Theme tokens — will be overridden per tenant via CSS variables
        primary: 'rgb(var(--color-primary) / <alpha-value>)',
        secondary: 'rgb(var(--color-secondary) / <alpha-value>)',
        accent: 'rgb(var(--color-accent) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        button: 'var(--radius-button, 0.375rem)',
      },
    },
  },
  plugins: [],
}

export default tailwindPreset
