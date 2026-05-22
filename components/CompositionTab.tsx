"use client";

import { useState, useEffect, useRef } from "react";
import { Button, IconButton } from "@/components/ui";
import { loadProjectFonts } from "@/lib/fontLoader";

// ── Font detection constants ──────────────────────────────────────────────────

const KNOWN_GOOGLE_FONTS = new Set([
  "Roboto", "Inter", "Plus Jakarta Sans", "Lora", "Open Sans",
  "Montserrat", "Raleway", "Poppins",
]);

const COMMON_SYSTEM_FONTS = new Set([
  "Arial", "Helvetica", "Times New Roman", "Georgia", "Courier New",
  "Verdana", "Trebuchet MS", "Impact", "Comic Sans MS",
  "system-ui", "-apple-system", "BlinkMacSystemFont",
  "sans-serif", "serif", "monospace",
]);

// Module-level: tracks which Google Font families have had a <link> injected.
const injectedGoogleFonts = new Set<string>();

function injectGoogleFont(family: string) {
  if (injectedGoogleFonts.has(family)) return;
  injectedGoogleFonts.add(family);
  const link = document.createElement("link");
  link.rel = "stylesheet";
  const encoded = encodeURIComponent(family);
  link.href = `https://fonts.googleapis.com/css2?family=${encoded}:ital,wght@0,100;0,200;0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400&display=swap`;
  document.head.appendChild(link);
}

function getFontHint(family: string, projectFamilies: Set<string>): string | undefined {
  if (!family) return undefined;
  if (projectFamilies.has(family)) return undefined;
  if (KNOWN_GOOGLE_FONTS.has(family)) return undefined;
  if (COMMON_SYSTEM_FONTS.has(family)) return undefined;
  return "Font not available — upload in Brand Profile";
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface TokenRule {
  _id: string;
  name: string;
  value: string;
  category: string;
  description?: string;
  properties?: { key: string; value: string }[];
  layer?: number;
  usage?: { appliesTo?: string[]; neverUse?: string[]; dominanceLimit?: number };
}

interface TokenRelationship {
  _id: string;
  sourceTokenId: string;
  targetTokenId: string;
  relationshipType: "works_well_with" | "doesnt_work_with" | "derived_from";
}

type RelType = TokenRelationship["relationshipType"];

interface RelationshipSuggestionRecord {
  _id: string;
  relationshipType: RelType;
  confidence: "high" | "medium" | "low";
  rationale: string;
  accessibilityNote?: string;
  styleNote?: string;
  syncId: string;
  sourceToken: TokenRule | null;
  targetToken: TokenRule | null;
}

interface ConnectorPath {
  id: string;
  d: string;
  midX: number;
  midY: number;
  type: RelType;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function getProp(rule: TokenRule, key: string): string {
  return rule.properties?.find((p) => p.key === key)?.value ?? "";
}

function isHex(v: string): boolean {
  return /^#[0-9a-fA-F]{3,8}$/.test(v.trim());
}

function hexLuminance(hex: string): number {
  const clean = hex.replace("#", "").padEnd(6, "0");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function inferTypographyRole(rule: TokenRule): string {
  const n = rule.name.toLowerCase();
  if (/heading|display|h[1-6]|title/.test(n)) return "Heading";
  if (/body|paragraph|content|prose/.test(n)) return "Body";
  if (/caption|micro|small|label|tag/.test(n)) return "Caption";
  if (/mono|code|technical/.test(n)) return "Code";
  return "Other";
}

function inferColourRole(rule: TokenRule): string {
  const n = rule.name.toLowerCase();
  if (/primary|brand|main/.test(n)) return "Primary";
  if (/secondary|accent/.test(n)) return "Accent";
  if (/neutral|base|surface|background/.test(n)) return "Neutral";
  if (/error|danger|destructive|warning|success|semantic/.test(n)) return "Semantic";
  return "Other";
}

function groupBy<T>(arr: T[], fn: (t: T) => string): [string, T[]][] {
  const map: Record<string, T[]> = {};
  for (const item of arr) {
    const key = fn(item);
    (map[key] ??= []).push(item);
  }
  return Object.entries(map);
}

function gridColsForRole(role: string): string {
  if (role === "Heading") return "1fr";          // Display/Heading: full width
  if (role === "Code") return "repeat(3, 1fr)";  // Mono/Code: 3 columns
  return "repeat(2, 1fr)";                       // Body/Caption/Other: 2 columns
}

const LAYER_LABELS: Record<number, string> = { 1: "Core", 2: "System", 3: "Expression" };

const REL_STYLES: Record<RelType, { label: string; color: string; dasharray: string }> = {
  works_well_with: { label: "Works well with", color: "#10b981", dasharray: "none" },
  doesnt_work_with: { label: "Doesn't work with", color: "#ef4444", dasharray: "6 4" },
  derived_from: { label: "Derived from", color: "#8b5cf6", dasharray: "2 4" },
};

// ── MetaChip ──────────────────────────────────────────────────────────────────

function MetaChip({ label, accent }: { label: string; accent?: boolean }) {
  return (
    <span
      style={{
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-micro)",
        fontWeight: 500,
        padding: "2px 8px",
        borderRadius: "999px",
        background: accent
          ? "color-mix(in srgb, var(--primary-500) 12%, transparent)"
          : "var(--ui-fill-3)",
        color: accent ? "var(--primary-500)" : "var(--ui-text-2)",
        whiteSpace: "nowrap",
        flexShrink: 0,
      }}
    >
      {label}
    </span>
  );
}

// ── TypographyCard ────────────────────────────────────────────────────────────

function TypographyCard({
  rule,
  onSelect,
  fontHint,
}: {
  rule: TokenRule;
  onSelect?: () => void;
  fontHint?: string;
}) {
  const [hovered, setHovered] = useState(false);
  const fontFamily = getProp(rule, "font-family") || getProp(rule, "fontFamily") || "";
  const fontSize = getProp(rule, "font-size") || getProp(rule, "fontSize") || rule.value;
  const fontWeight = getProp(rule, "font-weight") || getProp(rule, "fontWeight") || "";
  const fontStyle = getProp(rule, "font-style") || getProp(rule, "fontStyle") || "";
  const letterSpacing =
    getProp(rule, "letter-spacing") || getProp(rule, "letterSpacing") || "";
  const lineHeight = getProp(rule, "line-height") || getProp(rule, "lineHeight") || "";
  const rawPx = parseInt(fontSize, 10);
  const cappedPx = isNaN(rawPx) ? 24 : Math.min(rawPx, 80);

  return (
    <div
      onClick={onSelect}
      onMouseEnter={() => onSelect && setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        border: `1px solid ${hovered && onSelect ? "var(--primary-500)" : "var(--ui-border)"}`,
        borderRadius: "var(--radius-md, 12px)",
        padding: "20px",
        display: "flex",
        flexDirection: "column",
        gap: "14px",
        cursor: onSelect ? "pointer" : "default",
        transition: "border-color 0.15s, box-shadow 0.15s",
        boxShadow:
          hovered && onSelect
            ? "0 0 0 3px color-mix(in srgb, var(--primary-500) 10%, transparent)"
            : "none",
      }}
    >
      <div
        style={{
          fontFamily: fontFamily || "var(--font-jakarta)",
          fontSize: `${cappedPx}px`,
          fontWeight: fontWeight || undefined,
          fontStyle: fontStyle || undefined,
          letterSpacing: letterSpacing || undefined,
          lineHeight: lineHeight || 1.2,
          color: "var(--ui-text-1)",
          overflow: "hidden",
          whiteSpace: "nowrap",
          textOverflow: "ellipsis",
        }}
      >
        The quick brown fox
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        <p
          style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-secondary)",
            fontWeight: 500,
            color: "var(--ui-text-1)",
            margin: 0,
          }}
        >
          {rule.name}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
          {fontFamily && <MetaChip label={fontFamily} />}
          {fontSize && <MetaChip label={fontSize} />}
          {fontWeight && <MetaChip label={`wt ${fontWeight}`} />}
          {fontStyle && fontStyle !== "normal" && <MetaChip label={fontStyle} />}
          {letterSpacing && <MetaChip label={`ls ${letterSpacing}`} />}
          {rule.layer != null && (
            <MetaChip label={LAYER_LABELS[rule.layer] ?? `L${rule.layer}`} accent />
          )}
        </div>
        {rule.description && (
          <p
            style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-secondary)",
              color: "var(--ui-text-2)",
              margin: 0,
            }}
          >
            {rule.description}
          </p>
        )}
        {fontHint && (
          <p style={{ margin: 0, fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>
            {fontHint}{" "}
            <a
              href="/memory?tab=brand-profile"
              style={{ color: "var(--primary-500)", textDecoration: "none" }}
              onClick={(e) => e.stopPropagation()}
            >
              Upload →
            </a>
          </p>
        )}
      </div>
    </div>
  );
}

// ── ColourCard ────────────────────────────────────────────────────────────────

function ColourCard({
  rule,
  onSelect,
}: {
  rule: TokenRule;
  onSelect?: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const hex = isHex(rule.value)
    ? rule.value
    : getProp(rule, "color") || getProp(rule, "hex") || "";
  const hasHex = !!hex;
  const lum = hasHex ? hexLuminance(hex) : 0.5;
  const textOnColour = lum > 0.35 ? "rgba(0,0,0,0.7)" : "rgba(255,255,255,0.85)";

  return (
    <div
      onClick={onSelect}
      onMouseEnter={() => onSelect && setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        border: `1px solid ${hovered && onSelect ? "var(--primary-500)" : "var(--ui-border)"}`,
        borderRadius: "var(--radius-md, 12px)",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        cursor: onSelect ? "pointer" : "default",
        transition: "border-color 0.15s, box-shadow 0.15s",
        boxShadow:
          hovered && onSelect
            ? "0 0 0 3px color-mix(in srgb, var(--primary-500) 10%, transparent)"
            : "none",
      }}
    >
      {/* 64px swatch */}
      <div style={{ height: "64px", display: "flex" }}>
        {hasHex ? (
          <>
            <div
              style={{
                width: "32px",
                flexShrink: 0,
                background: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRight: "1px solid var(--ui-border)",
              }}
            >
              <div
                style={{
                  width: "16px",
                  height: "16px",
                  borderRadius: "50%",
                  background: hex,
                  border: "1px solid rgba(0,0,0,0.1)",
                }}
              />
            </div>
            <div
              style={{
                flex: 1,
                background: hex,
                display: "flex",
                alignItems: "flex-end",
                padding: "5px 8px",
              }}
            >
              <span
                style={{
                  fontFamily: "var(--font-jetbrains)",
                  fontSize: "var(--text-micro)",
                  color: textOnColour,
                }}
              >
                {hex.toUpperCase()}
              </span>
            </div>
            <div
              style={{
                width: "32px",
                flexShrink: 0,
                background: "#18181b",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderLeft: "1px solid rgba(255,255,255,0.08)",
              }}
            >
              <div
                style={{
                  width: "16px",
                  height: "16px",
                  borderRadius: "50%",
                  background: hex,
                  border: "1px solid rgba(255,255,255,0.15)",
                }}
              />
            </div>
          </>
        ) : (
          <div
            style={{
              flex: 1,
              background: "var(--ui-fill-3)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <span
              style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-micro)",
                color: "var(--ui-text-2)",
              }}
            >
              {rule.value || "No value"}
            </span>
          </div>
        )}
      </div>
      <div style={{ padding: "10px 12px", display: "flex", flexDirection: "column", gap: "3px" }}>
        <p
          style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-small)",
            fontWeight: 500,
            color: "var(--ui-text-1)",
            margin: 0,
            overflow: "hidden",
            whiteSpace: "nowrap",
            textOverflow: "ellipsis",
          }}
        >
          {rule.name}
        </p>
        {rule.description && (
          <p
            style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-secondary)",
              color: "var(--ui-text-2)",
              margin: 0,
            }}
          >
            {rule.description}
          </p>
        )}
      </div>
    </div>
  );
}

// ── GenericTokenCard ──────────────────────────────────────────────────────────

function GenericTokenCard({
  rule,
  onSelect,
  compact,
}: {
  rule: TokenRule;
  onSelect?: () => void;
  compact?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onClick={onSelect}
      onMouseEnter={() => onSelect && setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        border: `1px solid ${hovered && onSelect ? "var(--primary-500)" : "var(--ui-border)"}`,
        borderRadius: "var(--radius-md, 12px)",
        padding: compact ? "12px" : "16px",
        display: "flex",
        flexDirection: "column",
        gap: "4px",
        cursor: onSelect ? "pointer" : "default",
        transition: "border-color 0.15s, box-shadow 0.15s",
        boxShadow:
          hovered && onSelect
            ? "0 0 0 3px color-mix(in srgb, var(--primary-500) 10%, transparent)"
            : "none",
      }}
    >
      <p
        style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-secondary)",
          fontWeight: 500,
          color: "var(--ui-text-1)",
          margin: 0,
          overflow: "hidden",
          whiteSpace: "nowrap",
          textOverflow: "ellipsis",
        }}
      >
        {rule.name}
      </p>
      <span
        style={{
          fontFamily: "var(--font-jetbrains)",
          fontSize: "var(--text-small)",
          color: "var(--ui-text-2)",
          overflow: "hidden",
          whiteSpace: "nowrap",
          textOverflow: "ellipsis",
        }}
      >
        {rule.value}
      </span>
      <span
        style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-micro)",
          color: "var(--ui-text-2)",
        }}
      >
        {rule.category}
      </span>
    </div>
  );
}

// ── SectionHeading ────────────────────────────────────────────────────────────

function SectionHeading({ title, count }: { title: string; count: number }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: "8px", marginBottom: "16px" }}>
      <h3
        style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-section)",
          fontWeight: 500,
          color: "var(--ui-text-1)",
          margin: 0,
        }}
      >
        {title}
      </h3>
      <span
        style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-small)",
          color: "var(--ui-text-2)",
        }}
      >
        {count}
      </span>
    </div>
  );
}

// ── Group label style (shared) ────────────────────────────────────────────────

const groupLabelStyle: React.CSSProperties = {
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-small)",
  fontWeight: 500,
  color: "var(--ui-text-2)",
  textTransform: "uppercase",
  letterSpacing: "0.08em",
  margin: "0 0 var(--0-75, 12px) 0",
};

// ── EmptyState ────────────────────────────────────────────────────────────────

function EmptyState({ message, sub, icon }: { message: string; sub?: string; icon?: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "40px 24px",
        gap: "12px",
        border: "1px dashed var(--ui-border)",
        borderRadius: "var(--radius-md, 12px)",
      }}
    >
      {icon && (
        <span
          className="material-symbols-rounded"
          style={{ fontSize: "var(--text-section)", color: "var(--ui-text-2)" }}
        >
          {icon}
        </span>
      )}
      <p
        style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-secondary)",
          fontWeight: 500,
          color: "var(--ui-text-2)",
          margin: 0,
          textAlign: "center",
        }}
      >
        {message}
      </p>
      {sub && (
        <p
          style={{
            fontFamily: "var(--font-lora)",
            fontSize: "var(--text-secondary)",
            color: "var(--ui-text-2)",
            margin: 0,
            textAlign: "center",
            maxWidth: "400px",
          }}
        >
          {sub}
        </p>
      )}
    </div>
  );
}

// ── TokenCard (router) ────────────────────────────────────────────────────────

function TokenCard({
  rule,
  onSelect,
  compact,
}: {
  rule: TokenRule;
  onSelect?: () => void;
  compact?: boolean;
}) {
  if (rule.category === "Typography") return <TypographyCard rule={rule} onSelect={onSelect} />;
  if (rule.category === "Colors") return <ColourCard rule={rule} onSelect={onSelect} />;
  return <GenericTokenCard rule={rule} onSelect={onSelect} compact={compact} />;
}

// ── ConfidenceDot ─────────────────────────────────────────────────────────────

const CONFIDENCE_COLORS: Record<string, string> = {
  high: "#10b981",
  medium: "#f59e0b",
  low: "#94a3b8",
};

// ── SuggestionReviewFlow ──────────────────────────────────────────────────────

function SuggestionReviewFlow({
  suggestions,
  projectId,
  onExit,
  showToast,
}: {
  suggestions: RelationshipSuggestionRecord[];
  projectId: string;
  onExit: () => void;
  showToast: (msg: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [acting, setActing] = useState(false);

  const done = index >= suggestions.length;
  const current = done ? null : suggestions[index];
  const prevType = index > 0 ? suggestions[index - 1].relationshipType : null;
  const isNewSection = current && current.relationshipType !== prevType;

  async function act(suggestionId: string, action: "accept" | "dismiss") {
    if (acting) return;
    setActing(true);
    try {
      await fetch(
        `/api/projects/${projectId}/relationship-suggestions/${suggestionId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ action }),
        }
      );
      if (action === "accept") showToast("Relationship added");
    } catch {
      showToast("Something went wrong");
    }
    setIndex((i) => i + 1);
    setActing(false);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (acting) return;
      if (e.key === "Escape") { onExit(); return; }
      if (!current) return;
      if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        act(current._id, "accept");
      }
      if (e.key === "ArrowLeft" || e.key === "Backspace") {
        e.preventDefault();
        act(current._id, "dismiss");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, acting, done]);

  // Completion card
  if (done) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "16px",
          padding: "64px 24px",
          textAlign: "center",
          border: "1px dashed var(--ui-border)",
          borderRadius: "var(--radius-md, 12px)",
        }}
      >
        <span
          className="material-symbols-rounded"
          style={{ fontSize: "32px", color: "var(--primary-500)" }}
        >
          check_circle
        </span>
        <p
          style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-section)",
            fontWeight: 500,
            color: "var(--ui-text-1)",
            margin: 0,
          }}
        >
          All caught up
        </p>
        <p
          style={{
            fontFamily: "var(--font-lora)",
            fontStyle: "italic",
            fontSize: "var(--text-secondary)",
            color: "var(--ui-text-2)",
            margin: 0,
            maxWidth: "360px",
          }}
        >
          Accepted relationships are now visible in the composition graph.
        </p>
        <Button variant="ghost" icon="arrow_back" iconPosition="left" onClick={onExit}>
          Back to overview
        </Button>
      </div>
    );
  }

  const relStyle = REL_STYLES[current!.relationshipType];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <button
            type="button"
            onClick={onExit}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              background: "var(--ui-fill-1)",
              border: "1px solid var(--ui-border)",
              borderRadius: "var(--radius-pill, 999px)",
              padding: "6px 12px",
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-small)",
              color: "var(--ui-text-2)",
              cursor: "pointer",
            }}
          >
            <span className="material-symbols-rounded" style={{ fontSize: 14 }}>
              arrow_back
            </span>
            Overview
          </button>
          {isNewSection && index > 0 && (
            <span
              style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-small)",
                fontWeight: 500,
                color: relStyle.color,
                padding: "4px 10px",
                borderRadius: "999px",
                background: `color-mix(in srgb, ${relStyle.color} 10%, transparent)`,
                border: `1px solid color-mix(in srgb, ${relStyle.color} 25%, transparent)`,
              }}
            >
              {relStyle.label}
            </span>
          )}
        </div>
        <span
          style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-small)",
            color: "var(--ui-text-2)",
          }}
        >
          {index + 1} / {suggestions.length}
        </span>
      </div>

      {/* Token pair */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 80px 1fr",
          gap: "12px",
          alignItems: "center",
        }}
      >
        <div>
          {current!.sourceToken ? (
            <TokenCard rule={current!.sourceToken} />
          ) : (
            <div
              style={{
                padding: "20px",
                border: "1px dashed var(--ui-border)",
                borderRadius: "var(--radius-md, 12px)",
                textAlign: "center",
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-small)",
                color: "var(--ui-text-2)",
              }}
            >
              Token removed
            </div>
          )}
        </div>

        {/* Connector */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "6px",
          }}
        >
          <div
            style={{
              width: "8px",
              height: "8px",
              borderRadius: "50%",
              background: relStyle.color,
              flexShrink: 0,
            }}
          />
          <div
            style={{
              width: "2px",
              flex: 1,
              minHeight: "24px",
              background: `color-mix(in srgb, ${relStyle.color} 40%, transparent)`,
              borderRadius: "1px",
            }}
          />
          <span
            style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "10px",
              fontWeight: 500,
              color: relStyle.color,
              textAlign: "center",
              lineHeight: 1.2,
              maxWidth: "72px",
              wordBreak: "break-word",
            }}
          >
            {relStyle.label.toLowerCase()}
          </span>
          <div
            style={{
              width: "2px",
              flex: 1,
              minHeight: "24px",
              background: `color-mix(in srgb, ${relStyle.color} 40%, transparent)`,
              borderRadius: "1px",
            }}
          />
          <div
            style={{
              width: "8px",
              height: "8px",
              borderRadius: "50%",
              background: relStyle.color,
              flexShrink: 0,
            }}
          />
        </div>

        <div>
          {current!.targetToken ? (
            <TokenCard rule={current!.targetToken} />
          ) : (
            <div
              style={{
                padding: "20px",
                border: "1px dashed var(--ui-border)",
                borderRadius: "var(--radius-md, 12px)",
                textAlign: "center",
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-small)",
                color: "var(--ui-text-2)",
              }}
            >
              Token removed
            </div>
          )}
        </div>
      </div>

      {/* Rationale + notes */}
      <div
        style={{
          padding: "16px 20px",
          borderRadius: "var(--radius-md, 12px)",
          border: "1px solid var(--ui-border)",
          background: "var(--ui-fill-1)",
          display: "flex",
          flexDirection: "column",
          gap: "10px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <div
            style={{
              width: "8px",
              height: "8px",
              borderRadius: "50%",
              background: CONFIDENCE_COLORS[current!.confidence] ?? "var(--ui-text-2)",
              flexShrink: 0,
            }}
          />
          <span
            style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-micro)",
              color: "var(--ui-text-2)",
              textTransform: "capitalize",
            }}
          >
            {current!.confidence} confidence
          </span>
        </div>
        <p
          style={{
            fontFamily: "var(--font-lora)",
            fontStyle: "italic",
            fontSize: "var(--text-secondary)",
            color: "var(--ui-text-1)",
            margin: 0,
            lineHeight: 1.6,
          }}
        >
          {current!.rationale}
        </p>
        {(current!.accessibilityNote || current!.styleNote) && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", paddingTop: "4px" }}>
            {current!.accessibilityNote && (
              <MetaChip label={`♿ ${current!.accessibilityNote}`} />
            )}
            {current!.styleNote && <MetaChip label={current!.styleNote} />}
          </div>
        )}
      </div>

      {/* Actions */}
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          gap: "8px",
          alignItems: "center",
        }}
      >
        <span
          style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-micro)",
            color: "var(--ui-text-2)",
            marginRight: "auto",
          }}
        >
          ← dismiss · accept →
        </span>
        <Button
          variant="ghost"
          loading={acting}
          onClick={() => act(current!._id, "dismiss")}
        >
          Dismiss
        </Button>
        <Button
          variant="primary"
          loading={acting}
          onClick={() => act(current!._id, "accept")}
        >
          Accept
        </Button>
      </div>
    </div>
  );
}

// ── AddRelationshipModal ──────────────────────────────────────────────────────

const SELECT_STYLE: React.CSSProperties = {
  width: "100%",
  border: "1px solid var(--ui-border)",
  borderRadius: "8px",
  padding: "10px 14px",
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-secondary)",
  background: "var(--ui-fill-1)",
  color: "var(--ui-text-1)",
  outline: "none",
  appearance: "none",
  WebkitAppearance: "none",
  cursor: "pointer",
};

const FIELD_LABEL: React.CSSProperties = {
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-secondary)",
  fontWeight: 500,
  color: "var(--ui-text-1)",
  display: "block",
  marginBottom: "6px",
};

function AddRelationshipModal({
  allTokens,
  projectId,
  prefilledSourceId,
  onClose,
  onSaved,
}: {
  allTokens: TokenRule[];
  projectId: string;
  prefilledSourceId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const sourceToken = allTokens.find((t) => t._id === prefilledSourceId);
  const [targetId, setTargetId] = useState("");
  const [relType, setRelType] = useState<RelType>("works_well_with");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const targetOptions = allTokens.filter((t) => t._id !== prefilledSourceId);

  async function handleSubmit() {
    setError("");
    if (!targetId) {
      setError("Please select a target token.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/token-relationships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          projectId,
          sourceTokenId: prefilledSourceId,
          targetTokenId: targetId,
          relationshipType: relType,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError((data as { error?: string }).error ?? "Failed to save.");
        return;
      }
      onSaved();
      onClose();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        zIndex: 50,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: "var(--ui-bg-1)",
          borderRadius: "var(--modal-radius, 16px)",
          border: "1px solid var(--ui-border)",
          padding: "24px",
          width: "100%",
          maxWidth: "440px",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2
            style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-section)",
              fontWeight: 500,
              color: "var(--ui-text-1)",
              margin: 0,
            }}
          >
            Add relationship
          </h2>
          <IconButton icon="close" onClick={onClose} />
        </div>

        {sourceToken && (
          <div
            style={{
              padding: "10px 14px",
              borderRadius: "8px",
              background: "var(--ui-fill-3)",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <span
              style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-small)",
                color: "var(--ui-text-2)",
              }}
            >
              From:
            </span>
            <span
              style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-secondary)",
                fontWeight: 500,
                color: "var(--ui-text-1)",
              }}
            >
              {sourceToken.name}
            </span>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <label style={FIELD_LABEL}>Relationship type</label>
            <select
              value={relType}
              onChange={(e) => setRelType(e.target.value as RelType)}
              style={SELECT_STYLE}
            >
              {(Object.entries(REL_STYLES) as [RelType, (typeof REL_STYLES)[RelType]][]).map(
                ([type, style]) => (
                  <option key={type} value={type}>
                    {style.label}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label style={FIELD_LABEL}>Target token</label>
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              style={SELECT_STYLE}
            >
              <option value="">Select a token…</option>
              {targetOptions.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name} ({t.category})
                </option>
              ))}
            </select>
          </div>

          {error && (
            <p
              style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-small)",
                color: "var(--color-destructive)",
                margin: 0,
              }}
            >
              {error}
            </p>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={submitting} onClick={handleSubmit}>
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── TokenRelationshipView ─────────────────────────────────────────────────────

function TokenRelationshipView({
  token,
  allTokens,
  relationships,
  projectId,
  onBack,
  onRefresh,
  showToast,
}: {
  token: TokenRule;
  allTokens: TokenRule[];
  relationships: TokenRelationship[];
  projectId: string;
  onBack: () => void;
  onRefresh: () => void;
  showToast: (msg: string) => void;
}) {
  const [showAddRel, setShowAddRel] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const connectedRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [svgDims, setSvgDims] = useState({ w: 0, h: 0 });
  const [connectorPaths, setConnectorPaths] = useState<ConnectorPath[]>([]);

  const tokenRels = relationships.filter(
    (r) => r.sourceTokenId === token._id || r.targetTokenId === token._id
  );

  const connectedEntries = tokenRels.map((rel) => {
    const connectedId =
      rel.sourceTokenId === token._id ? rel.targetTokenId : rel.sourceTokenId;
    const connectedToken = allTokens.find((t) => t._id === connectedId) ?? null;
    return { rel, connectedId, connectedToken };
  });

  const relKey = tokenRels
    .map((r) => r._id)
    .sort()
    .join(",");

  function computeConnectors() {
    const container = containerRef.current;
    const hero = heroRef.current;
    if (!container || !hero) return;

    const cr = container.getBoundingClientRect();
    const hr = hero.getBoundingClientRect();

    const heroX = hr.left - cr.left + hr.width / 2;
    const heroY = hr.bottom - cr.top;

    const paths: ConnectorPath[] = [];
    for (const { rel, connectedId } of connectedEntries) {
      const cardEl = connectedRefs.current.get(connectedId);
      if (!cardEl) continue;
      const cardR = cardEl.getBoundingClientRect();
      const cx = cardR.left - cr.left + cardR.width / 2;
      const cy = cardR.top - cr.top;
      const d = `M ${heroX} ${heroY} C ${heroX} ${heroY + 60} ${cx} ${cy - 60} ${cx} ${cy}`;
      paths.push({
        id: rel._id,
        d,
        midX: (heroX + cx) / 2,
        midY: (heroY + cy) / 2,
        type: rel.relationshipType,
      });
    }

    setSvgDims({ w: container.offsetWidth, h: container.offsetHeight });
    setConnectorPaths(paths);
  }

  useEffect(() => {
    const raf = requestAnimationFrame(computeConnectors);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [relKey]);

  useEffect(() => {
    const observer = new ResizeObserver(() => requestAnimationFrame(computeConnectors));
    const el = containerRef.current;
    if (el) observer.observe(el);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      await fetch(`/api/token-relationships/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      onRefresh();
      showToast("Relationship removed");
    } catch {
      showToast("Failed to remove relationship");
    } finally {
      setDeletingId(null);
    }
  }

  const hasConnections = connectedEntries.some((e) => e.connectedToken !== null);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>

      {/* Canvas */}
      <div
        ref={containerRef}
        style={{
          position: "relative",
          borderRadius: "var(--radius-md, 12px)",
          border: "1px solid var(--ui-border)",
          backgroundImage:
            "radial-gradient(circle, var(--ui-border) 1.5px, transparent 1.5px)",
          backgroundSize: "24px 24px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: "64px 24px 32px",
          gap: "0",
          minHeight: "320px",
          overflow: "hidden",
        }}
      >
        {/* Back button — inside canvas, top-left */}
        <button
          type="button"
          onClick={onBack}
          style={{
            position: "absolute",
            top: "var(--1, 16px)",
            left: "var(--1, 16px)",
            zIndex: 10,
            display: "flex",
            alignItems: "center",
            gap: "var(--0-375, 6px)",
            background: "var(--ui-fill-1)",
            border: "1px solid var(--ui-border)",
            borderRadius: "var(--radius-pill, 999px)",
            padding: "var(--0-375, 6px) var(--0-75, 12px)",
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-small)",
            color: "var(--ui-text-2)",
            cursor: "pointer",
          }}
        >
          <span className="material-symbols-rounded" style={{ fontSize: 14 }}>
            arrow_back
          </span>
          Overview
        </button>
        {/* SVG connector layer */}
        <svg
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            pointerEvents: "none",
            zIndex: 1,
            overflow: "visible",
          }}
          width={svgDims.w}
          height={svgDims.h}
        >
          <defs>
            {(Object.keys(REL_STYLES) as RelType[]).map((type) => (
              <marker
                key={type}
                id={`rv-${type}`}
                markerWidth="7"
                markerHeight="7"
                refX="5"
                refY="3.5"
                orient="auto"
              >
                <polygon
                  points="0 0, 7 3.5, 0 7"
                  fill={REL_STYLES[type].color}
                  opacity={0.7}
                />
              </marker>
            ))}
          </defs>
          {connectorPaths.map((c) => {
            const style = REL_STYLES[c.type];
            return (
              <g key={c.id}>
                <path
                  d={c.d}
                  fill="none"
                  stroke={style.color}
                  strokeWidth={1.5}
                  strokeDasharray={
                    style.dasharray === "none" ? undefined : style.dasharray
                  }
                  strokeOpacity={0.8}
                  markerEnd={`url(#rv-${c.type})`}
                />
                <text
                  x={c.midX}
                  y={c.midY - 7}
                  textAnchor="middle"
                  style={{
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--text-micro, 10px)",
                    fill: style.color,
                  }}
                >
                  {style.label.toLowerCase()}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Hero card */}
        <div
          ref={heroRef}
          style={{
            position: "relative",
            zIndex: 2,
            width: "100%",
            maxWidth: "480px",
          }}
        >
          <TokenCard rule={token} />
        </div>

        {/* Connected cards row — scrollable */}
        {hasConnections && (
          <div
            style={{
              position: "relative",
              zIndex: 2,
              marginTop: "80px",
              width: "100%",
              overflowX: "auto",
              scrollbarWidth: "none",
              paddingBottom: "var(--1, 16px)",
            }}
          >
            <div
              style={{
                display: "flex",
                gap: "var(--section-gap, 24px)",
                width: "max-content",
                margin: "0 auto",
              }}
            >
              {connectedEntries.map(({ rel, connectedId, connectedToken }) => {
                if (!connectedToken) return null;
                return (
                  <div
                    key={`${rel._id}-${connectedId}`}
                    ref={(el) => {
                      if (el) connectedRefs.current.set(connectedId, el);
                      else connectedRefs.current.delete(connectedId);
                    }}
                    style={{ minWidth: "200px", maxWidth: "200px", flexShrink: 0 }}
                  >
                    <TokenCard rule={connectedToken} />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* No connections empty state */}
        {!hasConnections && (
          <div
            style={{
              position: "relative",
              zIndex: 2,
              marginTop: "48px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "12px",
              maxWidth: "400px",
              textAlign: "center",
            }}
          >
            <span
              className="material-symbols-rounded"
              style={{ fontSize: "var(--text-section)", color: "var(--ui-text-2)" }}
            >
              account_tree
            </span>
            <p
              style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-secondary)",
                fontWeight: 500,
                color: "var(--ui-text-2)",
                margin: 0,
              }}
            >
              No relationships defined yet.
            </p>
            <p
              style={{
                fontFamily: "var(--font-lora)",
                fontSize: "var(--text-secondary)",
                color: "var(--ui-text-2)",
                margin: 0,
              }}
            >
              Add pairings to help Vira understand how your tokens work together.
            </p>
            <Button
              variant="ghost"
              icon="add"
              iconPosition="left"
              onClick={() => setShowAddRel(true)}
            >
              Add relationship
            </Button>
          </div>
        )}

        {/* Add button below connected cards */}
        {hasConnections && (
          <div style={{ position: "relative", zIndex: 2, marginTop: "24px" }}>
            <Button
              variant="ghost"
              icon="add"
              iconPosition="left"
              onClick={() => setShowAddRel(true)}
            >
              Add relationship
            </Button>
          </div>
        )}
      </div>

      {/* Relationship list */}
      {tokenRels.length > 0 && (
        <div
          style={{
            border: "1px solid var(--ui-border)",
            borderRadius: "var(--radius-md, 12px)",
            overflow: "hidden",
          }}
        >
          {tokenRels.map((rel, idx) => {
            const style = REL_STYLES[rel.relationshipType];
            const sourceToken = allTokens.find((t) => t._id === rel.sourceTokenId);
            const targetToken = allTokens.find((t) => t._id === rel.targetTokenId);
            return (
              <div
                key={rel._id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "10px 16px",
                  borderBottom:
                    idx < tokenRels.length - 1
                      ? "1px solid var(--ui-border)"
                      : "none",
                }}
              >
                <div
                  style={{
                    width: "7px",
                    height: "7px",
                    borderRadius: "50%",
                    background: style.color,
                    flexShrink: 0,
                  }}
                />
                <div
                  style={{
                    display: "flex",
                    flex: 1,
                    alignItems: "center",
                    gap: "6px",
                    minWidth: 0,
                    overflow: "hidden",
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-jakarta)",
                      fontSize: "var(--text-small)",
                      color: "var(--ui-text-1)",
                      fontWeight: 500,
                      overflow: "hidden",
                      whiteSpace: "nowrap",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {sourceToken?.name ?? rel.sourceTokenId}
                  </span>
                  <span
                    style={{
                      fontFamily: "var(--font-jakarta)",
                      fontSize: "var(--text-micro)",
                      color: style.color,
                      fontWeight: 500,
                      whiteSpace: "nowrap",
                      flexShrink: 0,
                    }}
                  >
                    {style.label.toLowerCase()}
                  </span>
                  <span
                    style={{
                      fontFamily: "var(--font-jakarta)",
                      fontSize: "var(--text-small)",
                      color: "var(--ui-text-1)",
                      overflow: "hidden",
                      whiteSpace: "nowrap",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {targetToken?.name ?? rel.targetTokenId}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(rel._id)}
                  disabled={deletingId === rel._id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: "28px",
                    height: "28px",
                    borderRadius: "6px",
                    border: "none",
                    background: "transparent",
                    cursor: deletingId === rel._id ? "not-allowed" : "pointer",
                    color: "var(--ui-text-2)",
                    opacity: deletingId === rel._id ? 0.4 : 1,
                    flexShrink: 0,
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "var(--ui-fill-3)";
                    e.currentTarget.style.color = "var(--color-destructive)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "transparent";
                    e.currentTarget.style.color = "var(--ui-text-2)";
                  }}
                >
                  <span className="material-symbols-rounded" style={{ fontSize: "16px" }}>
                    close
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Add relationship modal */}
      {showAddRel && (
        <AddRelationshipModal
          allTokens={allTokens}
          projectId={projectId}
          prefilledSourceId={token._id}
          onClose={() => setShowAddRel(false)}
          onSaved={() => {
            onRefresh();
            showToast("Relationship added");
          }}
        />
      )}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

export function CompositionTab({
  projectId,
  addTriggered,
  onAddHandled,
  showToast,
}: {
  projectId: string;
  addTriggered: boolean;
  onAddHandled: () => void;
  showToast: (msg: string) => void;
}) {
  const [tokens, setTokens] = useState<TokenRule[]>([]);
  const [relationships, setRelationships] = useState<TokenRelationship[]>([]);
  const [loadingTokens, setLoadingTokens] = useState(true);
  const [loadingRels, setLoadingRels] = useState(true);
  const [selectedToken, setSelectedToken] = useState<TokenRule | null>(null);
  const [projectFontFamilies, setProjectFontFamilies] = useState<Set<string>>(new Set());
  const [suggestions, setSuggestions] = useState<RelationshipSuggestionRecord[]>([]);
  const [reviewMode, setReviewMode] = useState(false);

  // Load project fonts and build the known-families set.
  useEffect(() => {
    if (!projectId) return;
    loadProjectFonts(projectId)
      .then((families) => setProjectFontFamilies(new Set(families)))
      .catch(() => {});
  }, [projectId]);

  useEffect(() => {
    if (!projectId) return;
    setLoadingTokens(true);
    fetch(`/api/rules?projectId=${projectId}`, { credentials: "include" })
      .then((r) => r.json())
      .then((data) => setTokens(Array.isArray(data) ? data : []))
      .catch(() => setTokens([]))
      .finally(() => setLoadingTokens(false));
  }, [projectId]);

  useEffect(() => {
    if (!projectId) return;
    fetchRelationships();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  function fetchRelationships() {
    setLoadingRels(true);
    fetch(`/api/token-relationships?projectId=${projectId}`, { credentials: "include" })
      .then((r) => r.json())
      .then((data) => setRelationships(Array.isArray(data) ? data : []))
      .catch(() => setRelationships([]))
      .finally(() => setLoadingRels(false));
  }

  useEffect(() => {
    if (!projectId) return;
    fetch(`/api/projects/${projectId}/relationship-suggestions`, { credentials: "include" })
      .then((r) => r.json())
      .then((data: { suggestions?: RelationshipSuggestionRecord[] }) => {
        setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
      })
      .catch(() => setSuggestions([]));
  }, [projectId]);

  // addTriggered is kept in the interface for compatibility; the header button
  // is removed from the composition tab in memory/page.tsx (Part 5), so this
  // effect will not fire in normal usage.
  useEffect(() => {
    if (addTriggered) {
      onAddHandled();
    }
  }, [addTriggered]);

  const typographyTokens = tokens.filter((t) => t.category === "Typography");
  const colourTokens = tokens.filter((t) => t.category === "Colors");

  // Inject Google Fonts for any known families found in the token set.
  useEffect(() => {
    for (const token of typographyTokens) {
      const family = getProp(token, "font-family") || getProp(token, "fontFamily") || "";
      if (family && KNOWN_GOOGLE_FONTS.has(family)) injectGoogleFont(family);
    }
  }, [typographyTokens]);

  if (loadingTokens || loadingRels) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "320px",
        }}
      >
        <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
      </div>
    );
  }

  // ── Suggestion review mode ──
  if (reviewMode) {
    return (
      <div style={{ padding: "var(--1-5, 24px)" }}>
        <SuggestionReviewFlow
          suggestions={suggestions}
          projectId={projectId}
          onExit={() => setReviewMode(false)}
          showToast={showToast}
        />
      </div>
    );
  }

  // ── Relationship view (single token) ──
  if (selectedToken) {
    return (
      <TokenRelationshipView
        token={selectedToken}
        allTokens={tokens}
        relationships={relationships}
        projectId={projectId}
        onBack={() => setSelectedToken(null)}
        onRefresh={fetchRelationships}
        showToast={showToast}
      />
    );
  }

  // ── Overview ──
  return (
    <div style={{ padding: "var(--1-5, 24px)", display: "flex", flexDirection: "column", gap: "40px" }}>

      {/* Suggestion banner */}
      {suggestions.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            padding: "12px 16px 12px 20px",
            borderRadius: "var(--radius-md, 12px)",
            background: "color-mix(in srgb, var(--primary-500) 8%, transparent)",
            border: "0.8px solid color-mix(in srgb, var(--primary-500) 25%, transparent)",
            borderLeft: "3px solid var(--primary-500)",
          }}
        >
          <span
            className="material-symbols-rounded"
            style={{ fontSize: "18px", color: "var(--primary-500)", flexShrink: 0 }}
          >
            auto_awesome
          </span>
          <p
            style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-secondary)",
              color: "var(--ui-text-1)",
              margin: 0,
              flex: 1,
            }}
          >
            Claude found{" "}
            <strong style={{ fontWeight: 600 }}>{suggestions.length}</strong> suggested{" "}
            {suggestions.length === 1 ? "pairing" : "pairings"} to review
          </p>
          <button
            type="button"
            onClick={() => setReviewMode(true)}
            style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-secondary)",
              fontWeight: 500,
              color: "var(--primary-500)",
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: "0",
              whiteSpace: "nowrap",
            }}
          >
            Start review →
          </button>
        </div>
      )}

      {/* Typography section */}
      <div style={{ padding: "0 0" }}>
        <SectionHeading title="Typography" count={typographyTokens.length} />
        {typographyTokens.length === 0 ? (
          <EmptyState
            icon="text_fields"
            message="No typography tokens"
            sub="Add Typography tokens in the Tokens tab to see specimens here."
          />
        ) : (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {groupBy(typographyTokens, inferTypographyRole).map(
              ([role, rules], groupIdx) => (
                <div
                  key={role}
                  style={{ marginTop: groupIdx === 0 ? 0 : "var(--1-5, 24px)" }}
                >
                  <p style={{ ...groupLabelStyle, marginBottom: "var(--0-75, 12px)" }}>
                    {role}
                  </p>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: gridColsForRole(role),
                      gap: "var(--section-gap, 16px)",
                    }}
                  >
                    {rules.map((rule) => {
                      const family = getProp(rule, "font-family") || getProp(rule, "fontFamily") || "";
                      return (
                        <TypographyCard
                          key={rule._id}
                          rule={rule}
                          onSelect={() => setSelectedToken(rule)}
                          fontHint={getFontHint(family, projectFontFamilies)}
                        />
                      );
                    })}
                  </div>
                </div>
              )
            )}
          </div>
        )}
      </div>

      {/* Colours section */}
      <div>
        <SectionHeading title="Colours" count={colourTokens.length} />
        {colourTokens.length === 0 ? (
          <EmptyState
            icon="palette"
            message="No colour tokens"
            sub="Add Colors tokens in the Tokens tab to see swatches here."
          />
        ) : (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {groupBy(colourTokens, inferColourRole).map(([role, rules], groupIdx) => (
              <div
                key={role}
                style={{ marginTop: groupIdx === 0 ? 0 : "var(--1-5, 24px)" }}
              >
                <p style={{ ...groupLabelStyle, marginBottom: "var(--0-75, 12px)" }}>
                  {role}
                </p>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
                    gap: "var(--card-gap, 12px)",
                  }}
                >
                  {rules.map((rule) => (
                    <ColourCard
                      key={rule._id}
                      rule={rule}
                      onSelect={() => setSelectedToken(rule)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default CompositionTab;
