import type { ClassifiedViolation } from "./types";

export interface FixResult {
  original: string;
  fixed: string;
  diff: string;
  linesChanged: number;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildPattern(value: string): RegExp {
  const escaped = escapeRegex(value);
  // Prevent matching #RRGGBB inside #RRGGBBAA (8-digit hex with alpha channel)
  if (/^#[0-9A-Fa-f]{3,8}$/.test(value)) {
    return new RegExp(escaped + "(?![0-9A-Fa-f])", "gi");
  }
  return new RegExp(escaped, "g");
}

function generateUnifiedDiff(original: string, fixed: string, label: string): string {
  if (original === fixed) return "";

  const origLines = original.split("\n");
  const fixedLines = fixed.split("\n");
  const CONTEXT = 2;

  const changedAt = new Set<number>();
  for (let i = 0; i < Math.max(origLines.length, fixedLines.length); i++) {
    if ((origLines[i] ?? "") !== (fixedLines[i] ?? "")) changedAt.add(i);
  }
  if (changedAt.size === 0) return "";

  // Expand each changed line to a context window
  const inHunk = new Set<number>();
  for (const idx of changedAt) {
    for (let j = Math.max(0, idx - CONTEXT); j <= Math.min(origLines.length - 1, idx + CONTEXT); j++) {
      inHunk.add(j);
    }
  }

  // Build contiguous groups
  const sortedIndices = Array.from(inHunk).sort((a, b) => a - b);
  const groups: number[][] = [];
  let current: number[] = [];
  for (const idx of sortedIndices) {
    if (current.length > 0 && idx !== current[current.length - 1] + 1) {
      groups.push(current);
      current = [];
    }
    current.push(idx);
  }
  if (current.length > 0) groups.push(current);

  let diff = `--- a/${label}\n+++ b/${label}\n`;
  for (const group of groups) {
    // For 1-to-1 line substitutions, source and dest line counts are equal
    diff += `@@ -${group[0] + 1},${group.length} +${group[0] + 1},${group.length} @@\n`;
    for (const i of group) {
      if (changedAt.has(i)) {
        diff += `-${origLines[i] ?? ""}\n`;
        diff += `+${fixedLines[i] ?? ""}\n`;
      } else {
        diff += ` ${origLines[i] ?? ""}\n`;
      }
    }
  }

  return diff.trimEnd();
}

export function generateFix(violation: ClassifiedViolation, sourceCode: string): FixResult {
  const pattern = buildPattern(violation.foundValue);
  const fixed = sourceCode.replace(pattern, violation.expectedValue);

  const origLines = sourceCode.split("\n");
  const fixedLines = fixed.split("\n");
  let linesChanged = 0;
  for (let i = 0; i < Math.max(origLines.length, fixedLines.length); i++) {
    if ((origLines[i] ?? "") !== (fixedLines[i] ?? "")) linesChanged++;
  }

  const diff = generateUnifiedDiff(sourceCode, fixed, violation.name);
  return { original: sourceCode, fixed, diff, linesChanged };
}
