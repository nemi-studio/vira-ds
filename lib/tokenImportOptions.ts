export type TokenImportOptionId =
  | "single"
  | "bulk"
  | "figma"
  | "github";

export interface TokenImportOption {
  id: TokenImportOptionId;
  label: string;
}

export const TOKEN_IMPORT_OPTIONS: TokenImportOption[] = [
  { id: "single", label: "Single item" },
  { id: "bulk",   label: "Bulk import" },
  { id: "figma",  label: "Figma import" },
  { id: "github", label: "GitHub import" },
];
