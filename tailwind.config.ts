import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: '#FDF8F2',
        pine: { DEFAULT: '#2C5E3B', dark: '#1F4529', light: '#E3EFE3' },
        berry: { DEFAULT: '#D64550', dark: '#A8323C', light: '#FCE4E4' },
        ginger: { DEFAULT: '#E6CCB2', dark: '#C9A27E' },
        butter: { DEFAULT: '#F2C94C', light: '#FFF3CC' },
        cocoa: '#4A3728',
      },
      fontFamily: {
        display: ['var(--font-fraunces)', 'Georgia', 'serif'],
        sans: ['var(--font-nunito)', 'system-ui', 'sans-serif'],
        hand: ['var(--font-caveat)', 'cursive'],
      },
      keyframes: {
        wiggle: {
          '0%, 100%': { transform: 'rotate(-3deg)' },
          '50%': { transform: 'rotate(3deg)' },
        },
        bob: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
      },
      animation: {
        wiggle: 'wiggle 0.5s ease-in-out infinite',
        bob: 'bob 2.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;
