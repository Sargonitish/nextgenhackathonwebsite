/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        navy: '#0A0B0F',
        offwhite: '#F5F5F7',
        yellow: '#EA580C',
        line: 'rgba(255, 255, 255, 0.09)',
        background: '#0A0B0F',
        primary: {
          DEFAULT: '#EA580C',
        },
        accent: {
          DEFAULT: '#F5F5F7',
        },
        paper: 'var(--swiss-paper)',
        'paper-2': 'var(--swiss-paper-2)',
        ink: 'var(--swiss-ink)',
        muted: 'var(--swiss-muted)',
        rule: 'var(--swiss-rule)',
        signal: 'var(--swiss-signal)',
        'signal-ink': 'var(--swiss-signal-ink)',
        live: 'var(--swiss-live)',
        surface: '#12141C',
        'surface-raised': '#181B25',
        'label-2': '#A1A1A6',
        'label-3': '#8E8E93',
        danger: '#F87171',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
        sans: ['"JetBrains Mono"', 'monospace'],
        grotesk: ['var(--font-space-grotesk)', 'sans-serif'],
        inter: ['var(--font-inter)', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        none: '0px',
        sm: '1px',
        DEFAULT: '0px',
        md: '2px',
        lg: '2px',
        xl: '2px',
        '2xl': '2px',
        '3xl': '2px',
        field: '10px',
        card: '16px',
        pass: '22px',
      },
      boxShadow: {
        hard: '6px 6px 0 #EA580C',
        'hard-sm': '4px 4px 0 rgba(245, 245, 247, 0.22)',
        'hard-dark': '4px 4px 0 #0A0B0F',
        'hard-hover': '2px 2px 0 #EA580C',
        'hard-ink': '6px 6px 0 0 var(--swiss-ink)',
      },
      animation: {
        'fade-in': 'fadeIn 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
