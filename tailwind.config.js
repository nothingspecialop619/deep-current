/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        abyss: '#04131A',
        trench: '#082430',
        bulkhead: '#0F3B4A',
        sonar: '#26D9C6',
        brass: '#F2A65A',
        breach: '#FF5A5F',
        ivory: '#E6F2F2',
      },
      fontFamily: {
        display: ['"Syne"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
        log: ['"Newsreader"', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};
