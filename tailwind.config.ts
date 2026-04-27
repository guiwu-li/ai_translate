import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{html,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#17313A',
        muted: '#5E7C80',
        line: '#CDE4E4',
        accent: '#35A79C',
        panel: '#F8FFFF',
      },
      boxShadow: {
        soft: '0 14px 36px rgba(62, 121, 131, 0.1)',
      },
      borderRadius: {
        panel: '14px',
        button: '10px',
      },
    },
  },
  plugins: [],
} satisfies Config;
