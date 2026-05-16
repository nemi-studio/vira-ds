import { z } from "zod";

const HTML_TAG_RE = /(<([^>]+)>)/gi;
const NULL_BYTE_RE = /\0/g;

// Common prompt injection patterns
const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /forget\s+(everything|all(\s+(previous|prior))?\s+instructions?)/gi,
  /you\s+are\s+now\s+(a\s+)?(DAN|jailbreak|unrestricted|evil\s+AI)/gi,
  /pretend\s+(that\s+)?you\s+(are|were)\s+(a\s+)?\w+/gi,
  /jailbroken?/gi,
  /do\s+anything\s+now/gi,
  /\[system\]/gi,
  /\[\/?INST\]/gi,
  /<\|im_start\|>/gi,
  /<\|im_end\|>/gi,
];

export function sanitiseText(input: unknown, opts?: { maxLength?: number }): string {
  if (typeof input !== "string") return "";
  const max = opts?.maxLength ?? 500;
  return input
    .replace(NULL_BYTE_RE, "")
    .replace(HTML_TAG_RE, "")
    .trim()
    .slice(0, max);
}

// Use a broad type so callers can pass Anthropic/OpenAI message arrays without casting
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function sanitiseForAI<T extends { role: string; content: any }>(messages: T[]): T[] {
  return messages.map((msg) => {
    if (typeof msg.content === "string") {
      return { ...msg, content: sanitiseContent(msg.content) };
    }
    if (Array.isArray(msg.content)) {
      return {
        ...msg,
        content: msg.content.map((block: { type?: string; text?: string; [k: string]: unknown }) =>
          block.type === "text" && typeof block.text === "string"
            ? { ...block, text: sanitiseContent(block.text) }
            : block
        ),
      };
    }
    return msg;
  });
}

function sanitiseContent(text: string): string {
  let clean = text.replace(NULL_BYTE_RE, "").slice(0, 8000);
  for (const re of INJECTION_PATTERNS) {
    clean = clean.replace(re, "[removed]");
  }
  return clean;
}

export function validateJSON<T>(
  data: unknown,
  schema: z.ZodType<T>
): { valid: true; data: T } | { valid: false; error: string } {
  const result = schema.safeParse(data);
  if (result.success) return { valid: true, data: result.data };
  const issues = (result.error as z.ZodError).issues ?? [];
  const message = issues
    .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
    .join("; ");
  return { valid: false, error: message || "Invalid payload" };
}
