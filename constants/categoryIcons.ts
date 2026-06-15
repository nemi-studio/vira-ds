import { type Relationship } from "@/components/ui";

export const CATEGORY_ICONS: Record<string, string> = {
  Colors:     "colors",
  Typography: "title",
  Size:       "height",
  Spacing:    "align_justify_space_between",
  Radius:     "line_curve",
  Motion:     "animation",
  Other:      "adjust",
};

export const RELATIONSHIP_ICONS: Record<Relationship, string> = {
  works_well_with:  "link",
  doesnt_work_with: "link_off",
  derived_from:     "call_split",
};

export const FILTER_CATEGORIES = [
  "Typography", "Colors", "Size", "Spacing", "Radius", "Motion", "Other",
] as const;

// Categories rendered as token-composition groups (excludes "Motion").
export const COMPOSITION_CATEGORIES = ["Typography", "Colors", "Size", "Spacing", "Radius", "Other"] as const;
