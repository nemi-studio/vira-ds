// lib/tailwindMap.ts

export const tailwindSpacingMap: Record<string, string> = {
  "v-0": "0px",
  "v-0.25": "2px",
  "v-0.5": "4px",
  "v-0.75": "6px",
  "v-1": "8px",
  "v-1.5": "12px",
  "v-2": "16px",
  "v-3": "24px",
  "v-4": "32px",
  "v-5": "40px",
  "v-10": "80px",
};

export const tailwindColorMap: Record<string, string> = {
  // --- PRIMARY (GREENS) ---
  "vira-primary-50": "#f8fcfa",
  "vira-primary-100": "#f1f9f5",
  "vira-primary-200": "#dcf1e7",
  "vira-primary-300": "#c7e8d8",
  "vira-primary-400": "#9ed7ba",
  "vira-primary-500": "#74c69d",
  "vira-primary-600": "#5d9e7e",
  "vira-primary-700": "#46775e",
  "vira-primary-800": "#2e4f3f",
  "vira-primary-900": "#17281f",
  "vira-primary-950": "#0c1410",

  // --- NEUTRAL (GRAYS/BLACKS) ---
  "vira-neutral-50": "#f4f4f4",
  "vira-neutral-100": "#e8e8e9",
  "vira-neutral-200": "#c6c6c8",
  "vira-neutral-300": "#a3a4a7",
  "vira-neutral-400": "#5f6065",
  "vira-neutral-500": "#1a1c23",
  "vira-neutral-600": "#15161c",
  "vira-neutral-700": "#101115",
  "vira-neutral-800": "#0a0b0e",
  "vira-neutral-900": "#050607",
  "vira-neutral-950": "#030303",

  // --- ACCENTS (GOLDS) ---
  "vira-accent-50": "#fefbf5",
  "vira-accent-100": "#fdf4e4",
  "vira-accent-200": "#fbe7c1",
  "vira-accent-300": "#f8d594",
  "vira-accent-400": "#f3c168",
  "vira-accent-500": "#f0ad3d",
  "vira-accent-600": "#c08a31",
  "vira-accent-700": "#906725",
  "vira-accent-800": "#604518",
  "vira-accent-900": "#30230c",

  // --- BASICS ---
  "vira-black": "#000000",
  "vira-white": "#ffffff",
  "vira-bone": "#f9fbf9",
};

export const tailwindTypographyMap: Record<string, string> = {
  "vira-display-lg": "60px",
  "vira-display-md": "44px",
  "vira-h1": "32px",
  "vira-h2": "24px",
  "vira-h3": "20px",
  "vira-body-lg": "16px",
  "vira-body-md": "14px",
  "vira-body-sm": "12px",
};

/**
 * Unified helper for the Auditor to check if a value matches a token
 */
export const isTokenMatch = (property: string, value: string): string | undefined => {
  const cleanValue = value.toLowerCase().trim();
  const cleanProp = property.toLowerCase().trim();
  
  // 1. Color Check
  if (cleanProp.includes('color') || cleanProp === 'fill' || cleanProp === 'stroke') {
    return Object.keys(tailwindColorMap).find(key => tailwindColorMap[key] === cleanValue);
  }
  
  // 2. Typography Check
  if (cleanProp === 'font-size') {
    return Object.keys(tailwindTypographyMap).find(key => tailwindTypographyMap[key] === cleanValue);
  }
  
  // 3. Spacing Check
  return Object.keys(tailwindSpacingMap).find(key => tailwindSpacingMap[key] === cleanValue);
};