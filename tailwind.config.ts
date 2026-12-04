import type { Config } from 'tailwindcss';

/**
 * Design tokens are declared as CSS custom properties in src/styles/tokens.css
 * and surfaced here so Tailwind utilities map onto the themeable palette.
 * This keeps light/dark theming centralized in one place.
 */
const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        // Surfaces
        bg: 'rgb(var(--c-bg) / <alpha-value>)',
        surface: 'rgb(var(--c-surface) / <alpha-value>)',
        'surface-2': 'rgb(var(--c-surface-2) / <alpha-value>)',
        'surface-3': 'rgb(var(--c-surface-3) / <alpha-value>)',
        overlay: 'rgb(var(--c-overlay) / <alpha-value>)',
        // Lines & text
        border: 'rgb(var(--c-border) / <alpha-value>)',
        'border-strong': 'rgb(var(--c-border-strong) / <alpha-value>)',
        fg: 'rgb(var(--c-fg) / <alpha-value>)',
        'fg-muted': 'rgb(var(--c-fg-muted) / <alpha-value>)',
        'fg-subtle': 'rgb(var(--c-fg-subtle) / <alpha-value>)',
        // Brand
        brand: 'rgb(var(--c-brand) / <alpha-value>)',
        'brand-fg': 'rgb(var(--c-brand-fg) / <alpha-value>)',
        'brand-muted': 'rgb(var(--c-brand-muted) / <alpha-value>)',
        // Semantic
        success: 'rgb(var(--c-success) / <alpha-value>)',
        warning: 'rgb(var(--c-warning) / <alpha-value>)',
        danger: 'rgb(var(--c-danger) / <alpha-value>)',
        info: 'rgb(var(--c-info) / <alpha-value>)',
        // Move classification palette
        'cls-brilliant': 'rgb(var(--c-cls-brilliant) / <alpha-value>)',
        'cls-great': 'rgb(var(--c-cls-great) / <alpha-value>)',
        'cls-best': 'rgb(var(--c-cls-best) / <alpha-value>)',
        'cls-excellent': 'rgb(var(--c-cls-excellent) / <alpha-value>)',
        'cls-good': 'rgb(var(--c-cls-good) / <alpha-value>)',
        'cls-book': 'rgb(var(--c-cls-book) / <alpha-value>)',
        'cls-inaccuracy': 'rgb(var(--c-cls-inaccuracy) / <alpha-value>)',
        'cls-mistake': 'rgb(var(--c-cls-mistake) / <alpha-value>)',
        'cls-miss': 'rgb(var(--c-cls-miss) / <alpha-value>)',
        'cls-blunder': 'rgb(var(--c-cls-blunder) / <alpha-value>)',
        // Board
        'board-light': 'rgb(var(--c-board-light) / <alpha-value>)',
        'board-dark': 'rgb(var(--c-board-dark) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'Menlo', 'monospace'],
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        DEFAULT: 'var(--radius)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
      },
      boxShadow: {
        sm: 'var(--shadow-sm)',
        DEFAULT: 'var(--shadow)',
        md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)',
        focus: '0 0 0 3px rgb(var(--c-brand) / 0.35)',
      },
      spacing: {
        sidebar: '15rem',
      },
      transitionTimingFunction: {
        'out-expo': 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.96)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.15s ease-out',
        'slide-up': 'slide-up 0.2s var(--ease-out-expo, cubic-bezier(0.16,1,0.3,1))',
        'scale-in': 'scale-in 0.15s var(--ease-out-expo, cubic-bezier(0.16,1,0.3,1))',
      },
    },
  },
  plugins: [],
};

export default config;
