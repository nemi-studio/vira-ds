"use client";

import { useState, useEffect, useRef } from "react";
import { Button, Chip, IconButton } from "@/components/ui";
import { ColorCard } from "@/components/ui/ColorTokenGrid";

// ── Font detection constants ──────────────────────────────────────────────────

const KNOWN_GOOGLE_FONTS = new Set([
  "Roboto", "Inter", "Plus Jakarta Sans", "Lora", "Open Sans",
  "Montserrat", "Raleway", "Poppins",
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


function groupBy<T>(arr: T[], fn: (t: T) => string): [string, T[]][] {
  const map: Record<string, T[]> = {};
  for (const item of arr) {
    const key = fn(item);
    (map[key] ??= []).push(item);
  }
  return Object.entries(map);
}


const LAYER_LABELS: Record<number, string> = { 1: "Core", 2: "System", 3: "Expression" };

// ── Suggestion table styles ───────────────────────────────────────────────────

const REL_CHIP_STYLE: Record<RelType, React.CSSProperties> = {
  works_well_with:  { color: "var(--relationship-positive)", background: "var(--relationship-positive-subtle)", border: "1px solid var(--relationship-positive)" },
  doesnt_work_with: { color: "var(--relationship-negative)", background: "var(--relationship-negative-subtle)", border: "1px solid var(--relationship-negative)" },
  derived_from:     { color: "var(--relationship-neutral)",  background: "var(--relationship-neutral-subtle)",  border: "1px solid var(--relationship-neutral)" },
};

const SUGG_STATUS_STYLE: Record<string, React.CSSProperties> = {
  pending:   { color: "var(--ui-text-2)",             background: "var(--ui-fill-3)",                    border: "1px solid var(--ui-border)" },
  accepted:  { color: "var(--relationship-positive)", background: "var(--relationship-positive-subtle)", border: "1px solid var(--relationship-positive)" },
  dismissed: { color: "var(--ui-text-2)",             background: "var(--ui-fill-3)",                    border: "1px solid var(--ui-border)" },
};

const SUGG_CONFIDENCE: Record<string, { color: string; bg: string; border: string }> = {
  high:   { color: "var(--confidence-high)",   bg: "var(--confidence-high-subtle)",   border: "1px solid var(--confidence-high)" },
  medium: { color: "var(--confidence-medium)", bg: "var(--confidence-medium-subtle)", border: "1px solid var(--confidence-medium)" },
  low:    { color: "var(--confidence-low)",    bg: "var(--confidence-low-subtle)",    border: "1px solid var(--confidence-low)" },
};

const SUGG_TOKEN_CHIP: React.CSSProperties = {
  fontFamily: "var(--font-jetbrains)",
  fontSize: "var(--text-small)",
  color: "var(--ui-text-1)",
  background: "var(--ui-fill-4)",
  borderRadius: "var(--radius-pill)",
  padding: "2px 8px",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  display: "inline-block",
  maxWidth: "100%",
};

function isHexColour(v: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(v.trim());
}

function TokenSwatchChip({ token }: { token: TokenRule | null }) {
  if (!token) return <span style={SUGG_TOKEN_CHIP}>—</span>;
  const hasColour = !!token.value && isHexColour(token.value);
  return (
    <span style={{ ...SUGG_TOKEN_CHIP, display: "inline-flex", alignItems: "center", gap: "6px" }}>
      {hasColour ? (
        <span style={{ display: "inline-block", flexShrink: 0, width: 14, height: 14, borderRadius: "var(--radius-xs)", background: token.value, border: "1px solid var(--ui-border)" }} />
      ) : (
        <span className="material-symbols-rounded" style={{ fontSize: 13, lineHeight: 1, flexShrink: 0 }}>text_fields</span>
      )}
      {token.name}
    </span>
  );
}

// ── SuggestedRelRow ───────────────────────────────────────────────────────────

function SuggestedRelRow({
  suggestion: s,
  localStatus,
  isLast,
  isExpanded,
  onToggle,
  onAct,
}: {
  suggestion: RelationshipSuggestionRecord;
  localStatus: "pending" | "accepted" | "dismissed";
  isLast: boolean;
  isExpanded: boolean;
  onToggle: () => void;
  onAct: (id: string, action: "accept" | "dismiss") => void;
}) {
  const relChip = REL_CHIP_STYLE[s.relationshipType];
  const relLabel = REL_STYLES[s.relationshipType].label;
  const ct = SUGG_CONFIDENCE[s.confidence] ?? SUGG_CONFIDENCE.low;

  return (
    <>
      <div
        onClick={onToggle}
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(80px, 140px) minmax(110px, 150px) minmax(80px, 140px) 1fr 90px 24px",
          gap: "12px",
          padding: "10px 16px",
          alignItems: "center",
          borderBottom: isExpanded || !isLast ? "1px solid var(--ui-border)" : "none",
          background: isExpanded ? "var(--ui-fill-3)" : "var(--ui-fill-2)",
          transition: "background 100ms ease",
          cursor: "pointer",
        }}
      >
        <TokenSwatchChip token={s.sourceToken} />
        <span style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-small)",
          fontWeight: 500,
          borderRadius: "var(--radius-pill)",
          padding: "2px 8px",
          display: "inline-block",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          maxWidth: "100%",
          ...relChip,
        }}>
          {relLabel}
        </span>
        <TokenSwatchChip token={s.targetToken} />
        <span style={{
          fontFamily: "var(--font-lora)",
          fontSize: "var(--text-small)",
          color: "var(--ui-text-2)",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          lineHeight: "var(--line-height-ui)",
        }}>
          {s.rationale || "—"}
        </span>
        <span style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-small)",
          fontWeight: 500,
          borderRadius: "var(--radius-pill)",
          padding: "2px 8px",
          display: "inline-block",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          maxWidth: "100%",
          ...SUGG_STATUS_STYLE[localStatus],
        }}>
          {localStatus === "accepted" ? "Accepted" : localStatus === "dismissed" ? "Dismissed" : "Pending"}
        </span>
        <span
          className="material-symbols-rounded"
          style={{ fontSize: 18, color: "var(--ui-text-2)", transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 150ms ease", userSelect: "none", lineHeight: 1 }}
        >
          expand_more
        </span>
      </div>

      {isExpanded && (
        <div style={{
          marginLeft: "16px",
          borderLeft: "2px solid var(--ui-border)",
          borderBottom: isLast ? "none" : "1px solid var(--ui-border)",
          background: "var(--ui-fill-1)",
          padding: "16px",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <TokenSwatchChip token={s.sourceToken} />
            <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", fontWeight: 500, borderRadius: "var(--radius-pill)", padding: "2px 8px", ...relChip }}>
              {relLabel}
            </span>
            <TokenSwatchChip token={s.targetToken} />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-1)", margin: 0, lineHeight: "var(--line-height-prose)" }}>
              {s.rationale}
            </p>
            {(s.accessibilityNote || s.styleNote) && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {s.accessibilityNote && (
                  <span style={{ display: "inline-flex", alignItems: "flex-start", gap: "4px", fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", fontWeight: 500, padding: "var(--0-25) var(--0-5)", borderRadius: "var(--radius-pill)", background: "var(--ui-fill-3)", color: "var(--ui-text-2)", whiteSpace: "normal" }}>
                    <span className="material-symbols-rounded" style={{ fontSize: 14, lineHeight: 1, flexShrink: 0, marginTop: 1 }}>accessibility</span>
                    {s.accessibilityNote}
                  </span>
                )}
                {s.styleNote && (
                  <span style={{ display: "inline-flex", alignItems: "flex-start", gap: "4px", fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", fontWeight: 500, padding: "var(--0-25) var(--0-5)", borderRadius: "var(--radius-pill)", background: "var(--ui-fill-3)", color: "var(--ui-text-2)", whiteSpace: "normal" }}>
                    <span className="material-symbols-rounded" style={{ fontSize: 14, lineHeight: 1, flexShrink: 0, marginTop: 1 }}>palette</span>
                    {s.styleNote}
                  </span>
                )}
              </div>
            )}
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: ct.bg, border: ct.border, borderRadius: "var(--radius-pill)", padding: "var(--0-25) var(--0-5)", fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: ct.color, textTransform: "capitalize" }}>
              {s.confidence} confidence
            </span>
          </div>

          {localStatus === "pending" && (
            <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
              <button
                onClick={(e) => { e.stopPropagation(); onAct(s._id, "dismiss"); }}
                style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", background: "transparent", border: "1px solid var(--ui-border)", borderRadius: "var(--radius-pill)", padding: "4px 12px", cursor: "pointer", lineHeight: "var(--line-height-ui)" }}
              >
                Dismiss
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); onAct(s._id, "accept"); }}
                style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", fontWeight: 500, color: "var(--relationship-positive)", background: "color-mix(in srgb, var(--relationship-positive) 10%, transparent)", border: "1px solid color-mix(in srgb, var(--relationship-positive) 30%, transparent)", borderRadius: "var(--radius-pill)", padding: "4px 12px", cursor: "pointer", lineHeight: "var(--line-height-ui)" }}
              >
                Accept
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

// ── SuggestedRelationshipsTable ───────────────────────────────────────────────

function SuggestedRelationshipsTable({
  suggestions,
  projectId,
  onStartReview,
}: {
  suggestions: RelationshipSuggestionRecord[];
  projectId: string;
  onStartReview: () => void;
}) {
  const [localActions, setLocalActions] = useState<Record<string, "accepted" | "dismissed">>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (suggestions.length === 0) return null;

  const pendingCount = suggestions.filter((s) => !localActions[s._id]).length;

  async function act(id: string, action: "accept" | "dismiss") {
    setLocalActions((prev) => ({ ...prev, [id]: action === "accept" ? "accepted" : "dismissed" }));
    setExpandedId((prev) => (prev === id ? null : prev));
    try {
      await fetch(`/api/projects/${projectId}/relationship-suggestions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action }),
      });
    } catch {}
  }

  return (
    <div style={{ border: "1px solid var(--ui-border)", borderRadius: "var(--card-radius-list)", overflow: "hidden", display: "flex", flexDirection: "column", maxHeight: "45vh" }}>
      {/* Count header */}
      <div style={{ flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 16px", background: "var(--ui-fill-3)", borderBottom: "1px solid var(--ui-border)" }}>
        <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)" }}>
          {pendingCount} suggested {pendingCount === 1 ? "relationship" : "relationships"} to review
        </span>
        <button
          type="button"
          onClick={onStartReview}
          style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--primary-500)", background: "none", border: "none", cursor: "pointer", padding: 0 }}
        >
          Start review →
        </button>
      </div>
      {/* Column headers */}
      <div style={{ flexShrink: 0, display: "grid", gridTemplateColumns: "minmax(80px, 140px) minmax(110px, 150px) minmax(80px, 140px) 1fr 90px 24px", gap: "12px", padding: "8px 16px", background: "var(--ui-fill-3)", borderBottom: "1px solid var(--ui-border)" }}>
        {["Source", "Relationship", "Target", "Rationale", "Status", ""].map((h) => (
          <span key={h} style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", fontWeight: 500, color: "var(--ui-text-2)" }}>{h}</span>
        ))}
      </div>
      {/* Scrollable rows */}
      <div style={{ overflowY: "auto", flex: "1 1 0" }}>
        {suggestions.map((s, i) => (
          <SuggestedRelRow
            key={s._id}
            suggestion={s}
            localStatus={localActions[s._id] ?? "pending"}
            isLast={i === suggestions.length - 1}
            isExpanded={expandedId === s._id}
            onToggle={() => setExpandedId((prev) => (prev === s._id ? null : s._id))}
            onAct={act}
          />
        ))}
      </div>
    </div>
  );
}

const REL_STYLES: Record<RelType, { label: string; color: string; dasharray: string }> = {
  works_well_with:  { label: "Works well with",   color: "var(--relationship-positive)", dasharray: "none" },
  doesnt_work_with: { label: "Doesn't work with", color: "var(--relationship-negative)", dasharray: "6 4"  },
  derived_from:     { label: "Derived from",       color: "var(--relationship-neutral)",  dasharray: "none" },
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
  simple,
}: {
  rule: TokenRule;
  onSelect?: () => void;
  fontHint?: string;
  simple?: boolean;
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
        padding: "16px",
        background: "var(--ui-fill-2)",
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
        {!simple && (
          <>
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
          </>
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
  relTarget,
}: {
  rule: TokenRule;
  onSelect?: () => void;
  compact?: boolean;
  relTarget?: boolean;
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
      {!relTarget && (
        <span
          style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-micro)",
            color: "var(--ui-text-2)",
          }}
        >
          {rule.category}
        </span>
      )}
    </div>
  );
}

// ── TokenCard (router) ────────────────────────────────────────────────────────

function TokenCard({
  rule,
  onSelect,
  compact,
  relTarget,
}: {
  rule: TokenRule;
  onSelect?: () => void;
  compact?: boolean;
  relTarget?: boolean;
}) {
  if (rule.category === "Typography") return <TypographyCard rule={rule} onSelect={onSelect} simple={relTarget} />;
  if (rule.category === "Colors") return <ColorCard rule={rule} onSelect={onSelect} />;
  return <GenericTokenCard rule={rule} onSelect={onSelect} compact={compact} relTarget={relTarget} />;
}

// ── ConfidenceDot ─────────────────────────────────────────────────────────────

const REL_TOKEN: Record<string, { color: string; bg: string; border: string }> = {
  works_well_with:  { color: "var(--relationship-positive)", bg: "var(--relationship-positive-subtle)", border: "1px solid var(--relationship-positive)" },
  doesnt_work_with: { color: "var(--relationship-negative)", bg: "var(--relationship-negative-subtle)", border: "1px solid var(--relationship-negative)" },
  derived_from:     { color: "var(--relationship-neutral)",  bg: "var(--relationship-neutral-subtle)",  border: "1px solid var(--relationship-neutral)" },
};

const CONFIDENCE_TOKEN: Record<string, { color: string; bg: string; border: string }> = {
  high:   { color: "var(--confidence-high)",   bg: "var(--confidence-high-subtle)",   border: "1px solid var(--confidence-high)" },
  medium: { color: "var(--confidence-medium)", bg: "var(--confidence-medium-subtle)", border: "1px solid var(--confidence-medium)" },
  low:    { color: "var(--confidence-low)",    bg: "var(--confidence-low-subtle)",    border: "1px solid var(--confidence-low)" },
};

// ── SaveLaterButton ───────────────────────────────────────────────────────────

function SaveLaterButton({ acting, onClick }: { acting: boolean; onClick: () => void }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      type="button"
      disabled={acting}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: "none",
        border: "none",
        cursor: acting ? "default" : "pointer",
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-secondary)",
        color: hovered && !acting ? "var(--ui-text-2)" : "var(--ui-text-2)",
        padding: 0,
        opacity: acting ? 0.5 : 1,
      }}
    >
      Save for later
    </button>
  );
}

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


  async function act(suggestionId: string, action: "accept" | "dismiss" | "save_later") {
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
      if (action === "save_later") showToast("Saved for later");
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
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", padding: "var(--section-gap)" }}>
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

      {/* Centred content column */}
      <div style={{ maxWidth: "720px", margin: "0 auto", width: "100%", display: "flex", flexDirection: "column", gap: "20px" }}>

        {/* Token pair */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            marginBottom: "var(--1-25)",
            overflow: "hidden",
          }}
        >
          <div style={{ flex: "1 1 0", minWidth: 0, maxWidth: "420px" }}>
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
          {(() => {
            const rt = REL_TOKEN[current!.relationshipType] ?? REL_TOKEN.derived_from;
            return (
              <div style={{ flexShrink: 0, width: "160px", display: "flex", alignItems: "center" }}>
                <div style={{ flex: 1, height: "1px", background: "var(--ui-border)" }} />
                <span
                  style={{
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--text-small)",
                    color: rt.color,
                    background: rt.bg,
                    border: rt.border,
                    padding: "var(--0-25) var(--0-5)",
                    borderRadius: "var(--radius-pill)",
                    whiteSpace: "nowrap",
                    flexShrink: 0,
                  }}
                >
                  {relStyle.label.toLowerCase()}
                </span>
                <div style={{ flex: 1, height: "1px", background: "var(--ui-border)" }} />
              </div>
            );
          })()}

          <div style={{ flex: "1 1 0", minWidth: 0, maxWidth: "420px" }}>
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
        {(() => {
          const ct = CONFIDENCE_TOKEN[current!.confidence] ?? CONFIDENCE_TOKEN.low;
          return (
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
              <p
                style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-body)",
                  fontWeight: 400,
                  color: "var(--ui-text-1)",
                  margin: 0,
                  lineHeight: 1.6,
                }}
              >
                {current!.rationale}
              </p>
              {(current!.accessibilityNote || current!.styleNote) && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                  {current!.accessibilityNote && (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-secondary)",
                        fontWeight: 500,
                        padding: "var(--0-25) var(--0-5)",
                        borderRadius: "999px",
                        background: "var(--ui-fill-3)",
                        color: "var(--ui-text-2)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <span className="material-symbols-rounded" style={{ fontSize: 14, lineHeight: 1 }}>accessibility</span>
                      {current!.accessibilityNote}
                    </span>
                  )}
                  {current!.styleNote && (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-secondary)",
                        fontWeight: 500,
                        padding: "var(--0-25) var(--0-5)",
                        borderRadius: "999px",
                        background: "var(--ui-fill-3)",
                        color: "var(--ui-text-2)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <span className="material-symbols-rounded" style={{ fontSize: 14, lineHeight: 1 }}>palette</span>
                      {current!.styleNote}
                    </span>
                  )}
                </div>
              )}
              <div>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    background: ct.bg,
                    border: ct.border,
                    borderRadius: "var(--radius-pill)",
                    padding: "var(--0-25) var(--0-5)",
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--text-small)",
                    color: ct.color,
                    textTransform: "capitalize",
                  }}
                >
                  {current!.confidence} confidence
                </span>
              </div>
            </div>
          );
        })()}

        {/* Actions */}
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "8px",
            alignItems: "center",
          }}
        >
          <SaveLaterButton acting={acting} onClick={() => act(current!._id, "save_later")} />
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
  const [activeFilter, setActiveFilter] = useState("All");

  const containerRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const connectedRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [svgDims, setSvgDims] = useState({ w: 0, h: 0 });
  const [connectorPaths, setConnectorPaths] = useState<ConnectorPath[]>([]);

  const tokenRels = relationships.filter(
    (r) => r.sourceTokenId === token._id || r.targetTokenId === token._id
  );

  // Type-pair filter helpers
  function getRelTypePair(rel: TokenRelationship): string {
    const src = allTokens.find((t) => t._id === rel.sourceTokenId);
    const tgt = allTokens.find((t) => t._id === rel.targetTokenId);
    const [a, b] = [src?.category ?? "Other", tgt?.category ?? "Other"].sort();
    return `${a} · ${b}`;
  }

  const uniquePairs = [...new Set(tokenRels.map(getRelTypePair))].sort();
  const showFilterRail = uniquePairs.length > 1;

  const filteredRels = activeFilter === "All"
    ? tokenRels
    : tokenRels.filter((r) => getRelTypePair(r) === activeFilter);

  const connectedEntries = filteredRels.map((rel) => {
    const connectedId =
      rel.sourceTokenId === token._id ? rel.targetTokenId : rel.sourceTokenId;
    const connectedToken = allTokens.find((t) => t._id === connectedId) ?? null;
    return { rel, connectedId, connectedToken };
  });

  // Group by relationship type in canonical order for vertical sections
  const typeOrder: RelType[] = ["works_well_with", "doesnt_work_with", "derived_from"];
  const groupedSections = typeOrder
    .map((type) => ({
      type,
      entries: connectedEntries.filter((e) => e.rel.relationshipType === type),
    }))
    .filter(({ entries }) => entries.length > 0);

  const relKey = filteredRels.map((r) => r._id).sort().join(",");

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
      const d = `M ${heroX} ${heroY} C ${heroX} ${heroY + 50} ${cx} ${cy - 50} ${cx} ${cy}`;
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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px", padding: "var(--section-gap)", overflow: "visible" }}>

      {/* Back nav + Add button */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <button
          type="button"
          onClick={onBack}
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
          <span className="material-symbols-rounded" style={{ fontSize: 14 }}>arrow_back</span>
          Overview
        </button>
        <Button variant="ghost" icon="add" iconPosition="left" onClick={() => setShowAddRel(true)}>
          Add relationship
        </Button>
      </div>

      {/* Filter rail — hidden when only one type-pair */}
      {showFilterRail && (
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <Chip variant="filter" active={activeFilter === "All"} onClick={() => setActiveFilter("All")}>
            All
          </Chip>
          {uniquePairs.map((pair) => (
            <Chip
              key={pair}
              variant="filter"
              active={activeFilter === pair}
              onClick={() => setActiveFilter(pair)}
            >
              {pair}
            </Chip>
          ))}
        </div>
      )}

      {/* Legend */}
      <div style={{ display: "flex", alignItems: "center", gap: "var(--card-gap)", flexWrap: "wrap" }}>
        {(Object.values(REL_STYLES)).map((s) => (
          <div key={s.label} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <svg width="20" height="8" style={{ flexShrink: 0 }}>
              <line
                x1="0" y1="4" x2="20" y2="4"
                style={{ stroke: s.color, strokeWidth: 2, strokeDasharray: s.dasharray === "none" ? undefined : s.dasharray }}
              />
            </svg>
            <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>
              {s.label}
            </span>
          </div>
        ))}
      </div>

      {/* Canvas — vertical layout, height grows with content */}
      <div
        ref={containerRef}
        style={{
          position: "relative",
          borderRadius: "var(--radius-md, 12px)",
          border: "1px solid var(--ui-border)",
          backgroundImage: "radial-gradient(circle, color-mix(in srgb, var(--ui-border) 30%, transparent) 1.5px, transparent 1.5px)",
          backgroundSize: "16px 16px",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: "32px 24px",
          gap: "32px",
        }}
      >
        {/* SVG connector layer */}
        <svg
          style={{ position: "absolute", top: 0, left: 0, pointerEvents: "none", zIndex: 1, overflow: "visible" }}
          width={svgDims.w}
          height={svgDims.h}
        >
          <defs>
            {(Object.keys(REL_STYLES) as RelType[]).map((type) => (
              <marker key={type} id={`rv-${type}`} markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto">
                <polygon points="0 0, 7 3.5, 0 7" style={{ fill: REL_STYLES[type].color }} opacity={0.7} />
              </marker>
            ))}
          </defs>
          {connectorPaths.map((c) => {
            const relStyle = REL_STYLES[c.type];
            return (
              <path
                key={c.id}
                d={c.d}
                fill="none"
                style={{ stroke: relStyle.color }}
                strokeWidth={1.5}
                strokeDasharray={relStyle.dasharray === "none" ? undefined : relStyle.dasharray}
                strokeOpacity={0.6}
                markerEnd={`url(#rv-${c.type})`}
              />
            );
          })}
        </svg>

        {/* Hero card */}
        <div ref={heroRef} style={{ position: "relative", zIndex: 2, width: "100%", maxWidth: "480px" }}>
          <TokenCard rule={token} />
        </div>

        {/* Empty state */}
        {groupedSections.length === 0 && (
          <div style={{ position: "relative", zIndex: 2, display: "flex", flexDirection: "column", alignItems: "center", gap: "12px", maxWidth: "400px", textAlign: "center" }}>
            <span className="material-symbols-rounded" style={{ fontSize: "var(--text-section)", color: "var(--ui-text-2)" }}>
              account_tree
            </span>
            <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-2)", margin: 0 }}>
              No relationships defined yet.
            </p>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0 }}>
              Add pairings to help Vira understand how your tokens work together.
            </p>
          </div>
        )}

        {/* Relationship type sections */}
        {groupedSections.map(({ type, entries }) => (
          <div key={type} style={{ position: "relative", zIndex: 2, width: "100%", display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "12px" }}>
              {entries.map(({ rel, connectedId, connectedToken }) => {
                if (!connectedToken) return null;
                return (
                  <div
                    key={`${rel._id}-${connectedId}`}
                    ref={(el) => {
                      if (el) connectedRefs.current.set(connectedId, el);
                      else connectedRefs.current.delete(connectedId);
                    }}
                  >
                    <TokenCard rule={connectedToken} relTarget />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Relationship list */}
      {filteredRels.length > 0 && (
        <div style={{ border: "1px solid var(--ui-border)", borderRadius: "var(--radius-md, 12px)", overflow: "hidden" }}>
          {filteredRels.map((rel, idx) => {
            const relStyle = REL_STYLES[rel.relationshipType];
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
                  borderBottom: idx < filteredRels.length - 1 ? "1px solid var(--ui-border)" : "none",
                }}
              >
                <div style={{ width: "7px", height: "7px", borderRadius: "50%", background: relStyle.color, flexShrink: 0 }} />
                <div style={{ display: "flex", flex: 1, alignItems: "center", gap: "6px", minWidth: 0, overflow: "hidden" }}>
                  <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-1)", fontWeight: 500, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
                    {sourceToken?.name ?? rel.sourceTokenId}
                  </span>
                  <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-micro)", color: relStyle.color, fontWeight: 500, whiteSpace: "nowrap", flexShrink: 0 }}>
                    {relStyle.label.toLowerCase()}
                  </span>
                  <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-1)", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
                    {targetToken?.name ?? rel.targetTokenId}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(rel._id)}
                  disabled={deletingId === rel._id}
                  style={{
                    display: "flex", alignItems: "center", justifyContent: "center",
                    width: "28px", height: "28px", borderRadius: "6px", border: "none",
                    background: "transparent", cursor: deletingId === rel._id ? "not-allowed" : "pointer",
                    color: "var(--ui-text-2)", opacity: deletingId === rel._id ? 0.4 : 1, flexShrink: 0,
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "var(--ui-fill-3)"; e.currentTarget.style.color = "var(--color-destructive)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "var(--ui-text-2)"; }}
                >
                  <span className="material-symbols-rounded" style={{ fontSize: "16px" }}>close</span>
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
          onSaved={() => { onRefresh(); showToast("Relationship added"); }}
        />
      )}
    </div>
  );
}

// ── getNamespace ─────────────────────────────────────────────────────────────

function getNamespace(name: string): string {
  const idx = name.indexOf("-");
  return idx > 0 ? name.slice(0, idx) : name;
}

// ── TokenRowSwatch ────────────────────────────────────────────────────────────

function TokenRowSwatch({ rule }: { rule: TokenRule }) {
  if (rule.category === "Colors" && isHexColour(rule.value ?? "")) {
    return (
      <span style={{
        display: "inline-block", flexShrink: 0,
        width: 24, height: 24, borderRadius: "var(--radius-xs)",
        background: rule.value,
        border: "1px solid color-mix(in srgb, var(--ui-border) 60%, transparent)",
      }} />
    );
  }
  if (rule.category === "Typography") {
    const fontFamily = getProp(rule, "font-family") || getProp(rule, "fontFamily") || "inherit";
    const fontWeight = getProp(rule, "font-weight") || getProp(rule, "fontWeight") || undefined;
    return (
      <span style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        width: 24, height: 24, flexShrink: 0,
        fontFamily, fontSize: "var(--text-secondary)",
        fontWeight: fontWeight || undefined,
        color: "var(--ui-text-1)", lineHeight: "var(--line-height-tight)", userSelect: "none",
      }}>
        Aa
      </span>
    );
  }
  return (
    <span style={{
      display: "inline-block", flexShrink: 0,
      width: 24, height: 24, borderRadius: "var(--radius-xs)",
      background: "var(--ui-fill-4)",
    }} />
  );
}

// ── TokenListRow ──────────────────────────────────────────────────────────────

function TokenListRow({
  token, relCount, isLast, onSelect,
}: {
  token: TokenRule; relCount: number; isLast: boolean; onSelect: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onClick={onSelect}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex", alignItems: "center", gap: "var(--0-75)",
        padding: "8px 16px",
        background: hovered ? "var(--ui-fill-3)" : "var(--ui-fill-2)",
        cursor: "pointer",
        transition: "background 100ms ease",
        borderBottom: isLast ? "none" : "1px solid var(--ui-border)",
      }}
    >
      <TokenRowSwatch rule={token} />
      <span style={{
        fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-secondary)",
        color: "var(--ui-text-1)", flex: 1,
        overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", minWidth: 0,
      }}>
        {token.name}
      </span>
      {relCount > 0 && (
        <span style={{
          fontFamily: "var(--font-jakarta)", fontSize: "var(--text-micro)", fontWeight: 600,
          background: "var(--primary-500)", color: "var(--ui-fill-1)",
          borderRadius: "var(--radius-pill)", padding: "1px 7px",
          flexShrink: 0, lineHeight: "var(--line-height-ui)",
          minWidth: "18px", textAlign: "center",
        }}>
          {relCount}
        </span>
      )}
    </div>
  );
}

// ── NamespaceGroup ────────────────────────────────────────────────────────────

function NamespaceGroup({
  namespace, tokens, relationships, onSelect,
}: {
  namespace: string; tokens: TokenRule[]; relationships: TokenRelationship[]; onSelect: (t: TokenRule) => void;
}) {
  const [collapsed, setCollapsed] = useState(tokens.length > 5);
  return (
    <div style={{ borderRadius: "var(--card-radius-list)", border: "1px solid var(--ui-border)", overflow: "hidden" }}>
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          width: "100%", padding: "10px 16px",
          background: "var(--ui-fill-3)", border: "none",
          borderBottom: collapsed ? "none" : "1px solid var(--ui-border)",
          cursor: "pointer", textAlign: "left",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "var(--0-5)" }}>
          <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)" }}>
            {namespace}
          </span>
          <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>
            {tokens.length}
          </span>
        </div>
        <span
          className="material-symbols-rounded"
          style={{ fontSize: 18, color: "var(--ui-text-2)", transform: collapsed ? "rotate(-90deg)" : "rotate(0deg)", transition: "transform 150ms ease", lineHeight: 1 }}
        >
          expand_more
        </span>
      </button>
      {!collapsed && tokens.map((token, i) => (
        <TokenListRow
          key={token._id}
          token={token}
          relCount={relationships.filter((r) => r.sourceTokenId === token._id || r.targetTokenId === token._id).length}
          isLast={i === tokens.length - 1}
          onSelect={() => onSelect(token)}
        />
      ))}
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
  const [suggestions, setSuggestions] = useState<RelationshipSuggestionRecord[]>([]);
  const [reviewMode, setReviewMode] = useState(false);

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

  // Filter out suggestions where either referenced token no longer exists.
  const validSuggestions = suggestions.filter(
    (s) => s.sourceToken !== null && s.targetToken !== null
  );

  // ── Suggestion review mode ──
  if (reviewMode) {
    return (
      <div style={{ padding: "var(--1-5, 24px)" }}>
        <SuggestionReviewFlow
          suggestions={validSuggestions}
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
  const namespaceGroups = groupBy(tokens, (t) => getNamespace(t.name)).sort(([a], [b]) => a.localeCompare(b));

  return (
    <div style={{ padding: "var(--1-5, 24px)", display: "flex", flexDirection: "column", gap: "var(--block-gap)" }}>

      <SuggestedRelationshipsTable
        suggestions={validSuggestions}
        projectId={projectId}
        onStartReview={() => setReviewMode(true)}
      />

      {tokens.length === 0 ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "40px 24px", gap: "12px", border: "1px dashed var(--ui-border)", borderRadius: "var(--card-radius-list)" }}>
          <span className="material-symbols-rounded" style={{ fontSize: "var(--text-section)", color: "var(--ui-text-2)" }}>token</span>
          <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-2)", margin: 0, textAlign: "center" }}>No tokens yet</p>
          <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0, textAlign: "center", maxWidth: "400px" }}>Add tokens in the Tokens tab to see them here.</p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--card-gap)" }}>
          {namespaceGroups.map(([namespace, nsTokens]) => (
            <NamespaceGroup
              key={namespace}
              namespace={namespace}
              tokens={nsTokens}
              relationships={relationships}
              onSelect={(t) => setSelectedToken(t)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default CompositionTab;
