"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useProject } from "@/lib/context/ProjectContext";
import { inferCategory } from "@/lib/inferCategory";
import { Icon } from "@/components/Icon";
import GitHubImportModal from "@/components/GitHubImportModal";
import CompositionTab from "@/components/CompositionTab";
import BrandProfileTab from "@/components/BrandProfileTab";

type ActiveTab = "tokens" | "composition" | "brand-profile";

const FIGMA_PLUGIN_URL = "https://www.figma.com/community/plugin/vira-design-system";

interface Property { key: string; value: string; }
interface Rule {
  _id: string;
  name: string;
  value: string;
  category: string;
  description?: string;
  properties?: Property[];
  updatedAt?: string;
}

const CHIP_CATEGORIES = ["Typography", "Colors", "Size", "Spacing", "Radius", "Other"] as const;
const CHIP_ICONS: Record<string, string> = {
  Typography: "title",
  Colors: "colors",
  Size: "height",
  Spacing: "align_justify_space_between",
  Radius: "line_curve",
  Other: "adjust",
};

const PROP_ICONS: Record<string, string> = {
  "font-family": "title",
  "font-size": "text_increase",
  "font-weight": "format_bold",
  "line-height": "height",
  "letter-spacing": "format_letter_spacing_2",
};

const TYPO_DISPLAY_ORDER = ["font-family", "font-size", "font-weight", "line-height", "letter-spacing"];

const ALL_CATEGORIES = ["All", "Colors", "Typography", "Size", "Spacing", "Radius", "Motion", "Other"];

// ── Helpers ───────────────────────────────────────────────────────────────────

function relativeTime(d: Date): string {
  const m = Math.floor((Date.now() - d.getTime()) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function parsePx(v: string): number {
  const n = parseFloat(v);
  return isNaN(n) ? 0 : n;
}

function hexLuminance(hex: string): number {
  const h = hex.replace("#", "");
  if (h.length < 6) return 1;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function isHex(v: string) { return /^#[0-9A-Fa-f]{6,8}$/.test(v); }
function isCompound(r: Rule) { return Array.isArray(r.properties) && r.properties.length > 0; }

function buildCopyText(r: Rule): string {
  if (!isCompound(r)) return r.value;
  return r.properties!.map((p) => `--${r.name}-${p.key}: ${p.value};`).join("\n");
}

function getProp(r: Rule, key: string): string {
  return r.properties?.find((p) => p.key === key)?.value ?? "";
}

const TYPO_PROP_ORDER = ["font-family", "font-size", "font-weight", "line-height", "letter-spacing"];

function sortedTypoProps(props: Property[]): Property[] {
  const ordered = TYPO_PROP_ORDER
    .map((k) => props.find((p) => p.key === k))
    .filter((p): p is Property => p !== undefined);
  const rest = props.filter((p) => !TYPO_PROP_ORDER.includes(p.key));
  return [...ordered, ...rest];
}

function parseValueUnit(v: string): { num: string; unit: string } {
  const m = v.match(/^(-?[\d.]+)(px|rem|pt|%|em|ms|s)?$/);
  if (m) return { num: m[1], unit: m[2] ?? "" };
  return { num: v, unit: "" };
}

const CSS_VAR_RE = /^--([^:]+):\s*(.+?);?\s*$/;

function normalizeCssVarName(raw: string): string {
  return raw
    .replace(/Primitives[–-]Colours[–-]Color[–-]/gi, "color-")
    .replace(/Primitives[–-]Colours[–-]Opacity[–-]/gi, "color-opacity-")
    .replace(/Primitives[–-]Colours[–-]/gi, "color-")
    .toLowerCase()
    .replace(/[\s–]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function parseBulkText(text: string, projectId: string): Array<{ name: string; value: string; category: string; projectId: string }> {
  return text.split("\n").filter((l) => l.trim()).map((line) => {
    const m = line.trim().match(CSS_VAR_RE);
    if (m) {
      const name = normalizeCssVarName(m[1].trim());
      return { name, value: m[2].trim(), category: inferCategory(name), projectId };
    }
    return { name: line.trim(), value: "", category: "Other", projectId };
  });
}

// ── Card shared pieces ────────────────────────────────────────────────────────

function SelectedDot() {
  return (
    <div style={{
      position: "absolute",
      top: "8px",
      left: "8px",
      width: "16px",
      height: "16px",
      borderRadius: "50%",
      backgroundColor: "var(--color-vira-primary-500)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 10,
    }}>
      <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
        <path d="M1.5 4l2 2 3-3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function CopyBtn({ copied, onCopy, label = "Copy" }: { copied: boolean; onCopy: (e: React.MouseEvent) => void; label?: string }) {
  return (
    <button
      onClick={onCopy}
      className="opacity-0 group-hover:opacity-100 transition-opacity"
      style={{
        position: "absolute",
        top: "8px",
        right: "8px",
        background: "var(--ui-fill-1)",
        border: "0.8px solid var(--ui-border)",
        borderRadius: "6px",
        padding: "4px 8px",
        fontSize: "11px",
        fontFamily: "var(--font-sans)",
        color: "var(--ui-text-2)",
        cursor: "pointer",
        zIndex: 5,
      }}
    >
      {copied ? "Copied!" : label}
    </button>
  );
}

function EditBtn({ onEdit }: { onEdit: (e: React.MouseEvent) => void }) {
  return (
    <button
      onClick={onEdit}
      title="Edit token"
      className="opacity-0 group-hover:opacity-100 transition-opacity"
      style={{
        position: "absolute",
        top: "34px",
        right: "8px",
        background: "var(--ui-fill-1)",
        border: "0.8px solid var(--ui-border)",
        borderRadius: "6px",
        padding: "4px 6px",
        color: "var(--ui-text-2)",
        cursor: "pointer",
        zIndex: 5,
        display: "flex",
        alignItems: "center",
        lineHeight: 1,
      }}
    >
      <Icon name="edit" size={12} />
    </button>
  );
}

type CardProps = {
  rule: Rule;
  copied: boolean;
  onCopy: () => void;
  selected: boolean;
  onToggle: () => void;
  onEdit?: () => void;
};

const baseCard: React.CSSProperties = {
  position: "relative",
  borderRadius: "12px",
  border: "0.8px solid var(--ui-border)",
  background: "var(--ui-fill-2)",
  overflow: "hidden",
  cursor: "pointer",
  display: "flex",
};

function selectedBorder(selected: boolean): React.CSSProperties {
  return selected ? { border: "0.8px solid var(--color-vira-primary-500)" } : {};
}

// ── Typography Card ───────────────────────────────────────────────────────────

function TypographyCard({ rule, copied, onCopy, selected, onToggle, onEdit }: CardProps) {
  const family = getProp(rule, "font-family") || rule.value;
  const weight = getProp(rule, "font-weight") || "400";
  const compound = isCompound(rule);

  const displayProps = compound
    ? TYPO_DISPLAY_ORDER
        .map((key) => ({ key, prop: rule.properties!.find((p) => p.key === key) }))
        .filter((item): item is { key: string; prop: Property } => item.prop !== undefined)
    : [];

  return (
    <div
      onClick={onToggle}
      className="group memory-card"
      style={{ ...baseCard, ...selectedBorder(selected), alignItems: "stretch" }}
    >
      {/* Aa preview */}
      <div style={{
        width: "76px",
        minWidth: "76px",
        background: "#EAE5DE",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        flexShrink: 0,
      }}>
        <span style={{
          fontFamily: family,
          fontSize: "32px",
          fontWeight: weight,
          color: "var(--ui-text-1)",
          lineHeight: 1,
          userSelect: "none",
        }}>
          Aa
        </span>
      </div>

      {/* Info */}
      <div style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        padding: "12px",
        gap: "8px",
        minWidth: 0,
        overflow: "hidden",
      }}>
        <p style={{
          fontFamily: "var(--font-sans)",
          fontSize: "12px",
          fontWeight: 500,
          color: "var(--ui-text-1)",
          margin: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}>
          {rule.name}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          {compound ? (
            displayProps.map(({ key, prop }) => (
              <div key={key} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <span style={{ color: "var(--ui-text-2)", flexShrink: 0, display: "flex" }}>
                  <Icon name={PROP_ICONS[key] ?? "text_fields"} size={10} />
                </span>
                <span style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: "11px",
                  color: "var(--ui-text-2)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}>
                  {prop.value}
                </span>
              </div>
            ))
          ) : (
            <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--ui-text-2)" }}>
              {rule.value}
            </span>
          )}
        </div>
      </div>

      <CopyBtn
        copied={copied}
        onCopy={(e) => { e.stopPropagation(); onCopy(); }}
        label={compound ? "Copy all" : "Copy"}
      />
      {onEdit && <EditBtn onEdit={(e) => { e.stopPropagation(); onEdit(); }} />}
      {selected && <SelectedDot />}
    </div>
  );
}

// ── Colour Card ───────────────────────────────────────────────────────────────

function ColorCard({ rule, copied, onCopy, selected, onToggle, onEdit }: CardProps) {
  const modes = (rule.properties ?? []).filter((p) => isHex(p.value));
  const isMultiMode = modes.length > 1;
  const singleHex = isHex(rule.value) ? rule.value : null;
  const light = !isMultiMode && singleHex !== null && hexLuminance(singleHex) > 0.85;

  return (
    <div
      onClick={onToggle}
      className="group memory-card"
      style={{ ...baseCard, ...selectedBorder(selected) }}
    >
      {/* Swatch */}
      <div style={{
        width: "64px",
        minWidth: "64px",
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}>
        {isMultiMode ? (
          modes.map((mode) => {
            const lum = isHex(mode.value) ? hexLuminance(mode.value) : 0.5;
            return (
              <div key={mode.key} style={{
                flex: 1,
                background: mode.value,
                display: "flex",
                alignItems: "flex-end",
                justifyContent: "center",
                paddingBottom: "3px",
                boxShadow: lum > 0.85 ? "inset 0 0 0 0.8px var(--ui-border)" : undefined,
                minHeight: "30px",
              }}>
                <span style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "9px",
                  color: lum > 0.45 ? "rgba(0,0,0,0.5)" : "rgba(255,255,255,0.7)",
                  lineHeight: 1,
                }}>
                  {mode.key}
                </span>
              </div>
            );
          })
        ) : (
          <div style={{
            flex: 1,
            background: singleHex ?? "var(--ui-fill-3)",
            boxShadow: light ? "inset 0 0 0 0.8px var(--ui-border)" : undefined,
            minHeight: "80px",
          }} />
        )}
      </div>

      {/* Info */}
      <div style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        gap: "8px",
        padding: "12px",
        minWidth: 0,
      }}>
        <p style={{
          fontFamily: "var(--font-sans)",
          fontSize: "13px",
          fontWeight: 500,
          color: "var(--ui-text-1)",
          margin: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}>
          {rule.name}
        </p>

        {isMultiMode ? (
          <>
            <p style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--ui-text-2)", margin: 0 }}>
              {modes[0]?.value}
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <Icon name="invert_colors" size={12} />
              <span style={{ fontFamily: "var(--font-sans)", fontSize: "11px", color: "var(--ui-text-2)" }}>
                {modes.length} modes
              </span>
            </div>
          </>
        ) : (
          <p style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--ui-text-2)", margin: 0 }}>
            {singleHex ?? rule.value}
          </p>
        )}
      </div>

      <CopyBtn copied={copied} onCopy={(e) => { e.stopPropagation(); onCopy(); }} />
      {onEdit && <EditBtn onEdit={(e) => { e.stopPropagation(); onEdit(); }} />}
      {selected && <SelectedDot />}
    </div>
  );
}

// ── Size / Spacing / Radius / Motion / Other cards ────────────────────────────

function SizeCard({ rule, min, max, copied, onCopy, selected, onToggle, onEdit }: CardProps & { min: number; max: number }) {
  const px = parsePx(rule.value);
  const pct = max > min ? Math.max(4, ((px - min) / (max - min)) * 96 + 4) : 50;
  return (
    <div onClick={onToggle} className="group memory-card" style={{ ...baseCard, ...selectedBorder(selected) }}>
      <div style={{ padding: "16px", flex: 1 }}>
        <p style={{ fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 12px 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: "40px" }}>
          {rule.name}
        </p>
        <div style={{ height: "6px", borderRadius: "3px", background: "var(--ui-fill-3)", marginBottom: "8px" }}>
          <div style={{ height: "6px", borderRadius: "3px", width: `${pct}%`, backgroundColor: "var(--color-vira-primary-500)", opacity: 0.65 }} />
        </div>
        <p style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--ui-text-2)", margin: 0 }}>{rule.value}</p>
      </div>
      <CopyBtn copied={copied} onCopy={(e) => { e.stopPropagation(); onCopy(); }} />
      {onEdit && <EditBtn onEdit={(e) => { e.stopPropagation(); onEdit(); }} />}
      {selected && <SelectedDot />}
    </div>
  );
}

function SpacingCard({ rule, min, max, copied, onCopy, selected, onToggle, onEdit }: CardProps & { min: number; max: number }) {
  const px = parsePx(rule.value);
  const pct = max > min ? Math.max(4, ((px - min) / (max - min)) * 96 + 4) : 50;
  return (
    <div onClick={onToggle} className="group memory-card" style={{ ...baseCard, ...selectedBorder(selected) }}>
      <div style={{ padding: "16px", flex: 1 }}>
        <p style={{ fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 12px 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: "40px" }}>
          {rule.name}
        </p>
        <div style={{ display: "flex", alignItems: "center", gap: "4px", marginBottom: "8px" }}>
          <div style={{
            height: "12px",
            borderRadius: "2px",
            width: `${pct}%`,
            backgroundColor: "color-mix(in srgb, var(--color-vira-primary-500) 40%, transparent)",
            border: "1px solid color-mix(in srgb, var(--color-vira-primary-500) 60%, transparent)",
          }} />
        </div>
        <p style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--ui-text-2)", margin: 0 }}>{rule.value}</p>
      </div>
      <CopyBtn copied={copied} onCopy={(e) => { e.stopPropagation(); onCopy(); }} />
      {onEdit && <EditBtn onEdit={(e) => { e.stopPropagation(); onEdit(); }} />}
      {selected && <SelectedDot />}
    </div>
  );
}

function RadiusCard({ rule, copied, onCopy, selected, onToggle, onEdit }: CardProps) {
  const px = Math.min(parsePx(rule.value), 32);
  return (
    <div onClick={onToggle} className="group memory-card" style={{ ...baseCard, ...selectedBorder(selected) }}>
      <div style={{ padding: "16px", flex: 1 }}>
        <p style={{ fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 12px 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: "40px" }}>
          {rule.name}
        </p>
        <div style={{ display: "flex", alignItems: "flex-end", gap: "12px" }}>
          <div style={{
            width: "36px", height: "36px", flexShrink: 0,
            borderRadius: `${px}px`,
            border: "2px solid var(--color-vira-primary-500)",
            opacity: 0.6,
            backgroundColor: "color-mix(in srgb, var(--color-vira-primary-500) 10%, transparent)",
          }} />
          <p style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--ui-text-2)", margin: "0 0 2px 0" }}>{rule.value}</p>
        </div>
      </div>
      <CopyBtn copied={copied} onCopy={(e) => { e.stopPropagation(); onCopy(); }} />
      {onEdit && <EditBtn onEdit={(e) => { e.stopPropagation(); onEdit(); }} />}
      {selected && <SelectedDot />}
    </div>
  );
}

function MotionCard({ rule, copied, onCopy, selected, onToggle, onEdit }: CardProps) {
  const dur = getProp(rule, "animation-duration") || rule.value;
  const ease = getProp(rule, "animation-timing-function") || "";
  return (
    <div
      onClick={onToggle}
      className="group motion-card memory-card"
      style={{
        ...baseCard,
        ...selectedBorder(selected),
        ...({ "--m-dur": dur, "--m-ease": ease || "ease" } as React.CSSProperties),
      }}
    >
      <div style={{ padding: "16px", flex: 1 }}>
        <p style={{ fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 12px 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: "40px" }}>
          {rule.name}
        </p>
        <div style={{ position: "relative", height: "16px", borderRadius: "8px", overflow: "hidden", background: "var(--ui-fill-3)", marginBottom: "8px" }}>
          <div className="motion-dot" style={{ position: "absolute", top: "50%", width: "12px", height: "12px", borderRadius: "50%", backgroundColor: "var(--color-vira-primary-500)", left: "4px" }} />
        </div>
        <p style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--ui-text-2)", margin: 0 }}>{dur}{ease ? ` · ${ease}` : ""}</p>
      </div>
      <CopyBtn copied={copied} onCopy={(e) => { e.stopPropagation(); onCopy(); }} />
      {onEdit && <EditBtn onEdit={(e) => { e.stopPropagation(); onEdit(); }} />}
      {selected && <SelectedDot />}
    </div>
  );
}

function OtherCard({ rule, copied, onCopy, selected, onToggle, onEdit }: CardProps) {
  return (
    <div onClick={onToggle} className="group memory-card" style={{ ...baseCard, ...selectedBorder(selected) }}>
      <div style={{ padding: "16px", flex: 1 }}>
        <p style={{ fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 8px 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: "40px" }}>
          {rule.name}
        </p>
        <p style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--ui-text-2)", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{rule.value || "—"}</p>
      </div>
      <CopyBtn copied={copied} onCopy={(e) => { e.stopPropagation(); onCopy(); }} />
      {onEdit && <EditBtn onEdit={(e) => { e.stopPropagation(); onEdit(); }} />}
      {selected && <SelectedDot />}
    </div>
  );
}

function RuleCard(props: CardProps & { sectionRules?: Rule[] }) {
  const { rule, sectionRules = [] } = props;
  const pxVals = sectionRules.map((r) => parsePx(r.value)).filter((n) => n > 0);
  const min = pxVals.length ? Math.min(...pxVals) : 0;
  const max = pxVals.length ? Math.max(...pxVals) : 100;

  switch (rule.category) {
    case "Colors":     return <ColorCard {...props} />;
    case "Typography": return <TypographyCard {...props} />;
    case "Size":       return <SizeCard {...props} min={min} max={max} />;
    case "Spacing":    return <SpacingCard {...props} min={min} max={max} />;
    case "Radius":     return <RadiusCard {...props} />;
    case "Motion":     return <MotionCard {...props} />;
    default:           return <OtherCard {...props} />;
  }
}

// ── Figma Import Modal ────────────────────────────────────────────────────────

function FigmaImportModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50 }}
      onClick={onClose}
    >
      <div
        style={{
          width: "400px",
          padding: "24px",
          borderRadius: "20px",
          border: "1px solid var(--ui-border)",
          background: "var(--ui-fill-1)",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
          position: "relative",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          style={{ position: "absolute", top: "16px", right: "16px", background: "none", border: "none", cursor: "pointer", fontSize: "18px", color: "var(--ui-text-2)", lineHeight: 1, padding: "2px" }}
          aria-label="Close"
        >
          ×
        </button>

        <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "20px", fontWeight: 500, color: "var(--ui-text-1)", margin: 0, paddingRight: "24px" }}>
          Sync your Figma design tokens to Memory
        </h2>

        <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "8px" }}>
          {[
            "Install the 'Vira' plugin from Figma Community",
            "Go to Account → API Keys and generate a key for this project",
            "Paste the key into the plugin and click Sync",
          ].map((step, i) => (
            <li key={i} style={{ display: "flex", gap: "12px", fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-2)", lineHeight: 1.6 }}>
              <span style={{ fontFamily: "var(--font-sans)", fontWeight: 500, color: "var(--ui-text-2)", flexShrink: 0 }}>{i + 1}.</span>
              {step}
            </li>
          ))}
        </ol>

        <div style={{ display: "flex", gap: "8px" }}>
          <a
            href={FIGMA_PLUGIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              background: "var(--ui-text-1)",
              color: "var(--ui-fill-1)",
              padding: "10px 20px",
              borderRadius: "40px",
              fontFamily: "var(--font-sans)",
              fontSize: "14px",
              fontWeight: 500,
              textDecoration: "none",
              display: "flex",
              alignItems: "center",
            }}
          >
            Install plugin →
          </a>
          <Link
            href="/account"
            style={{
              background: "var(--ui-fill-3)",
              color: "var(--ui-text-1)",
              border: "0.8px solid var(--ui-border)",
              padding: "10px 20px",
              borderRadius: "40px",
              fontFamily: "var(--font-sans)",
              fontSize: "14px",
              fontWeight: 500,
              textDecoration: "none",
              display: "flex",
              alignItems: "center",
            }}
          >
            Get API key →
          </Link>
        </div>
      </div>
    </div>
  );
}

// ── Unit Toggle ──────────────────────────────────────────────────────────────

function UnitToggle({ units, value, onChange }: { units: string[]; value: string; onChange: (u: string) => void }) {
  return (
    <div style={{ display: "flex", background: "var(--ui-fill-3)", borderRadius: "6px", padding: "2px", flexShrink: 0 }}>
      {units.map((u) => (
        <button
          key={u}
          type="button"
          onClick={() => onChange(u)}
          style={{
            padding: "3px 8px",
            borderRadius: "4px",
            fontSize: "11px",
            fontFamily: "var(--font-sans)",
            border: "none",
            cursor: "pointer",
            background: value === u ? "var(--ui-text-1)" : "transparent",
            color: value === u ? "var(--ui-fill-1)" : "var(--ui-text-2)",
          }}
        >
          {u}
        </button>
      ))}
    </div>
  );
}

// ── New Token Modal ───────────────────────────────────────────────────────────

const MODAL_CATEGORIES = ["Colors", "Typography", "Size", "Spacing", "Radius", "Motion", "Other"] as const;
type ModalCategory = typeof MODAL_CATEGORIES[number];

const FONT_WEIGHTS = [
  { label: "Thin (100)",       value: "100" },
  { label: "ExtraLight (200)", value: "200" },
  { label: "Light (300)",      value: "300" },
  { label: "Regular (400)",    value: "400" },
  { label: "Medium (500)",     value: "500" },
  { label: "SemiBold (600)",   value: "600" },
  { label: "Bold (700)",       value: "700" },
  { label: "ExtraBold (800)",  value: "800" },
  { label: "Black (900)",      value: "900" },
];

function NewTokenModal({
  projectId,
  onClose,
  onCreated,
  editRule,
}: {
  projectId: string;
  onClose: () => void;
  onCreated: () => void;
  editRule?: Rule;
}) {
  const isEditing = !!editRule;

  const [category, setCategory] = useState<ModalCategory>(() => {
    if (!editRule) return "Colors";
    return (MODAL_CATEGORIES as readonly string[]).includes(editRule.category)
      ? (editRule.category as ModalCategory)
      : "Other";
  });
  const [name, setName] = useState(() => editRule?.name ?? "");
  const [nameError, setNameError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Colors
  const [colorTab, setColorTab] = useState<"hex" | "rgb">("hex");
  const [colorHex, setColorHex] = useState(() => {
    if (editRule?.category !== "Colors") return "";
    return isHex(editRule.value) ? editRule.value.replace("#", "") : "";
  });
  const [colorR, setColorR] = useState("");
  const [colorG, setColorG] = useState("");
  const [colorB, setColorB] = useState("");
  const [colorError, setColorError] = useState("");

  // Typography
  const [fontFamily, setFontFamily] = useState(() =>
    editRule?.category === "Typography" ? getProp(editRule, "font-family") : ""
  );
  const [fontSize, setFontSize] = useState(() => {
    if (editRule?.category !== "Typography") return "";
    return parseValueUnit(getProp(editRule, "font-size")).num;
  });
  const [fontSizeUnit, setFontSizeUnit] = useState(() => {
    if (editRule?.category !== "Typography") return "px";
    return parseValueUnit(getProp(editRule, "font-size")).unit || "px";
  });
  const [fontWeight, setFontWeight] = useState(() =>
    editRule?.category === "Typography" ? (getProp(editRule, "font-weight") || "400") : "400"
  );
  const [lineHeight, setLineHeight] = useState(() => {
    if (editRule?.category !== "Typography") return "";
    return parseValueUnit(getProp(editRule, "line-height")).num;
  });
  const [lineHeightUnit, setLineHeightUnit] = useState(() => {
    if (editRule?.category !== "Typography") return "%";
    return parseValueUnit(getProp(editRule, "line-height")).unit || "%";
  });
  const [letterSpacing, setLetterSpacing] = useState(() => {
    if (editRule?.category !== "Typography") return "";
    return parseValueUnit(getProp(editRule, "letter-spacing")).num;
  });
  const [letterSpacingUnit, setLetterSpacingUnit] = useState(() => {
    if (editRule?.category !== "Typography") return "%";
    return parseValueUnit(getProp(editRule, "letter-spacing")).unit || "%";
  });

  // Size
  const [sizeValue, setSizeValue] = useState(() => {
    if (editRule?.category !== "Size") return "";
    return parseValueUnit(editRule.value).num;
  });
  const [sizeUnit, setSizeUnit] = useState(() => {
    if (editRule?.category !== "Size") return "px";
    return parseValueUnit(editRule.value).unit || "px";
  });

  // Spacing
  const [spacingValue, setSpacingValue] = useState(() => {
    if (editRule?.category !== "Spacing") return "";
    return parseValueUnit(editRule.value).num;
  });
  const [spacingUnit, setSpacingUnit] = useState(() => {
    if (editRule?.category !== "Spacing") return "px";
    return parseValueUnit(editRule.value).unit || "px";
  });

  // Radius
  const [radiusValue, setRadiusValue] = useState(() => {
    if (editRule?.category !== "Radius") return "";
    return parseValueUnit(editRule.value).num;
  });
  const [radiusUnit, setRadiusUnit] = useState(() => {
    if (editRule?.category !== "Radius") return "px";
    return parseValueUnit(editRule.value).unit || "px";
  });

  // Motion
  const [duration, setDuration] = useState(() => {
    if (editRule?.category !== "Motion") return "";
    const dur = getProp(editRule, "duration") || getProp(editRule, "animation-duration") || editRule.value;
    return parseValueUnit(dur).num;
  });
  const [durationUnit, setDurationUnit] = useState(() => {
    if (editRule?.category !== "Motion") return "ms";
    const dur = getProp(editRule, "duration") || getProp(editRule, "animation-duration") || editRule.value;
    return parseValueUnit(dur).unit || "ms";
  });
  const [easing, setEasing] = useState(() =>
    editRule?.category === "Motion"
      ? (getProp(editRule, "easing") || getProp(editRule, "animation-timing-function"))
      : ""
  );

  // Other
  const [otherValue, setOtherValue] = useState(() =>
    editRule?.category === "Other" ? editRule.value : ""
  );

  const hexPreview = (() => {
    if (colorTab === "hex") {
      const h = colorHex.trim().replace(/^#/, "");
      return /^[0-9A-Fa-f]{6}$/.test(h) ? `#${h}` : null;
    }
    const r = Math.min(255, Math.max(0, parseInt(colorR) || 0));
    const g = Math.min(255, Math.max(0, parseInt(colorG) || 0));
    const b = Math.min(255, Math.max(0, parseInt(colorB) || 0));
    return (colorR || colorG || colorB)
      ? `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`
      : null;
  })();

  const radiusPx = Math.min(Math.max(0, parseFloat(radiusValue) || 0), 9999);

  async function handleSubmit() {
    setNameError("");
    setColorError("");
    if (!name.trim()) { setNameError("Token name is required"); return; }
    if (!projectId) { alert("Please select a project first"); return; }

    type Payload = { name: string; value: string; category: string; projectId: string; properties?: Property[] };
    let payload: Payload;

    switch (category) {
      case "Colors": {
        let hexValue: string;
        if (colorTab === "hex") {
          const h = colorHex.trim().replace(/^#/, "");
          if (!/^[0-9A-Fa-f]{6}$/.test(h)) {
            setColorError("Enter a valid hex colour (e.g. #443460)");
            return;
          }
          hexValue = `#${h}`;
        } else {
          const r = Math.min(255, Math.max(0, parseInt(colorR) || 0));
          const g = Math.min(255, Math.max(0, parseInt(colorG) || 0));
          const b = Math.min(255, Math.max(0, parseInt(colorB) || 0));
          hexValue = `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
        }
        payload = { name: name.trim(), value: hexValue, category: "Colors", projectId };
        break;
      }
      case "Typography": {
        const props: Property[] = [];
        if (fontFamily.trim()) props.push({ key: "font-family", value: fontFamily.trim() });
        if (fontSize.trim()) props.push({ key: "font-size", value: `${fontSize.trim()}${fontSizeUnit}` });
        if (fontWeight) props.push({ key: "font-weight", value: fontWeight });
        if (lineHeight.trim()) props.push({ key: "line-height", value: `${lineHeight.trim()}${lineHeightUnit}` });
        if (letterSpacing.trim()) props.push({ key: "letter-spacing", value: `${letterSpacing.trim()}${letterSpacingUnit}` });
        payload = { name: name.trim(), value: fontFamily.trim() || name.trim(), category: "Typography", projectId, properties: props };
        break;
      }
      case "Size":
        payload = { name: name.trim(), value: `${sizeValue.trim()}${sizeUnit}`, category: "Size", projectId };
        break;
      case "Spacing":
        payload = { name: name.trim(), value: `${spacingValue.trim()}${spacingUnit}`, category: "Spacing", projectId };
        break;
      case "Radius":
        payload = { name: name.trim(), value: `${radiusValue.trim()}${radiusUnit}`, category: "Radius", projectId };
        break;
      case "Motion": {
        const props: Property[] = [];
        if (duration.trim()) props.push({ key: "duration", value: `${duration.trim()}${durationUnit}` });
        if (easing.trim()) props.push({ key: "easing", value: easing.trim() });
        payload = {
          name: name.trim(),
          value: duration.trim() ? `${duration.trim()}${durationUnit}` : name.trim(),
          category: "Motion",
          projectId,
          properties: props,
        };
        break;
      }
      default:
        payload = { name: name.trim(), value: otherValue.trim(), category: "Other", projectId };
    }

    setSubmitting(true);
    try {
      const url = isEditing ? `/api/rules/${editRule!._id}` : "/api/rules";
      const method = isEditing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(isEditing ? "Failed to update token" : "Failed to create token");
      onCreated();
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  }

  const inputBase: React.CSSProperties = {
    width: "100%",
    border: "0.8px solid var(--ui-border)",
    borderRadius: "8px",
    padding: "10px 14px",
    fontFamily: "var(--font-sans)",
    fontSize: "14px",
    background: "var(--ui-fill-1)",
    color: "var(--ui-text-1)",
    outline: "none",
    boxSizing: "border-box",
  };

  const fieldLabel: React.CSSProperties = {
    fontFamily: "var(--font-sans)",
    fontSize: "13px",
    fontWeight: 500,
    color: "var(--ui-text-1)",
    display: "block",
    marginBottom: "6px",
  };

  const namePlaceholder: Record<ModalCategory, string> = {
    Colors:     "e.g. color-primary-500",
    Typography: "e.g. body-primary-1-bold",
    Size:       "e.g. size-icon-md",
    Spacing:    "e.g. spacing-4",
    Radius:     "e.g. radius-card",
    Motion:     "e.g. motion-ease-out",
    Other:      "Token name",
  };

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px", zIndex: 50 }}
      onClick={onClose}
    >
      <div
        style={{
          background: "var(--ui-fill-1)",
          borderRadius: "20px",
          border: "1px solid var(--ui-border)",
          padding: "24px",
          width: "480px",
          maxWidth: "100%",
          maxHeight: "80vh",
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Heading + close */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "20px", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>
            {isEditing ? "Edit token" : "New token"}
          </h2>
          <button
            onClick={onClose}
            style={{ background: "none", border: "none", cursor: "pointer", fontSize: "18px", color: "var(--ui-text-2)", lineHeight: 1, padding: "2px" }}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {/* Category selector */}
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <span style={fieldLabel}>Category</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {MODAL_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                style={{
                  padding: "6px 12px",
                  borderRadius: "40px",
                  border: "0.8px solid var(--ui-border)",
                  background: category === cat ? "var(--ui-text-1)" : "var(--ui-fill-3)",
                  color: category === cat ? "var(--ui-fill-1)" : "var(--ui-text-2)",
                  fontFamily: "var(--font-sans)",
                  fontSize: "13px",
                  fontWeight: 400,
                  cursor: "pointer",
                }}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic fields */}
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>

          {/* Token name — always present */}
          <div>
            <label style={fieldLabel}>Token name</label>
            <input
              autoFocus
              type="text"
              value={name}
              onChange={(e) => { setName(e.target.value); setNameError(""); }}
              placeholder={namePlaceholder[category]}
              style={inputBase}
            />
            {nameError && (
              <p style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "#dc2626", margin: "4px 0 0 0" }}>{nameError}</p>
            )}
          </div>

          {/* ── Colors ── */}
          {category === "Colors" && (
            <div>
              <label style={fieldLabel}>Color value</label>
              {/* Hex / RGB tab row */}
              <div style={{ display: "flex", borderBottom: "0.8px solid var(--ui-border)", marginBottom: "12px" }}>
                {(["Hex", "RGB"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setColorTab(tab.toLowerCase() as "hex" | "rgb")}
                    style={{
                      padding: "6px 0",
                      marginRight: "16px",
                      marginBottom: "-0.8px",
                      fontFamily: "var(--font-sans)",
                      fontSize: "13px",
                      fontWeight: colorTab === tab.toLowerCase() ? 500 : 400,
                      color: colorTab === tab.toLowerCase() ? "var(--ui-text-1)" : "var(--ui-text-2)",
                      background: "none",
                      border: "none",
                      borderBottom: colorTab === tab.toLowerCase() ? "2px solid var(--ui-text-1)" : "2px solid transparent",
                      cursor: "pointer",
                    }}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {colorTab === "hex" ? (
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <div style={{ position: "relative", flex: 1 }}>
                    <span style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)", fontFamily: "var(--font-mono)", fontSize: "14px", color: "var(--ui-text-2)", userSelect: "none", pointerEvents: "none" }}>
                      #
                    </span>
                    <input
                      type="text"
                      value={colorHex}
                      onChange={(e) => { setColorHex(e.target.value); setColorError(""); }}
                      placeholder="443460"
                      maxLength={7}
                      style={{ ...inputBase, paddingLeft: "30px" }}
                    />
                  </div>
                  <div style={{
                    width: "38px",
                    height: "38px",
                    borderRadius: "8px",
                    flexShrink: 0,
                    background: hexPreview ?? "var(--ui-fill-3)",
                    border: "0.8px solid var(--ui-border)",
                    transition: "background 80ms ease",
                  }} />
                </div>
              ) : (
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  {([
                    { label: "R", val: colorR, set: setColorR },
                    { label: "G", val: colorG, set: setColorG },
                    { label: "B", val: colorB, set: setColorB },
                  ] as const).map(({ label, val, set }) => (
                    <input
                      key={label}
                      type="number"
                      min={0}
                      max={255}
                      value={val}
                      onChange={(e) => (set as React.Dispatch<React.SetStateAction<string>>)(e.target.value)}
                      placeholder={label}
                      style={{ ...inputBase, textAlign: "center", flex: 1, width: "auto" }}
                    />
                  ))}
                  <div style={{
                    width: "38px",
                    height: "38px",
                    borderRadius: "8px",
                    flexShrink: 0,
                    background: hexPreview ?? "var(--ui-fill-3)",
                    border: "0.8px solid var(--ui-border)",
                    transition: "background 80ms ease",
                  }} />
                </div>
              )}
              {colorError && (
                <p style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "#dc2626", margin: "4px 0 0 0" }}>{colorError}</p>
              )}
            </div>
          )}

          {/* ── Typography ── */}
          {category === "Typography" && (
            <>
              <div>
                <label style={fieldLabel}>Font name</label>
                <input
                  type="text"
                  value={fontFamily}
                  onChange={(e) => setFontFamily(e.target.value)}
                  placeholder="e.g. Lora, Plus Jakarta Sans"
                  style={inputBase}
                />
              </div>
              <div>
                <label style={fieldLabel}>Font size</label>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    type="text"
                    value={fontSize}
                    onChange={(e) => setFontSize(e.target.value)}
                    placeholder="20"
                    style={{ ...inputBase, flex: 1, width: "auto" }}
                  />
                  <UnitToggle units={["px", "pt", "rem"]} value={fontSizeUnit} onChange={setFontSizeUnit} />
                </div>
              </div>
              <div>
                <label style={fieldLabel}>Weight</label>
                <select
                  value={fontWeight}
                  onChange={(e) => setFontWeight(e.target.value)}
                  style={{ ...inputBase, cursor: "pointer" }}
                >
                  {FONT_WEIGHTS.map((w) => (
                    <option key={w.value} value={w.value}>{w.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={fieldLabel}>Line height</label>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    type="text"
                    value={lineHeight}
                    onChange={(e) => setLineHeight(e.target.value)}
                    placeholder="120"
                    style={{ ...inputBase, flex: 1, width: "auto" }}
                  />
                  <UnitToggle units={["%", "px"]} value={lineHeightUnit} onChange={setLineHeightUnit} />
                </div>
              </div>
              <div>
                <label style={fieldLabel}>Letter spacing</label>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    type="text"
                    value={letterSpacing}
                    onChange={(e) => setLetterSpacing(e.target.value)}
                    placeholder="-1"
                    style={{ ...inputBase, flex: 1, width: "auto" }}
                  />
                  <UnitToggle units={["%", "px", "em"]} value={letterSpacingUnit} onChange={setLetterSpacingUnit} />
                </div>
              </div>
            </>
          )}

          {/* ── Size ── */}
          {category === "Size" && (
            <div>
              <label style={fieldLabel}>Size value</label>
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <input
                  type="text"
                  value={sizeValue}
                  onChange={(e) => setSizeValue(e.target.value)}
                  placeholder="24"
                  style={{ ...inputBase, flex: 1, width: "auto" }}
                />
                <UnitToggle units={["px", "rem", "%"]} value={sizeUnit} onChange={setSizeUnit} />
              </div>
            </div>
          )}

          {/* ── Spacing ── */}
          {category === "Spacing" && (
            <div>
              <label style={fieldLabel}>Spacing value</label>
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <input
                  type="text"
                  value={spacingValue}
                  onChange={(e) => setSpacingValue(e.target.value)}
                  placeholder="16"
                  style={{ ...inputBase, flex: 1, width: "auto" }}
                />
                <UnitToggle units={["px", "rem"]} value={spacingUnit} onChange={setSpacingUnit} />
              </div>
            </div>
          )}

          {/* ── Radius ── */}
          {category === "Radius" && (
            <div>
              <label style={fieldLabel}>Border radius</label>
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <input
                  type="text"
                  value={radiusValue}
                  onChange={(e) => setRadiusValue(e.target.value)}
                  placeholder="12"
                  style={{ ...inputBase, flex: 1, width: "auto" }}
                />
                <UnitToggle units={["px", "%"]} value={radiusUnit} onChange={setRadiusUnit} />
                <div style={{
                  width: "40px",
                  height: "40px",
                  flexShrink: 0,
                  borderRadius: radiusUnit === "%" ? `${Math.min(50, radiusPx)}%` : `${radiusPx}px`,
                  background: "color-mix(in srgb, var(--color-vira-primary-500) 15%, transparent)",
                  border: "1px solid color-mix(in srgb, var(--color-vira-primary-500) 40%, transparent)",
                }} />
              </div>
            </div>
          )}

          {/* ── Motion ── */}
          {category === "Motion" && (
            <>
              <div>
                <label style={fieldLabel}>Duration</label>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="200"
                    style={{ ...inputBase, flex: 1, width: "auto" }}
                  />
                  <UnitToggle units={["ms", "s"]} value={durationUnit} onChange={setDurationUnit} />
                </div>
              </div>
              <div>
                <label style={fieldLabel}>Easing</label>
                <input
                  type="text"
                  value={easing}
                  onChange={(e) => setEasing(e.target.value)}
                  placeholder="e.g. cubic-bezier(0.4, 0, 0.2, 1)"
                  style={inputBase}
                />
              </div>
            </>
          )}

          {/* ── Other ── */}
          {category === "Other" && (
            <div>
              <label style={fieldLabel}>Value</label>
              <input
                type="text"
                value={otherValue}
                onChange={(e) => setOtherValue(e.target.value)}
                placeholder="Token value"
                style={inputBase}
              />
            </div>
          )}

        </div>

        {/* Footer */}
        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: "8px", paddingTop: "4px" }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              fontFamily: "var(--font-sans)",
              fontSize: "14px",
              color: "var(--ui-text-2)",
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: "10px 16px",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!name.trim() || submitting}
            style={{
              background: "#29292E",
              color: "white",
              borderRadius: "40px",
              padding: "10px 24px",
              fontFamily: "var(--font-sans)",
              fontSize: "14px",
              fontWeight: 500,
              border: "none",
              cursor: !name.trim() || submitting ? "not-allowed" : "pointer",
              opacity: !name.trim() || submitting ? 0.4 : 1,
            }}
          >
            {isEditing ? "Save changes" : "Create token"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Toast ─────────────────────────────────────────────────────────────────────

function Toast({ message }: { message: string }) {
  return (
    <div style={{
      position: "fixed",
      bottom: "24px",
      left: "50%",
      transform: "translateX(-50%)",
      background: "#29292E",
      color: "#fff",
      borderRadius: "40px",
      padding: "10px 20px",
      fontFamily: "var(--font-sans)",
      fontSize: "14px",
      fontWeight: 500,
      zIndex: 100,
      pointerEvents: "none",
      whiteSpace: "nowrap",
    }}>
      {message}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function MemoryPage() {
  const { projectId } = useProject();
  const [activeTab, setActiveTab] = useState<ActiveTab>("tokens");
  const [compAddTriggered, setCompAddTriggered] = useState(false);
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRules, setSelectedRules] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showImportMenu, setShowImportMenu] = useState(false);
  const [showFigmaModal, setShowFigmaModal] = useState(false);
  const [showGitHubModal, setShowGitHubModal] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [bulkPreview, setBulkPreview] = useState<ReturnType<typeof parseBulkText> | null>(null);
  const [editingRule, setEditingRule] = useState<Rule | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const importMenuRef = useRef<HTMLDivElement>(null);

  const [bulkText, setBulkText] = useState("");
  const [filterText, setFilterText] = useState("");
  const [filterCategory, setFilterCategory] = useState("All");

  useEffect(() => {
    if (projectId) fetchRules();
    else setLoading(false);
  }, [projectId]);

  useEffect(() => {
    setFilterText("");
    setFilterCategory("All");
  }, [projectId]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (importMenuRef.current && !importMenuRef.current.contains(e.target as Node)) {
        setShowImportMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  async function fetchRules() {
    try {
      if (!projectId) { setLoading(false); return; }
      const res = await fetch(`/api/rules?projectId=${projectId}`, { credentials: "include" });
      const data = await res.json();
      setRules(data);
    } catch (err) {
      console.error("Failed to fetch rules:", err);
    } finally {
      setLoading(false);
    }
  }

  function handleBulkPreview() {
    if (!bulkText.trim() || !projectId) return;
    setBulkPreview(parseBulkText(bulkText, projectId));
  }

  async function confirmBulkImport() {
    if (!bulkPreview || !projectId) return;
    try {
      for (const rule of bulkPreview) {
        await fetch("/api/rules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(rule),
        });
      }
      const count = bulkPreview.length;
      await fetchRules();
      setShowBulkImport(false);
      setBulkText("");
      setBulkPreview(null);
      showToast(`${count} token${count !== 1 ? "s" : ""} imported`);
    } catch (err) {
      console.error("Failed to bulk import:", err);
    }
  }

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  }

  async function deleteSelected() {
    if (selectedRules.size === 0) return;
    if (!confirm(`Delete ${selectedRules.size} tokens?`)) return;
    try {
      const ids = Array.from(selectedRules).join(",");
      await fetch(`/api/rules?ids=${ids}&projectId=${projectId}`, { method: "DELETE", credentials: "include" });
      await fetchRules();
      setSelectedRules(new Set());
    } catch (err) {
      console.error("Failed to delete rules:", err);
    }
  }

  async function deleteAll() {
    if (rules.length === 0) return;
    if (!confirm(`Delete all ${rules.length} tokens? This cannot be undone.`)) return;
    try {
      const ids = rules.map((r) => r._id).join(",");
      await fetch(`/api/rules?ids=${ids}&projectId=${projectId}`, { method: "DELETE", credentials: "include" });
      await fetchRules();
      setSelectedRules(new Set());
    } catch (err) {
      console.error("Failed to delete all rules:", err);
    }
  }

  function toggleRule(id: string) {
    const next = new Set(selectedRules);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelectedRules(next);
  }

  function handleCopyRule(rule: Rule) {
    navigator.clipboard.writeText(buildCopyText(rule));
    setCopiedId(rule._id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  const filteredRules = rules.filter((rule) => {
    const matchesCat = filterCategory === "All" || rule.category === filterCategory;
    const q = filterText.toLowerCase().trim();
    const matchesText = !q || rule.name.toLowerCase().includes(q) || rule.value.toLowerCase().includes(q);
    return matchesCat && matchesText;
  });

  const isFiltering = filterText.trim() !== "" || filterCategory !== "All";

  const groupedSections = ALL_CATEGORIES.slice(1).map((cat) => ({
    cat,
    sectionRules: filteredRules.filter((r) => r.category === cat),
  })).filter(({ sectionRules }) => sectionRules.length > 0);

  const lastSynced: string | null = (() => {
    const ts = rules.map((r) => (r.updatedAt ? new Date(r.updatedAt).getTime() : 0)).filter((t) => t > 0);
    return ts.length ? relativeTime(new Date(Math.max(...ts))) : null;
  })();

  const inputStyle = {
    backgroundColor: "var(--ui-fill-1)",
    borderColor: "var(--ui-border)",
    color: "var(--ui-text-1)",
    fontFamily: "var(--font-sans)",
  };

  const DROPDOWN_ITEMS = [
    { key: "single", label: "Single item", action: () => { setShowNewModal(true); setShowImportMenu(false); } },
    { key: "bulk", label: "Bulk import", action: () => { setShowBulkImport(true); setShowImportMenu(false); } },
    { key: "figma", label: "Figma import", action: () => { setShowFigmaModal(true); setShowImportMenu(false); } },
    { key: "github", label: "GitHub import", action: () => { setShowGitHubModal(true); setShowImportMenu(false); } },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <style>{`
        .motion-dot {
          transition: left 0ms;
          transform: translateY(-50%);
        }
        .motion-card:hover .motion-dot {
          left: calc(100% - 16px) !important;
          transition: left var(--m-dur, 300ms) var(--m-ease, ease);
        }
        .memory-card {
          flex: 0 0 calc(25% - 12px);
          min-width: 200px;
        }
        @media (max-width: 768px) {
          .memory-card { flex: 0 0 calc(50% - 8px); }
        }
        @media (max-width: 480px) {
          .memory-card { flex: 0 0 100%; }
        }
      `}</style>

      {/* ── Three-level header ─────────────────────────────────────────── */}
      <div style={{
        position: "sticky",
        top: 0,
        zIndex: 10,
        background: "var(--ui-fill-1)",
        borderBottom: "0.8px solid var(--ui-border)",
        flexShrink: 0,
      }}>

        {/* Level 1 — page title */}
        <div style={{
          display: "flex",
          padding: "16px 24px 12px 24px",
          justifyContent: "space-between",
          alignItems: "center",
        }}>
          <h1 style={{ fontFamily: "var(--font-sans)", fontSize: "24px", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>
            Memory
          </h1>
          {activeTab === "composition" && (
            <button
              onClick={() => setCompAddTriggered(true)}
              style={{
                background: "#29292E",
                color: "#FFFFFF",
                borderRadius: "40px",
                padding: "10px 20px",
                fontFamily: "var(--font-sans)",
                fontSize: "14px",
                fontWeight: 500,
                border: "none",
                cursor: "pointer",
              }}
            >
              Add composition rule
            </button>
          )}
        </div>

        {/* Level 2 — pill tabs */}
        <div style={{ display: "flex", gap: "8px", padding: "0 24px 12px 24px" }}>
          {(["tokens", "composition", "brand-profile"] as const).map((tab) => {
            const labels: Record<ActiveTab, string> = { tokens: "Tokens", composition: "Composition", "brand-profile": "Brand Profile" };
            const icons: Record<ActiveTab, string> = { tokens: "sell", composition: "layers", "brand-profile": "palette" };
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "8px 14px",
                  borderRadius: "40px",
                  border: "0.8px solid",
                  borderColor: active ? "transparent" : "var(--ui-border)",
                  background: active ? "var(--ui-text-1)" : "transparent",
                  fontFamily: "var(--font-sans)",
                  fontSize: "13px",
                  fontWeight: active ? 500 : 400,
                  color: active ? "var(--ui-fill-1)" : "var(--ui-text-2)",
                  cursor: "pointer",
                  transition: "background 120ms ease, color 120ms ease",
                }}
              >
                <Icon name={icons[tab]} size={16} />
                {labels[tab]}
              </button>
            );
          })}
        </div>

        {/* Level 3 — filters + search + actions (tokens tab only) */}
        {activeTab === "tokens" && (
          <div style={{ borderTop: "0.8px solid var(--ui-border)" }}>
            {/* Category chips */}
            <div style={{ display: "flex", gap: "8px", padding: "12px 24px 0 24px", flexWrap: "wrap" }}>
              {CHIP_CATEGORIES.map((cat) => {
                const active = filterCategory === cat;
                return (
                  <button
                    key={cat}
                    onClick={() => setFilterCategory(active ? "All" : cat)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                      padding: "6px 12px",
                      borderRadius: "40px",
                      border: "0.8px solid var(--ui-border)",
                      background: active ? "var(--ui-text-1)" : "transparent",
                      fontFamily: "var(--font-sans)",
                      fontSize: "13px",
                      fontWeight: 400,
                      color: active ? "var(--ui-fill-1)" : "var(--ui-text-2)",
                      cursor: "pointer",
                      transition: "background 120ms ease, color 120ms ease",
                    }}
                  >
                    <Icon name={CHIP_ICONS[cat]} size={16} />
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Filters pill + search + action buttons */}
            <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 24px" }}>
              <button
                onClick={() => isFiltering && (setFilterText(""), setFilterCategory("All"))}
                style={{
                  background: "var(--ui-text-1)",
                  color: "var(--ui-fill-1)",
                  borderRadius: "40px",
                  padding: "8px 16px",
                  fontFamily: "var(--font-sans)",
                  fontSize: "13px",
                  fontWeight: 500,
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  border: "none",
                  cursor: isFiltering ? "pointer" : "default",
                  flexShrink: 0,
                }}
              >
                <Icon name="tune" size={16} />
                Filters
                {isFiltering && (
                  <>
                    <span style={{ width: "1px", height: "12px", background: "rgba(255,255,255,0.25)", margin: "0 2px" }} />
                    <span style={{ lineHeight: 1 }}>×</span>
                  </>
                )}
              </button>

              <div style={{ position: "relative", flex: 1 }}>
                <span style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--ui-text-2)", display: "flex" }}>
                  <Icon name="search" size={16} />
                </span>
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Search tokens"
                  style={{
                    ...inputStyle,
                    width: "100%",
                    border: "0.8px solid var(--ui-border)",
                    borderRadius: "40px",
                    padding: "8px 16px 8px 36px",
                    fontSize: "14px",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {selectedRules.size > 0 ? (
                <button
                  onClick={deleteSelected}
                  style={{ fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, color: "#dc2626", background: "none", border: "none", cursor: "pointer", padding: "6px 12px", flexShrink: 0 }}
                >
                  Delete {selectedRules.size}
                </button>
              ) : rules.length > 0 && (
                <button
                  onClick={deleteAll}
                  style={{ fontFamily: "var(--font-sans)", fontSize: "13px", color: "#dc2626", background: "none", border: "none", cursor: "pointer", padding: "6px 12px", opacity: 0.6, flexShrink: 0 }}
                >
                  Clear all
                </button>
              )}

              {/* Add new token dropdown */}
              <div style={{ position: "relative", flexShrink: 0 }} ref={importMenuRef}>
                <button
                  onClick={() => setShowImportMenu(!showImportMenu)}
                  style={{
                    background: "#29292E",
                    color: "#FFFFFF",
                    borderRadius: "40px",
                    padding: "10px 20px",
                    fontFamily: "var(--font-sans)",
                    fontSize: "14px",
                    fontWeight: 500,
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  Add new token
                  <Icon name={showImportMenu ? "keyboard_arrow_up" : "keyboard_arrow_down"} size={16} />
                </button>

                {showImportMenu && (
                  <div style={{
                    position: "absolute",
                    top: "calc(100% + 4px)",
                    right: 0,
                    background: "var(--ui-fill-1)",
                    border: "0.8px solid var(--ui-border)",
                    borderRadius: "12px",
                    padding: "4px",
                    minWidth: "160px",
                    zIndex: 20,
                  }}>
                    {DROPDOWN_ITEMS.map((item) => (
                      <button
                        key={item.key}
                        onClick={item.action}
                        style={{
                          display: "block",
                          width: "100%",
                          textAlign: "left",
                          padding: "8px 12px",
                          fontFamily: "var(--font-sans)",
                          fontSize: "14px",
                          color: "var(--ui-text-1)",
                          borderRadius: "8px",
                          border: "none",
                          background: "transparent",
                          cursor: "pointer",
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.background = item.key === "figma" ? "var(--ui-fill-4)" : "var(--ui-fill-3)";
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.background = "transparent";
                        }}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Composition tab ─────────────────────────────────────────────── */}
      {activeTab === "composition" && projectId && (
        <div style={{ flex: "1 0 0", overflow: "auto" }}>
          <CompositionTab
            projectId={projectId}
            addTriggered={compAddTriggered}
            onAddHandled={() => setCompAddTriggered(false)}
            showToast={showToast}
          />
        </div>
      )}

      {/* ── Brand Profile tab ────────────────────────────────────────────── */}
      {activeTab === "brand-profile" && projectId && (
        <div style={{ flex: "1 0 0", overflow: "auto" }}>
          <BrandProfileTab projectId={projectId} showToast={showToast} />
        </div>
      )}

      {activeTab === "tokens" && <>
      {/* ── Content ─────────────────────────────────────────────────────── */}
      <div style={{ flex: "1 0 0", overflow: "auto" }}>
        {loading ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "64px 24px" }}>
            <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
          </div>
        ) : rules.length === 0 ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "80px 24px", gap: "16px" }}>
            <svg width="42" height="42" viewBox="0 0 42 42" fill="none">
              <rect x="1" y="1" width="16" height="16" rx="2" stroke="var(--ui-border)" strokeWidth="1.5" />
              <rect x="25" y="1" width="16" height="16" rx="2" stroke="var(--ui-border)" strokeWidth="1.5" />
              <rect x="1" y="25" width="16" height="16" rx="2" stroke="var(--ui-border)" strokeWidth="1.5" />
              <rect x="25" y="25" width="16" height="16" rx="2" stroke="var(--ui-border)" strokeWidth="1.5" />
            </svg>
            <div style={{ textAlign: "center" }}>
              <p style={{ fontFamily: "var(--font-sans)", fontSize: "15px", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 8px 0" }}>
                Memory is empty
              </p>
              <p style={{ fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-2)", maxWidth: "320px", lineHeight: 1.6, margin: 0 }}>
                Your design tokens will appear here once you sync from Figma or add them manually.
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <button
                onClick={() => setShowFigmaModal(true)}
                style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, color: "var(--color-vira-primary-500)", background: "none", border: "none", cursor: "pointer", padding: 0 }}
              >
                Sync from Figma →
              </button>
              <span style={{ color: "var(--ui-border)" }}>·</span>
              <button
                onClick={() => setShowNewModal(true)}
                style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, color: "var(--color-vira-primary-500)", background: "none", border: "none", cursor: "pointer", padding: 0 }}
              >
                Add a token manually →
              </button>
            </div>
          </div>
        ) : filteredRules.length === 0 ? (
          <div style={{ padding: "48px 24px", textAlign: "center" }}>
            <p style={{ fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-2)" }}>
              No tokens match this filter.
            </p>
          </div>
        ) : (
          <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "32px" }}>
            {groupedSections.map(({ cat, sectionRules }) => (
              <div key={cat} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <h2 style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "22px",
                  fontWeight: 500,
                  color: "var(--ui-text-1)",
                  margin: 0,
                }}>
                  {cat}
                </h2>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignContent: "flex-start" }}>
                  {sectionRules.map((rule) => (
                    <RuleCard
                      key={rule._id}
                      rule={rule}
                      sectionRules={sectionRules}
                      copied={copiedId === rule._id}
                      onCopy={() => handleCopyRule(rule)}
                      selected={selectedRules.has(rule._id)}
                      onToggle={() => toggleRule(rule._id)}
                      onEdit={() => setEditingRule(rule)}
                    />
                  ))}
                </div>
              </div>
            ))}
            {lastSynced && (
              <p style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "var(--ui-text-2)", textAlign: "center", opacity: 0.6, margin: 0 }}>
                Last updated {lastSynced}
              </p>
            )}
          </div>
        )}
      </div>
      </>}

      {/* ── Figma Import Modal ──────────────────────────────────────────── */}
      {showFigmaModal && <FigmaImportModal onClose={() => setShowFigmaModal(false)} />}

      {/* ── GitHub Import Modal ─────────────────────────────────────────── */}
      {showGitHubModal && (
        <GitHubImportModal
          projectId={projectId ?? ""}
          onClose={() => setShowGitHubModal(false)}
          onImported={fetchRules}
        />
      )}

      {/* ── New Token Modal ─────────────────────────────────────────────── */}
      {showNewModal && (
        <NewTokenModal
          projectId={projectId ?? ""}
          onClose={() => setShowNewModal(false)}
          onCreated={fetchRules}
        />
      )}

      {/* ── Edit Token Modal ────────────────────────────────────────────── */}
      {editingRule && (
        <NewTokenModal
          key={editingRule._id}
          projectId={projectId ?? ""}
          editRule={editingRule}
          onClose={() => setEditingRule(null)}
          onCreated={() => { fetchRules(); showToast("Token updated"); }}
        />
      )}

      {/* ── Bulk Import Modal ───────────────────────────────────────────── */}
      {showBulkImport && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px", zIndex: 50 }}
          onClick={() => { setShowBulkImport(false); setBulkPreview(null); }}
        >
          <div
            style={{ background: "var(--ui-fill-1)", borderRadius: "20px", border: "1px solid var(--ui-border)", padding: "24px", width: "520px", maxWidth: "100%", maxHeight: "80vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: "20px" }}
            onClick={(e) => e.stopPropagation()}
          >
            {bulkPreview === null ? (
              <>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "20px", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>Bulk import</h2>
                  <button onClick={() => setShowBulkImport(false)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "18px", color: "var(--ui-text-2)", lineHeight: 1, padding: "2px" }}>×</button>
                </div>
                <p style={{ fontFamily: "var(--font-sans)", fontSize: "14px", color: "var(--ui-text-2)", margin: 0 }}>
                  Paste CSS custom properties — one per line. Categories are inferred from token names.
                </p>
                <textarea
                  autoFocus
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  style={{ ...inputStyle, fontFamily: "var(--font-mono)", fontSize: "13px", padding: "12px", borderRadius: "10px", border: "0.8px solid var(--ui-border)", resize: "none", outline: "none", width: "100%", boxSizing: "border-box" }}
                  rows={10}
                  placeholder={"--color-primary: #10b981;\n--spacing-4: 16px;\n--radius-md: 12px;"}
                />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                  <button
                    type="button"
                    onClick={() => setShowBulkImport(false)}
                    style={{ fontFamily: "var(--font-sans)", fontSize: "14px", color: "var(--ui-text-2)", background: "none", border: "none", cursor: "pointer", padding: "10px 16px" }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleBulkPreview}
                    disabled={!bulkText.trim()}
                    style={{ background: "#29292E", color: "white", borderRadius: "40px", padding: "10px 24px", fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, border: "none", cursor: !bulkText.trim() ? "not-allowed" : "pointer", opacity: !bulkText.trim() ? 0.4 : 1 }}
                  >
                    Preview tokens
                  </button>
                </div>
              </>
            ) : (
              <>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "20px", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>Preview</h2>
                    <span style={{ fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, background: "var(--ui-fill-3)", color: "var(--ui-text-2)", borderRadius: "40px", padding: "2px 10px" }}>
                      {bulkPreview.length} token{bulkPreview.length !== 1 ? "s" : ""}
                    </span>
                  </div>
                  <button onClick={() => { setShowBulkImport(false); setBulkPreview(null); }} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "18px", color: "var(--ui-text-2)", lineHeight: 1, padding: "2px" }}>×</button>
                </div>
                {/* Category chips */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                  {Object.entries(
                    bulkPreview.reduce((acc, r) => { acc[r.category] = (acc[r.category] ?? 0) + 1; return acc; }, {} as Record<string, number>)
                  ).map(([cat, count]) => (
                    <span key={cat} style={{ fontFamily: "var(--font-sans)", fontSize: "12px", fontWeight: 500, background: "var(--ui-fill-3)", color: "var(--ui-text-2)", borderRadius: "40px", padding: "3px 10px", border: "0.8px solid var(--ui-border)" }}>
                      {cat} <span style={{ color: "var(--ui-text-1)" }}>{count}</span>
                    </span>
                  ))}
                </div>
                {/* Token list */}
                <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "280px", overflowY: "auto" }}>
                  {bulkPreview.slice(0, 20).map((t, i) => (
                    <div key={i} style={{ display: "flex", gap: "8px", alignItems: "center", padding: "6px 10px", borderRadius: "8px", background: "var(--ui-fill-2)" }}>
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--ui-text-1)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        --{t.name}
                      </span>
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--ui-text-2)", flexShrink: 0, maxWidth: "120px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {t.value || "—"}
                      </span>
                      <span style={{ fontSize: "10px", color: "var(--ui-text-2)", flexShrink: 0, background: "var(--ui-fill-3)", borderRadius: "4px", padding: "1px 6px", border: "0.8px solid var(--ui-border)" }}>
                        {t.category}
                      </span>
                    </div>
                  ))}
                  {bulkPreview.length > 20 && (
                    <p style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "var(--ui-text-2)", textAlign: "center", margin: "4px 0 0 0", fontStyle: "italic" }}>
                      +{bulkPreview.length - 20} more
                    </p>
                  )}
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                  <button
                    type="button"
                    onClick={() => setBulkPreview(null)}
                    style={{ fontFamily: "var(--font-sans)", fontSize: "14px", color: "var(--ui-text-2)", background: "none", border: "0.8px solid var(--ui-border)", borderRadius: "40px", cursor: "pointer", padding: "10px 20px" }}
                  >
                    ← Back
                  </button>
                  <button
                    onClick={confirmBulkImport}
                    style={{ background: "#29292E", color: "white", borderRadius: "40px", padding: "10px 24px", fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, border: "none", cursor: "pointer" }}
                  >
                    Import {bulkPreview.length} token{bulkPreview.length !== 1 ? "s" : ""}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {toastMsg && <Toast message={toastMsg} />}
    </div>
  );
}
