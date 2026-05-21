"use client";

import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { Button, Chip, IconButton } from "@/components/ui";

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

type CompositionView = "list" | "relationships";
type RelType = TokenRelationship["relationshipType"];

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

const LAYER_LABELS: Record<number, string> = { 1: "Core", 2: "System", 3: "Expression" };

const REL_STYLES: Record<RelType, { label: string; color: string; dasharray: string }> = {
  works_well_with: { label: "Works well with", color: "#10b981", dasharray: "none" },
  doesnt_work_with: { label: "Doesn't work with", color: "#ef4444", dasharray: "6 4" },
  derived_from: { label: "Derived from", color: "#6366f1", dasharray: "2 4" },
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
        borderRadius: "var(--radius-full, 999px)",
        background: accent
          ? "color-mix(in srgb, var(--primary-500) 12%, transparent)"
          : "var(--ui-fill-3)",
        color: accent ? "var(--primary-500)" : "var(--ui-text-2)",
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </span>
  );
}

// ── Typography specimen card ───────────────────────────────────────────────────

function TypographyCard({ rule }: { rule: TokenRule }) {
  const fontFamily =
    getProp(rule, "font-family") || getProp(rule, "fontFamily") || "";
  const fontSize =
    getProp(rule, "font-size") || getProp(rule, "fontSize") || rule.value;
  const fontWeight =
    getProp(rule, "font-weight") || getProp(rule, "fontWeight") || "";
  const letterSpacing =
    getProp(rule, "letter-spacing") || getProp(rule, "letterSpacing") || "";
  const lineHeight =
    getProp(rule, "line-height") || getProp(rule, "lineHeight") || "";

  const rawPx = parseInt(fontSize, 10);
  const cappedPx = isNaN(rawPx) ? 24 : Math.min(rawPx, 80);

  return (
    <div
      style={{
        border: "1px solid var(--ui-border)",
        borderRadius: "var(--radius-md, 12px)",
        padding: "20px",
        display: "flex",
        flexDirection: "column",
        gap: "14px",
      }}
    >
      <div
        style={{
          fontFamily: fontFamily || "var(--font-jakarta)",
          fontSize: `${cappedPx}px`,
          fontWeight: fontWeight || undefined,
          letterSpacing: letterSpacing || undefined,
          lineHeight: lineHeight ? lineHeight : 1.2,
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
          {letterSpacing && <MetaChip label={`ls ${letterSpacing}`} />}
          {rule.layer != null && (
            <MetaChip label={LAYER_LABELS[rule.layer] ?? `L${rule.layer}`} accent />
          )}
        </div>
        {rule.description && (
          <p
            style={{
              fontFamily: "var(--font-lora)",
              fontSize: "var(--text-small)",
              color: "var(--ui-text-2)",
              fontStyle: "italic",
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

// ── Colour swatch card ────────────────────────────────────────────────────────

function ColourCard({ rule }: { rule: TokenRule }) {
  const hex = isHex(rule.value)
    ? rule.value
    : getProp(rule, "color") || getProp(rule, "hex") || "";
  const hasHex = !!hex;
  const lum = hasHex ? hexLuminance(hex) : 0.5;
  const textOnColour = lum > 0.35 ? "rgba(0,0,0,0.7)" : "rgba(255,255,255,0.85)";

  return (
    <div
      style={{
        border: "1px solid var(--ui-border)",
        borderRadius: "var(--radius-md, 12px)",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={{ height: "88px", display: "flex" }}>
        {hasHex ? (
          <>
            <div
              style={{
                width: "36px",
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
                  width: "18px",
                  height: "18px",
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
                padding: "6px 10px",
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
                width: "36px",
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
                  width: "18px",
                  height: "18px",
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

      <div
        style={{
          padding: "10px 12px",
          display: "flex",
          flexDirection: "column",
          gap: "3px",
        }}
      >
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
              fontFamily: "var(--font-lora)",
              fontSize: "var(--text-micro)",
              color: "var(--ui-text-2)",
              fontStyle: "italic",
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

// ── Section heading ───────────────────────────────────────────────────────────

function SectionHeading({
  title,
  count,
}: {
  title: string;
  count: number;
}) {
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

// ── Empty state ───────────────────────────────────────────────────────────────

function EmptyState({ message, sub }: { message: string; sub?: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "48px 24px",
        gap: "8px",
        border: "1px dashed var(--ui-border)",
        borderRadius: "var(--radius-md, 12px)",
      }}
    >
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
            fontSize: "var(--text-small)",
            color: "var(--ui-text-2)",
            fontStyle: "italic",
            margin: 0,
            textAlign: "center",
          }}
        >
          {sub}
        </p>
      )}
    </div>
  );
}

// ── Relationship canvas ────────────────────────────────────────────────────────

interface ConnectorLine {
  id: string;
  type: RelType;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function RelationshipCanvas({
  tokens,
  relationships,
  onDeleteRelationship,
}: {
  tokens: TokenRule[];
  relationships: TokenRelationship[];
  onDeleteRelationship: (id: string) => Promise<void>;
}) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const nodeRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [connectors, setConnectors] = useState<ConnectorLine[]>([]);
  const [svgSize, setSvgSize] = useState({ width: 0, height: 0 });
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function computeLayout() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cr = canvas.getBoundingClientRect();
    setSvgSize({ width: cr.width, height: canvas.scrollHeight });

    const lines: ConnectorLine[] = [];
    for (const rel of relationships) {
      const sEl = nodeRefs.current.get(rel.sourceTokenId);
      const tEl = nodeRefs.current.get(rel.targetTokenId);
      if (!sEl || !tEl) continue;
      const sr = sEl.getBoundingClientRect();
      const tr = tEl.getBoundingClientRect();
      const scrollTop = canvas.scrollTop;
      lines.push({
        id: rel._id,
        type: rel.relationshipType,
        x1: sr.left - cr.left + sr.width / 2,
        y1: sr.top - cr.top + scrollTop + sr.height / 2,
        x2: tr.left - cr.left + tr.width / 2,
        y2: tr.top - cr.top + scrollTop + tr.height / 2,
      });
    }
    setConnectors(lines);
  }

  useLayoutEffect(() => {
    const raf = requestAnimationFrame(computeLayout);
    return () => cancelAnimationFrame(raf);
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(computeLayout);
    observer.observe(canvas);
    canvas.addEventListener("scroll", computeLayout);
    return () => {
      observer.disconnect();
      canvas.removeEventListener("scroll", computeLayout);
    };
  }, [relationships]);

  const relatedIds = new Set(
    relationships.flatMap((r) => [r.sourceTokenId, r.targetTokenId])
  );

  async function handleDelete(id: string) {
    setDeletingId(id);
    await onDeleteRelationship(id);
    setDeletingId(null);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {/* Canvas */}
      <div
        ref={canvasRef}
        style={{
          position: "relative",
          minHeight: "480px",
          maxHeight: "600px",
          overflowY: "auto",
          borderRadius: "var(--radius-md, 12px)",
          border: "1px solid var(--ui-border)",
          backgroundImage:
            "radial-gradient(circle, var(--ui-border) 1.5px, transparent 1.5px)",
          backgroundSize: "24px 24px",
        }}
      >
        {/* SVG connector layer */}
        <svg
          ref={svgRef}
          width={svgSize.width}
          height={svgSize.height}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            pointerEvents: "none",
            zIndex: 1,
            overflow: "visible",
          }}
        >
          <defs>
            {(Object.keys(REL_STYLES) as RelType[]).map((type) => (
              <marker
                key={type}
                id={`arr-${type}`}
                markerWidth="7"
                markerHeight="7"
                refX="5"
                refY="3.5"
                orient="auto"
              >
                <polygon
                  points="0 0, 7 3.5, 0 7"
                  fill={REL_STYLES[type].color}
                  opacity={0.65}
                />
              </marker>
            ))}
          </defs>
          {connectors.map((c) => {
            const style = REL_STYLES[c.type];
            const dx = c.x2 - c.x1;
            const cpx = Math.abs(dx) * 0.5;
            const d = `M ${c.x1} ${c.y1} C ${c.x1 + cpx} ${c.y1} ${c.x2 - cpx} ${c.y2} ${c.x2} ${c.y2}`;
            return (
              <path
                key={c.id}
                d={d}
                fill="none"
                stroke={style.color}
                strokeWidth={1.5}
                strokeDasharray={style.dasharray === "none" ? undefined : style.dasharray}
                strokeOpacity={0.75}
                markerEnd={`url(#arr-${c.type})`}
              />
            );
          })}
        </svg>

        {/* Token nodes */}
        {tokens.length === 0 ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minHeight: "480px",
            }}
          >
            <p
              style={{
                fontFamily: "var(--font-lora)",
                fontSize: "var(--text-secondary)",
                color: "var(--ui-text-2)",
                fontStyle: "italic",
              }}
            >
              No tokens yet — add some in the Tokens tab.
            </p>
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
              gap: "12px",
              padding: "20px",
              position: "relative",
              zIndex: 2,
            }}
          >
            {tokens.map((token) => {
              const isLinked = relatedIds.has(token._id);
              return (
                <div
                  key={token._id}
                  ref={(el) => {
                    if (el) nodeRefs.current.set(token._id, el);
                    else nodeRefs.current.delete(token._id);
                  }}
                  style={{
                    background: "var(--ui-bg-1)",
                    border: `1.5px solid ${isLinked ? "var(--primary-500)" : "var(--ui-border)"}`,
                    borderRadius: "var(--radius-sm, 8px)",
                    padding: "10px 12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "3px",
                    boxShadow: isLinked
                      ? "0 0 0 3px color-mix(in srgb, var(--primary-500) 12%, transparent)"
                      : "none",
                  }}
                >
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
                    {token.name}
                  </p>
                  <span
                    style={{
                      fontFamily: "var(--font-jetbrains)",
                      fontSize: "var(--text-micro)",
                      color: "var(--ui-text-2)",
                      overflow: "hidden",
                      whiteSpace: "nowrap",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {token.value}
                  </span>
                  <span
                    style={{
                      fontFamily: "var(--font-jakarta)",
                      fontSize: "var(--text-micro)",
                      color: "var(--ui-text-2)",
                    }}
                  >
                    {token.category}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Legend */}
        <div
          style={{
            position: "sticky",
            bottom: "12px",
            marginLeft: "auto",
            marginRight: "12px",
            width: "fit-content",
            background: "var(--ui-bg-1)",
            border: "1px solid var(--ui-border)",
            borderRadius: "var(--radius-sm, 8px)",
            padding: "8px 12px",
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            zIndex: 3,
          }}
        >
          {(Object.entries(REL_STYLES) as [RelType, (typeof REL_STYLES)[RelType]][]).map(
            ([type, style]) => (
              <div key={type} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <svg width="24" height="10" style={{ flexShrink: 0 }}>
                  <line
                    x1="0"
                    y1="5"
                    x2="24"
                    y2="5"
                    stroke={style.color}
                    strokeWidth="2"
                    strokeDasharray={
                      style.dasharray === "none" ? undefined : style.dasharray
                    }
                  />
                </svg>
                <span
                  style={{
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--text-micro)",
                    color: "var(--ui-text-2)",
                    whiteSpace: "nowrap",
                  }}
                >
                  {style.label}
                </span>
              </div>
            )
          )}
        </div>
      </div>

      {/* Relationship list */}
      {relationships.length > 0 && (
        <div
          style={{
            border: "1px solid var(--ui-border)",
            borderRadius: "var(--radius-md, 12px)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              padding: "12px 16px",
              borderBottom: "1px solid var(--ui-border)",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <p
              style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-secondary)",
                fontWeight: 500,
                color: "var(--ui-text-1)",
                margin: 0,
              }}
            >
              Relationships
            </p>
            <span
              style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-micro)",
                color: "var(--ui-text-2)",
              }}
            >
              {relationships.length}
            </span>
          </div>
          {relationships.map((rel) => {
            const style = REL_STYLES[rel.relationshipType];
            return (
              <div
                key={rel._id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  padding: "10px 16px",
                  borderBottom: "1px solid var(--ui-border)",
                }}
              >
                <div
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    background: style.color,
                    flexShrink: 0,
                  }}
                />
                <div style={{ display: "flex", flex: 1, alignItems: "center", gap: "8px", minWidth: 0 }}>
                  <RelTokenLabel id={rel.sourceTokenId} tokens={tokens} />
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
                  <RelTokenLabel id={rel.targetTokenId} tokens={tokens} />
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
                    borderRadius: "var(--radius-xs, 6px)",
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

      {relationships.length === 0 && tokens.length > 0 && (
        <EmptyState
          message="No relationships yet"
          sub="Use the Add button above to connect tokens and describe how they work together."
        />
      )}
    </div>
  );
}

function RelTokenLabel({ id, tokens }: { id: string; tokens: TokenRule[] }) {
  const token = tokens.find((t) => t._id === id);
  return (
    <span
      style={{
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-small)",
        color: "var(--ui-text-1)",
        overflow: "hidden",
        whiteSpace: "nowrap",
        textOverflow: "ellipsis",
        minWidth: 0,
      }}
    >
      {token?.name ?? id}
    </span>
  );
}

// ── Add relationship modal ─────────────────────────────────────────────────────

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
  tokens,
  projectId,
  onClose,
  onSaved,
}: {
  tokens: TokenRule[];
  projectId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [relType, setRelType] = useState<RelType>("works_well_with");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit() {
    setError("");
    if (!sourceId || !targetId) {
      setError("Please select both tokens.");
      return;
    }
    if (sourceId === targetId) {
      setError("Source and target must be different tokens.");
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
          sourceTokenId: sourceId,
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

  const targetOptions = tokens.filter((t) => t._id !== sourceId);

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
          maxWidth: "480px",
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

        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div>
            <label style={FIELD_LABEL}>Source token</label>
            <select
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              style={SELECT_STYLE}
            >
              <option value="">Select a token…</option>
              {tokens.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name} ({t.category})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={FIELD_LABEL}>Relationship</label>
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
              disabled={!sourceId}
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
            Add relationship
          </Button>
        </div>
      </div>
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
  const [view, setView] = useState<CompositionView>("list");
  const [tokens, setTokens] = useState<TokenRule[]>([]);
  const [relationships, setRelationships] = useState<TokenRelationship[]>([]);
  const [loadingTokens, setLoadingTokens] = useState(true);
  const [loadingRels, setLoadingRels] = useState(true);
  const [showAddRel, setShowAddRel] = useState(false);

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
  }, [projectId]);

  function fetchRelationships() {
    setLoadingRels(true);
    fetch(`/api/token-relationships?projectId=${projectId}`, {
      credentials: "include",
    })
      .then((r) => r.json())
      .then((data) => setRelationships(Array.isArray(data) ? data : []))
      .catch(() => setRelationships([]))
      .finally(() => setLoadingRels(false));
  }

  useEffect(() => {
    if (addTriggered) {
      setShowAddRel(true);
      onAddHandled();
    }
  }, [addTriggered]);

  async function handleDeleteRelationship(id: string) {
    try {
      await fetch(`/api/token-relationships/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      setRelationships((prev) => prev.filter((r) => r._id !== id));
      showToast("Relationship removed");
    } catch {
      showToast("Failed to remove relationship");
    }
  }

  const typographyTokens = tokens.filter((t) => t.category === "Typography");
  const colourTokens = tokens.filter((t) => t.category === "Colors");

  const loading = loadingTokens || loadingRels;

  if (loading) {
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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* View toggle + add button */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", gap: "6px" }}>
          <Chip
            variant="filter"
            active={view === "list"}
            onClick={() => setView("list")}
          >
            Overview
          </Chip>
          <Chip
            variant="filter"
            active={view === "relationships"}
            onClick={() => setView("relationships")}
          >
            Relationships
            {relationships.length > 0 && (
              <span
                style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-micro)",
                  background: "var(--primary-500)",
                  color: "#fff",
                  borderRadius: "999px",
                  padding: "0 5px",
                  marginLeft: "4px",
                  lineHeight: "16px",
                  display: "inline-block",
                }}
              >
                {relationships.length}
              </span>
            )}
          </Chip>
        </div>

        {view === "relationships" && (
          <Button
            variant="ghost"
            icon="add"
            iconPosition="left"
            onClick={() => setShowAddRel(true)}
          >
            Add relationship
          </Button>
        )}
      </div>

      {/* ── List view ── */}
      {view === "list" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "40px" }}>
          {/* Typography section */}
          <div>
            <SectionHeading title="Typography" count={typographyTokens.length} />
            {typographyTokens.length === 0 ? (
              <EmptyState
                message="No typography tokens"
                sub="Add Typography tokens in the Tokens tab to see specimens here."
              />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
                {groupBy(typographyTokens, inferTypographyRole).map(
                  ([role, rules]) => (
                    <div key={role}>
                      <p
                        style={{
                          fontFamily: "var(--font-jakarta)",
                          fontSize: "var(--text-small)",
                          fontWeight: 500,
                          color: "var(--ui-text-2)",
                          textTransform: "uppercase",
                          letterSpacing: "0.08em",
                          margin: "0 0 12px 0",
                        }}
                      >
                        {role}
                      </p>
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                          gap: "12px",
                        }}
                      >
                        {rules.map((rule) => (
                          <TypographyCard key={rule._id} rule={rule} />
                        ))}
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
                message="No colour tokens"
                sub="Add Colors tokens in the Tokens tab to see swatches here."
              />
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
                {groupBy(colourTokens, inferColourRole).map(([role, rules]) => (
                  <div key={role}>
                    <p
                      style={{
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-small)",
                        fontWeight: 500,
                        color: "var(--ui-text-2)",
                        textTransform: "uppercase",
                        letterSpacing: "0.08em",
                        margin: "0 0 12px 0",
                      }}
                    >
                      {role}
                    </p>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
                        gap: "12px",
                      }}
                    >
                      {rules.map((rule) => (
                        <ColourCard key={rule._id} rule={rule} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Relationship view ── */}
      {view === "relationships" && (
        <RelationshipCanvas
          tokens={tokens}
          relationships={relationships}
          onDeleteRelationship={handleDeleteRelationship}
        />
      )}

      {/* Add relationship modal */}
      {showAddRel && (
        <AddRelationshipModal
          tokens={tokens}
          projectId={projectId}
          onClose={() => setShowAddRel(false)}
          onSaved={() => {
            fetchRelationships();
            showToast("Relationship added");
          }}
        />
      )}
    </div>
  );
}

export default CompositionTab;
