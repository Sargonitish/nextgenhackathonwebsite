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
        navy: '#0B1F3A',
        offwhite: '#F2EFE6',
        yellow: '#FFD23F',
        line: 'rgba(242, 239, 230, 0.2)',
        background: '#0B1F3A',
        primary: {
          DEFAULT: '#FFD23F',
        },
        accent: {
          DEFAULT: '#F2EFE6',
        },
        paper: 'var(--swiss-paper)',
        'paper-2': 'var(--swiss-paper-2)',
        ink: 'var(--swiss-ink)',
        muted: 'var(--swiss-muted)',
        rule: 'var(--swiss-rule)',
        signal: 'var(--swiss-signal)',
        'signal-ink': 'var(--swiss-signal-ink)',
        live: 'var(--swiss-live)',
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
      },
      boxShadow: {
        hard: '6px 6px 0 #FFD23F',
        'hard-sm': '4px 4px 0 rgba(242, 239, 230, 0.3)',
        'hard-dark': '4px 4px 0 #0B1F3A',
        'hard-hover': '2px 2px 0 #FFD23F',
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
