import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        // Maps to the CSS variable defined in layout.tsx
        sans: ['var(--font-jakarta)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        vira: {
          // --- PRIMARY (GREENS) ---
          primary: {
            50: "#F8FCFA",
            100: "#F1F9F5",
            200: "#DCF1E7",
            300: "#C7E8D8",
            400: "#9ED7BA",
            500: "#74C69D", // Core Brand
            600: "#5D9E7E",
            700: "#46775E",
            800: "#2E4F3F",
            900: "#17281F",
            950: "#0C1410",
          },
          // --- NEUTRAL (GRAYS/BLACKS) ---
          neutral: {
            50: "#F4F4F4",
            100: "#E8E8E9",
            200: "#C6C6C8",
            300: "#A3A4A7",
            400: "#5F6065",
            500: "#1A1C23", // Core Text
            600: "#15161C",
            700: "#101115",
            800: "#0A0B0E",
            900: "#050607",
            950: "#030303",
          },
          // --- ACCENT (GOLDS) ---
          accent: {
            50: "#FEFBF5",
            100: "#FDF4E4",
            200: "#FBE7C1",
            300: "#F8D594",
            400: "#F3C168",
            500: "#F0AD3D",
            600: "#C08A31",
            700: "#906725",
            800: "#604518",
            900: "#30230C",
          },
          black: "#000000",
          white: "#FFFFFF",
          bone: "#F9FBF9",
        },
      },
      // --- SPACING SCALE (8px BASE) ---
      spacing: {
        "v-0": "0px",
        "v-0.25": "2px",
        "v-0.5": "4px",
        "v-0.75": "6px",
        "v-1": "8px",    // token-1
        "v-1.5": "12px",
        "v-2": "16px",   // token-2
        "v-3": "24px",   // token-3
        "v-4": "32px",   // token-4
        "v-5": "40px",
        "v-10": "80px",
      },
      // --- TYPOGRAPHY SCALE (From textStyles.json) ---
      fontSize: {
        // Display
        'vira-display-lg': ['60px', { lineHeight: '1.2', letterSpacing: '0' }],
        'vira-display-md': ['44px', { lineHeight: '1.2', letterSpacing: '0' }],
        // Headings
        'vira-h1': ['32px', { lineHeight: '1.3', letterSpacing: '-0.02em' }],
        'vira-h2': ['24px', { lineHeight: '1.3', letterSpacing: '-0.02em' }],
        'vira-h3': ['20px', { lineHeight: '1.4', letterSpacing: '-0.01em' }],
        // Body
        'vira-body-lg': ['16px', { lineHeight: '1.5', letterSpacing: '0' }],
        'vira-body-md': ['14px', { lineHeight: '1.5', letterSpacing: '0.1px' }],
        'vira-body-sm': ['12px', { lineHeight: '1.5', letterSpacing: '0.1px' }],
      },
      fontWeight: {
        regular: '400',
        medium: '500',
        semibold: '600',
        bold: '700',
      },
    },
  },
  plugins: [],
};
export default config;