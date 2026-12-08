import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Segoe UI"', 'system-ui', '-apple-system', 'Arial', 'sans-serif'],
        mono: ['"Consolas"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        rp: {
          bg: '#FAF6F0',
          bgDark: '#16110F',
          card: '#FFFFFF',
          cardDark: '#211A16',
          dialogDark: '#241C18',
          ink: '#2C1810',
          inkDark: '#FAF3EA',
          muted: '#755B4C',
          mutedDark: '#BFA999',
          red: '#D9321F',
          redHover: '#B52616',
          redDeep: '#961E11',
          redEspresso: '#541B0D',
          gold: '#F7C644',
          goldHover: '#E6B12A',
          green: '#3F8C35',
          greenHover: '#32732A',
          greenText: '#38802E',
          greenTextDark: '#70D465',
          orange: '#D97724',
          border: '#E4D6C4',
          borderDark: '#3D2F27',
        },
      },
    },
  },
  plugins: [],
};

export default config;
