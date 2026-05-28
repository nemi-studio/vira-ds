// Raw primitive values that CSS design tokens are derived from.
// --primary-500 in globals.css and BRAND.green must stay identical.
// --font-jakarta in globals.css is built from BRAND.fontPrimary.
export const BRAND = {
  green: "#74c69d",          // --primary-500 in globals.css
  fontPrimary: "Plus Jakarta Sans", // --font-jakarta: "Plus Jakarta Sans", sans-serif
} as const;
