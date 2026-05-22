// Client-side utility — must only be called from browser contexts.
// Fetches project FontAsset records, injects @font-face rules once per session,
// and resolves after document.fonts.ready.

interface FontRecord {
  family: string;
  weight: number;
  style: string;
  format: string;
  blobUrl: string;
}

// Tracks which (family, weight, style) combos have already been injected so
// repeated calls for the same project are cheap.
const injected = new Set<string>();

function getOrCreateStyleTag(): HTMLStyleElement {
  const existing = document.getElementById("vira-project-fonts");
  if (existing instanceof HTMLStyleElement) return existing;
  const el = document.createElement("style");
  el.id = "vira-project-fonts";
  document.head.appendChild(el);
  return el;
}

// Loads all fonts for a project, injects @font-face rules, and returns
// an array of distinct family names that were registered.
export async function loadProjectFonts(projectId: string): Promise<string[]> {
  const res = await fetch(`/api/projects/${projectId}/fonts`, {
    credentials: "include",
  });
  if (!res.ok) return [];

  const fonts: FontRecord[] = await res.json().catch(() => []);
  if (!Array.isArray(fonts) || fonts.length === 0) return [];

  const styleTag = getOrCreateStyleTag();
  const families = new Set<string>();
  let newRules = "";

  for (const font of fonts) {
    const key = `${font.family}|${font.weight}|${font.style}`;
    if (injected.has(key)) {
      families.add(font.family);
      continue;
    }
    injected.add(key);
    families.add(font.family);
    newRules += `@font-face{font-family:"${font.family}";src:url("${font.blobUrl}") format("${font.format}");font-weight:${font.weight};font-style:${font.style};font-display:swap;}\n`;
  }

  if (newRules) styleTag.textContent += newRules;

  await document.fonts.ready;

  return [...families];
}
