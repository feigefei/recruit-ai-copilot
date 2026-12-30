/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
      },
      keyframes: {
        flashRow: {
          '0%': { backgroundColor: 'rgba(16, 185, 129, 0.28)' },
          '50%': { backgroundColor: 'rgba(16, 185, 129, 0.14)' },
          '100%': { backgroundColor: 'transparent' },
        },
        fadeInUp: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        }
      },
      animation: {
        'flash-row': 'flashRow 2.6s ease-out forwards',
        'fade-in-up': 'fadeInUp 0.22s ease-out forwards',
      }
    },
  },
  plugins: [],
}
