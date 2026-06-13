"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useParams, notFound } from "next/navigation";
import { useProject } from "@/lib/context/ProjectContext";
import { inferCategory } from "@/lib/inferCategory";
import { Icon } from "@/components/Icon";
import { Button, Chip, IconButton, Input, PageSection, Table } from "@/components/ui";
import type { Column } from "@/components/ui";
import { ColorCard, ColorGroupedSection } from "@/components/ui/ColorTokenGrid";
import GitHubImportModal from "@/components/GitHubImportModal";
import { ImportModalShell } from "@/components/ImportModalShell";
import CompositionTab from "@/components/CompositionTab";
import BrandProfileTab from "@/components/BrandProfileTab";
import PageHeader from "@/components/PageHeader";
import { BRAND } from "@/constants/brand";
import { TOKEN_IMPORT_OPTIONS, type TokenImportOptionId } from "@/lib/tokenImportOptions";
import { type Relationship, RELATIONSHIP_LABELS } from "@/components/ui";
import { COMPOSITION_CATEGORIES } from "@/components/CompositionTab";
import FilterControl from "@/components/FilterControl";
import { SECTION_HEADER, DIVIDER, menuItemStyle, CLEAR_ITEM } from "@/lib/styles";
import { CATEGORY_ICONS, RELATIONSHIP_ICONS } from "@/constants/categoryIcons";

type ActiveTab = "tokens" | "composition" | "design-profile";

const FIGMA_PLUGIN_URL = BRAND.figmaPluginUrl;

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

const TOKEN_CATEGORIES = [
  { id: "Typography", label: "Typography", icon: "title" },
  { id: "Colors",     label: "Colors",     icon: "colors" },
  { id: "Size",       label: "Size",       icon: "height" },
  { id: "Spacing",    label: "Spacing",    icon: "align_justify_space_between" },
  { id: "Radius",     label: "Radius",     icon: "line_curve" },
  { id: "Other",      label: "Other",      icon: "adjust" },
] as const;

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
      backgroundColor: "var(--primary-500)",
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

function CardActions({ copied, onCopy, onEdit }: { copied: boolean; onCopy: () => void; onEdit?: () => void }) {
  return (
    <div
      className="opacity-0 group-hover:opacity-100 transition-opacity"
      style={{
        position: "absolute",
        top: "8px",
        right: "8px",
        display: "flex",
        gap: "var(--0-375)",
        zIndex: 5,
      }}
    >
      <button
        onClick={(e) => { e.stopPropagation(); onCopy(); }}
        title={copied ? "Copied!" : "Copy"}
        style={{
          background: "var(--ui-fill-3)",
          border: "none",
          borderRadius: "var(--radius-pill)",
          padding: "var(--0-375)",
          color: "var(--ui-text-2)",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
        }}
      >
        <Icon name={copied ? "check" : "content_copy"} size={16} />
      </button>
      {onEdit && (
        <button
          onClick={(e) => { e.stopPropagation(); onEdit(); }}
          title="Edit token"
          style={{
            background: "var(--ui-fill-3)",
            border: "none",
            borderRadius: "var(--radius-pill)",
            padding: "var(--0-375)",
            color: "var(--ui-text-2)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
          }}
        >
          <Icon name="edit" size={16} />
        </button>
      )}
    </div>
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
  borderRadius: "var(--card-radius-list)",
  border: "0.8px solid var(--ui-border)",
  background: "var(--ui-fill-2)",
  overflow: "hidden",
  cursor: "pointer",
  display: "flex",
};

function selectedBorder(selected: boolean): React.CSSProperties {
  return selected ? { border: "0.8px solid var(--primary-500)" } : {};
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
        background: "var(--ui-fill-3)",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        flexShrink: 0,
      }}>
        <span style={{
          fontFamily: family,
          fontSize: "var(--text-metric)",
          fontWeight: weight,
          color: "var(--ui-text-1)",
          lineHeight: "var(--line-height-tight)",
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
        padding: "var(--0-75)",
        gap: "var(--0-5)",
        minWidth: 0,
        overflow: "hidden",
      }}>
        <p style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-small)",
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
                  fontFamily: "var(--font-jetbrains)",
                  fontSize: "var(--text-small)",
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
            <span style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>
              {rule.value}
            </span>
          )}
        </div>
      </div>

      <CardActions copied={copied} onCopy={onCopy} onEdit={onEdit} />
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
      <div style={{ padding: "var(--1)", flex: 1 }}>
        <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 12px 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: "40px" }}>
          {rule.name}
        </p>
        <div style={{ height: "6px", borderRadius: "3px", background: "var(--ui-fill-3)", marginBottom: "8px" }}>
          <div style={{ height: "6px", borderRadius: "3px", width: `${pct}%`, backgroundColor: "var(--primary-500)", opacity: 0.65 }} />
        </div>
        <p style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", margin: 0 }}>{rule.value}</p>
      </div>
      <CardActions copied={copied} onCopy={onCopy} onEdit={onEdit} />
      {selected && <SelectedDot />}
    </div>
  );
}

function SpacingCard({ rule, min, max, copied, onCopy, selected, onToggle, onEdit }: CardProps & { min: number; max: number }) {
  const px = parsePx(rule.value);
  const pct = max > min ? Math.max(4, ((px - min) / (max - min)) * 96 + 4) : 50;
  return (
    <div onClick={onToggle} className="group memory-card" style={{ ...baseCard, ...selectedBorder(selected) }}>
      <div style={{ padding: "var(--1)", flex: 1 }}>
        <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 12px 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: "40px" }}>
          {rule.name}
        </p>
        <div style={{ display: "flex", alignItems: "center", gap: "4px", marginBottom: "8px" }}>
          <div style={{
            height: "12px",
            borderRadius: "2px",
            width: `${pct}%`,
            backgroundColor: "color-mix(in srgb, var(--primary-500) 40%, transparent)",
            border: "1px solid color-mix(in srgb, var(--primary-500) 60%, transparent)",
          }} />
        </div>
        <p style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", margin: 0 }}>{rule.value}</p>
      </div>
      <CardActions copied={copied} onCopy={onCopy} onEdit={onEdit} />
      {selected && <SelectedDot />}
    </div>
  );
}

function RadiusCard({ rule, copied, onCopy, selected, onToggle, onEdit }: CardProps) {
  const px = Math.min(parsePx(rule.value), 32);
  return (
    <div onClick={onToggle} className="group memory-card" style={{ ...baseCard, ...selectedBorder(selected) }}>
      <div style={{ padding: "var(--1)", flex: 1 }}>
        <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 12px 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: "40px" }}>
          {rule.name}
        </p>
        <div style={{ display: "flex", alignItems: "flex-end", gap: "12px" }}>
          <div style={{
            width: "36px", height: "36px", flexShrink: 0,
            borderRadius: `${px}px`,
            border: "2px solid var(--primary-500)",
            opacity: 0.6,
            backgroundColor: "color-mix(in srgb, var(--primary-500) 10%, transparent)",
          }} />
          <p style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", margin: "0 0 2px 0" }}>{rule.value}</p>
        </div>
      </div>
      <CardActions copied={copied} onCopy={onCopy} onEdit={onEdit} />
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
      <div style={{ padding: "var(--1)", flex: 1 }}>
        <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 12px 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: "40px" }}>
          {rule.name}
        </p>
        <div style={{ position: "relative", height: "16px", borderRadius: "8px", overflow: "hidden", background: "var(--ui-fill-3)", marginBottom: "8px" }}>
          <div className="motion-dot" style={{ position: "absolute", top: "50%", width: "12px", height: "12px", borderRadius: "50%", backgroundColor: "var(--primary-500)", left: "4px" }} />
        </div>
        <p style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", margin: 0 }}>{dur}{ease ? ` · ${ease}` : ""}</p>
      </div>
      <CardActions copied={copied} onCopy={onCopy} onEdit={onEdit} />
      {selected && <SelectedDot />}
    </div>
  );
}

function OtherCard({ rule, copied, onCopy, selected, onToggle, onEdit }: CardProps) {
  return (
    <div onClick={onToggle} className="group memory-card" style={{ ...baseCard, ...selectedBorder(selected) }}>
      <div style={{ padding: "var(--1)", flex: 1 }}>
        <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 8px 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", paddingRight: "40px" }}>
          {rule.name}
        </p>
        <p style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{rule.value || "—"}</p>
      </div>
      <CardActions copied={copied} onCopy={onCopy} onEdit={onEdit} />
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
    case "Colors":     return <ColorCard rule={rule} selected={props.selected} onSelect={props.onToggle} onEdit={props.onEdit} />;
    case "Typography": return <TypographyCard {...props} />;
    case "Size":       return <SizeCard {...props} min={min} max={max} />;
    case "Spacing":    return <SpacingCard {...props} min={min} max={max} />;
    case "Radius":     return <RadiusCard {...props} />;
    case "Motion":     return <MotionCard {...props} />;
    default:           return <OtherCard {...props} />;
  }
}

// ── Figma Import Modal ────────────────────────────────────────────────────────

const figmaIcon = (
  <svg width="24" height="24" viewBox="0 0 38 57" fill="none" aria-hidden="true">
    <path d="M19 28.5C19 26.1131 19.9482 23.8239 21.636 22.136C23.3239 20.4482 25.6131 19.5 28 19.5C30.3869 19.5 32.6761 20.4482 34.364 22.136C36.0518 23.8239 37 26.1131 37 28.5C37 30.8869 36.0518 33.1761 34.364 34.864C32.6761 36.5518 30.3869 37.5 28 37.5C25.6131 37.5 23.3239 36.5518 21.636 34.864C19.9482 33.1761 19 30.8869 19 28.5Z" fill="#1ABCFE"/>
    <path d="M1 47.5C1 45.1131 1.94821 42.8239 3.63604 41.136C5.32387 39.4482 7.61305 38.5 10 38.5H19V47.5C19 49.8869 18.0518 52.1761 16.364 53.864C14.6761 55.5518 12.3869 56.5 10 56.5C7.61305 56.5 5.32387 55.5518 3.63604 53.864C1.94821 52.1761 1 49.8869 1 47.5Z" fill="#0ACF83"/>
    <path d="M19 0.5V19.5H28C30.3869 19.5 32.6761 18.5518 34.364 16.864C36.0518 15.1761 37 12.8869 37 10.5C37 8.11305 36.0518 5.82387 34.364 4.13604C32.6761 2.44821 30.3869 1.5 28 1.5L19 0.5Z" fill="#FF7262"/>
    <path d="M1 10.5C1 12.8869 1.94821 15.1761 3.63604 16.864C5.32387 18.5518 7.61305 19.5 10 19.5H19V1.5H10C7.61305 1.5 5.32387 2.44821 3.63604 4.13604C1.94821 5.82387 1 8.11305 1 10.5Z" fill="#F24E1E"/>
    <path d="M1 28.5C1 30.8869 1.94821 33.1761 3.63604 34.864C5.32387 36.5518 7.61305 37.5 10 37.5H19V19.5H10C7.61305 19.5 5.32387 20.4482 3.63604 22.136C1.94821 23.8239 1 26.1131 1 28.5Z" fill="#A259FF"/>
  </svg>
);

function FigmaImportModal({ onClose }: { onClose: () => void }) {
  return (
    <ImportModalShell
      icon={figmaIcon}
      title="Sync your design tokens from Figma"
      onClose={onClose}
      footer={
        <>
          <a
            href={FIGMA_PLUGIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              background: "var(--ui-text-1)",
              color: "var(--ui-fill-1)",
              padding: "var(--0-5) var(--1-25)",
              borderRadius: "var(--radius-pill)",
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-secondary)",
              fontWeight: 500,
              textDecoration: "none",
              display: "flex",
              alignItems: "center",
            }}
          >
            Install plugin →
          </a>
          <Link
            href="/account#integrations"
            style={{
              background: "var(--ui-fill-3)",
              color: "var(--ui-text-1)",
              border: "0.8px solid var(--ui-border)",
              padding: "var(--0-5) var(--1-25)",
              borderRadius: "var(--radius-pill)",
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-secondary)",
              fontWeight: 500,
              textDecoration: "none",
              display: "flex",
              alignItems: "center",
            }}
          >
            Generate API key →
          </Link>
        </>
      }
    >
      <ol style={{ margin: 0, paddingLeft: "var(--1-25)", display: "flex", flexDirection: "column", gap: "var(--0-75)" }}>
        <li style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-body)", color: "var(--ui-text-1)", lineHeight: 1.5 }}>
          Install the Vira plugin from Figma Community
        </li>
        <li style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-body)", color: "var(--ui-text-1)", lineHeight: 1.5 }}>
          Generate an API key in Account → Integrations
        </li>
        <li style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-body)", color: "var(--ui-text-1)", lineHeight: 1.5 }}>
          In the plugin: paste your API key and Project ID, click{" "}
          <strong>Collect variables &amp; styles</strong>, then click{" "}
          <strong>Sync to Vira</strong>
        </li>
        <li style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-body)", color: "var(--ui-text-1)", lineHeight: 1.5 }}>
          Tokens appear in Memory and Vira begins analysing them for suggested relationships
        </li>
      </ol>
    </ImportModalShell>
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
            fontSize: "var(--text-small)",
            fontFamily: "var(--font-jakarta)",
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
    fontFamily: "var(--font-jakarta)",
    fontSize: "var(--text-secondary)",
    background: "var(--ui-fill-1)",
    color: "var(--ui-text-1)",
    outline: "none",
    boxSizing: "border-box",
  };

  const fieldLabel: React.CSSProperties = {
    fontFamily: "var(--font-jakarta)",
    fontSize: "var(--text-secondary)",
    fontWeight: 500,
    color: "var(--ui-text-1)",
    display: "block",
    marginBottom: "var(--0-5)",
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
    <ImportModalShell
      title={isEditing ? "Edit token" : "New token"}
      onClose={onClose}
      footer={
        <>
          <Button variant="text" onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={handleSubmit}
            disabled={!name.trim()}
            loading={submitting}
          >
            {isEditing ? "Save changes" : "Create token"}
          </Button>
        </>
      }
    >
      {/* Category selector */}
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <span style={fieldLabel}>Category</span>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
          {MODAL_CATEGORIES.map((cat) => (
            <Chip
              key={cat}
              variant="category"
              active={category === cat}
              size="sm"
              onClick={() => setCategory(cat)}
            >
              {cat}
            </Chip>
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
            <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--color-destructive)", margin: "4px 0 0 0" }}>{nameError}</p>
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
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--text-secondary)",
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
                  <span style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)", fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", userSelect: "none", pointerEvents: "none" }}>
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
              <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--color-destructive)", margin: "4px 0 0 0" }}>{colorError}</p>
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
                background: "color-mix(in srgb, var(--primary-500) 15%, transparent)",
                border: "1px solid color-mix(in srgb, var(--primary-500) 40%, transparent)",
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
    </ImportModalShell>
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
      background: "var(--ui-text-1)",
      color: "var(--ui-fill-1)",
      borderRadius: "40px",
      padding: "var(--0-625) var(--1-25)",
      fontFamily: "var(--font-jakarta)",
      fontSize: "var(--text-secondary)",
      fontWeight: 500,
      zIndex: 100,
      pointerEvents: "none",
      whiteSpace: "nowrap",
    }}>
      {message}
    </div>
  );
}

// ── TokenTableView ────────────────────────────────────────────────────────────

function getTokenNamespace(name: string): string {
  const idx = name.indexOf("-");
  return idx > 0 ? name.slice(0, idx) : name;
}

const TOKEN_COLUMNS: Column<Rule>[] = [
  {
    type: "url",
    key: "name",
    width: "1fr",
    header: "Token name",
    mono: true,
    value: (r) => r.name,
  },
  {
    type: "custom",
    key: "value",
    width: "180px",
    header: "Value",
    render: (r) => {
      const preview = (() => {
        switch (r.category) {
          case "Colors": {
            if (!isHex(r.value)) return null;
            return (
              <span style={{
                width: 14, height: 14, flexShrink: 0,
                borderRadius: "var(--radius-xs)",
                background: r.value,
                border: "1px solid var(--ui-border)",
              }} />
            );
          }
          case "Typography": {
            const family = getProp(r, "font-family") || "inherit";
            return (
              <span style={{
                display: "inline-flex", alignItems: "center", justifyContent: "center",
                width: 14, height: 14, flexShrink: 0,
                fontFamily: family,
                fontSize: 13, lineHeight: 1,
                color: "var(--ui-text-1)",
                userSelect: "none",
              }}>
                Aa
              </span>
            );
          }
          case "Size": {
            const px = parsePx(r.value);
            const widthPct = Math.min(px / 32, 1) * 100;
            return (
              <span style={{
                display: "inline-flex", alignItems: "center",
                width: 14, height: 14, flexShrink: 0,
              }}>
                <span style={{
                  display: "block", width: "100%", height: 4,
                  borderRadius: 2,
                  background: "var(--ui-fill-3)",
                  overflow: "hidden",
                }}>
                  <span style={{
                    display: "block", height: "100%", width: `${widthPct}%`,
                    backgroundColor: "var(--primary-500)",
                    opacity: 0.65,
                  }} />
                </span>
              </span>
            );
          }
          case "Spacing": {
            const px = parsePx(r.value);
            const widthPct = Math.min(px / 32, 1) * 100;
            return (
              <span style={{
                display: "inline-flex", alignItems: "center",
                width: 14, height: 14, flexShrink: 0,
              }}>
                <span style={{
                  display: "block", height: 6, width: `${widthPct}%`,
                  borderRadius: 1,
                  backgroundColor: "color-mix(in srgb, var(--primary-500) 40%, transparent)",
                  border: "1px solid color-mix(in srgb, var(--primary-500) 60%, transparent)",
                  minWidth: 2,
                }} />
              </span>
            );
          }
          case "Radius": {
            const px = parsePx(r.value);
            const clampedRadius = Math.min(px, 7);
            return (
              <span style={{
                width: 14, height: 14, flexShrink: 0,
                display: "inline-block",
                borderRadius: `${clampedRadius}px`,
                border: "1px solid var(--primary-500)",
                opacity: 0.7,
                backgroundColor: "color-mix(in srgb, var(--primary-500) 10%, transparent)",
              }} />
            );
          }
          case "Motion":
          case "Other":
          default:
            return null;
        }
      })();

      return (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--0-5)", overflow: "hidden" }}>
          {preview}
          <span style={{
            fontFamily: "var(--font-jetbrains)",
            fontSize: "var(--text-small)",
            color: "var(--ui-text-1)",
            minWidth: 0, flex: 1,
            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          }}>
            {r.value || "—"}
          </span>
        </div>
      );
    },
  },
  {
    type: "custom",
    key: "category",
    width: "110px",
    header: "Category",
    render: (r) => (
      <span style={{
        fontFamily: "var(--font-jakarta)",
        fontSize: "var(--text-small)",
        color: "var(--ui-text-2)",
        display: "block",
        width: "100%",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      }}>
        {r.category}
      </span>
    ),
  },
  {
    type: "custom",
    key: "namespace",
    width: "110px",
    header: "Namespace",
    render: (r) => (
      <span style={{
        fontFamily: "var(--font-jetbrains)",
        fontSize: "var(--text-small)",
        color: "var(--ui-text-2)",
        display: "block",
        width: "100%",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      }}>
        {getTokenNamespace(r.name)}
      </span>
    ),
  },
];

function TokenTableView({
  rules,
  onEdit,
  selectedRules,
  onToggle,
}: {
  rules: Rule[];
  onEdit: (rule: Rule) => void;
  selectedRules: Set<string>;
  onToggle: (id: string) => void;
}) {
  const columns: Column<Rule>[] = [
    {
      type: "custom",
      key: "selection",
      width: "32px",
      render: (rule) => (
        <div style={{ display: "flex", justifyContent: "center", width: "100%" }}>
          <input
            type="checkbox"
            checked={selectedRules.has(rule._id)}
            onChange={(e) => {
              e.stopPropagation();
              onToggle(rule._id);
            }}
            onClick={(e) => e.stopPropagation()}
            style={{ cursor: "pointer", margin: 0, accentColor: "var(--primary-500)" }}
            aria-label={`Select ${rule.name || "token"}`}
          />
        </div>
      ),
    },
    ...TOKEN_COLUMNS,
  ];

  return (
    <Table
      columns={columns}
      rows={rules}
      rowKey={(r) => r._id}
      onRowClick={(r) => onEdit(r)}
      density="compact"
      showHeader
      groupBy={{
        value: (r) => r.category,
        order: (a, b) => ALL_CATEGORIES.indexOf(a) - ALL_CATEGORIES.indexOf(b),
      }}
      emptyState={{ headline: "No tokens yet", subtext: "Sync from Figma or add tokens manually to build your library." }}
    />
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

function toggle<T>(set: Set<T>, val: T): Set<T> {
  const next = new Set(set);
  next.has(val) ? next.delete(val) : next.add(val);
  return next;
}

const VALID_TABS = ["tokens", "composition", "design-profile"] as const;

function MemoryTabPage() {
  const params = useParams<{ tab: string }>();
  const tab = params.tab;
  if (!VALID_TABS.includes(tab as typeof VALID_TABS[number])) {
    notFound();
  }

  const { projectId } = useProject();

  const [compAddTriggered, setCompAddTriggered] = useState(false);
  const [compRelTypes, setCompRelTypes] = useState<Set<Relationship>>(new Set());
  const [compCategories, setCompCategories] = useState<Set<string>>(new Set());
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
  const [pendingDeleteAll, setPendingDeleteAll] = useState(false);
  const [pendingDeleteSelected, setPendingDeleteSelected] = useState(false);
  const importMenuRef = useRef<HTMLDivElement>(null);
  const viewControlsRef = useRef<HTMLDivElement>(null);

  const [bulkText, setBulkText] = useState("");
  const [filterText, setFilterText] = useState("");
  const [activeCategories, setActiveCategories] = useState<Set<string>>(new Set());
  const [viewControlsOpen, setViewControlsOpen] = useState(false);
  const [tokensView, setTokensView] = useState<"grid" | "list">("grid");

  useEffect(() => {
    if (projectId) fetchRules();
    else setLoading(false);
  }, [projectId]);

  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel("vira-memory");
      channel.onmessage = () => {
        if (projectId) fetchRules();
      };
    } catch {}
    return () => { channel?.close(); };
  }, [projectId]);

  useEffect(() => {
    setFilterText("");
    setActiveCategories(new Set());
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

  useEffect(() => {
    if (!viewControlsOpen) return;
    function handleClick(e: MouseEvent) {
      if (!viewControlsRef.current?.contains(e.target as Node)) {
        setViewControlsOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setViewControlsOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [viewControlsOpen]);

  function toggleCategory(id: string) {
    setActiveCategories(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function clearCategories() {
    setActiveCategories(new Set());
  }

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
      notifyTokensChanged();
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

  function notifyTokensChanged() {
    window.dispatchEvent(new CustomEvent("vira:tokens-changed"));
  }

  function deleteSelected() {
    if (selectedRules.size === 0) return;
    setPendingDeleteSelected(true);
  }

  async function executeDeleteSelected() {
    setPendingDeleteSelected(false);
    try {
      const ids = Array.from(selectedRules).join(",");
      await fetch(`/api/rules?ids=${ids}&projectId=${projectId}`, { method: "DELETE", credentials: "include" });
      await fetchRules();
      notifyTokensChanged();
      setSelectedRules(new Set());
    } catch (err) {
      console.error("Failed to delete rules:", err);
    }
  }

  function deleteAll() {
    if (rules.length === 0) return;
    setPendingDeleteAll(true);
  }

  async function executeDeleteAll() {
    setPendingDeleteAll(false);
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
    const matchesCat = activeCategories.size === 0 || activeCategories.has(rule.category);
    const q = filterText.toLowerCase().trim();
    const matchesText = !q || rule.name.toLowerCase().includes(q) || rule.value.toLowerCase().includes(q);
    return matchesCat && matchesText;
  });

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
    fontFamily: "var(--font-jakarta)",
  };

  function handleImportOption(id: TokenImportOptionId) {
    switch (id) {
      case "single":  setShowNewModal(true);    break;
      case "bulk":    setShowBulkImport(true);  break;
      case "figma":   setShowFigmaModal(true);  break;
      case "github":  setShowGitHubModal(true); break;
    }
    setShowImportMenu(false);
  }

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
          min-width: var(--card-min-width);
        }
        @media (max-width: 768px) {
          .memory-card { flex: 0 0 calc(50% - 8px); }
        }
        @media (max-width: 480px) {
          .memory-card { flex: 0 0 100%; }
        }
        .color-group-row:hover {
          background: var(--ui-fill-2) !important;
        }
      `}</style>

      <PageHeader
        primary="Memory"
        secondary={
          tab === "design-profile"
            ? "Design Profile"
            : (tab as string).charAt(0).toUpperCase() + (tab as string).slice(1)
        }
        filterSlot={
          tab === "tokens" ? (
            <div ref={viewControlsRef} style={{ position: "relative", flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => setViewControlsOpen(prev => !prev)}
                aria-haspopup="true"
                aria-expanded={viewControlsOpen}
                aria-label="View controls"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "var(--ui-fill-2)",
                  border: "1px solid var(--ui-border)",
                  borderRadius: "var(--radius-md)",
                  width: 30,
                  height: 30,
                  cursor: "pointer",
                  color: "var(--ui-text-1)",
                  position: "relative",
                }}
              >
                <span
                  className="material-symbols-rounded"
                  style={{
                    fontVariationSettings: "'FILL' 0",
                    fontSize: "var(--text-body)",
                  }}
                >
                  tune
                </span>
                {activeCategories.size > 0 && (
                  <span style={{
                    position: "absolute",
                    top: "calc(-1 * var(--0-25))",
                    right: "calc(-1 * var(--0-25))",
                    background: "var(--primary-500)",
                    color: "var(--ui-fill-1)",
                    borderRadius: "var(--radius-pill)",
                    padding: "0 var(--0-25)",
                    fontSize: "var(--text-small)",
                    fontWeight: 500,
                    minWidth: "var(--1)",
                    textAlign: "center",
                    lineHeight: 1,
                  }}>
                    {activeCategories.size}
                  </span>
                )}
              </button>

              {viewControlsOpen && (() => {
                const sectionHeaderStyle: React.CSSProperties = {
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-small)",
                  fontWeight: 500,
                  color: "var(--ui-text-2)",
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  padding: "var(--0-5) var(--0-75) var(--0-25) var(--0-75)",
                  margin: 0,
                };
                return (
                  <div
                    role="menu"
                    style={{
                      position: "absolute",
                      top: "100%",
                      right: 0,
                      marginTop: "var(--0-5)",
                      background: "var(--ui-fill-1)",
                      border: "1px solid var(--ui-border)",
                      borderRadius: "var(--radius-md)",
                      padding: "var(--0-5)",
                      minWidth: "240px",
                      zIndex: 20,
                      display: "flex",
                      flexDirection: "column",
                      gap: "var(--0-25)",
                      boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
                    }}
                  >
                    {/* FILTER */}
                    <p style={sectionHeaderStyle}>Filter</p>
                    {TOKEN_CATEGORIES.map(({ id, label, icon }) => {
                      const checked = activeCategories.has(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={checked}
                          onClick={() => toggleCategory(id)}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "var(--0-75)",
                            padding: "var(--0-5) var(--0-75)",
                            background: checked ? "var(--ui-fill-3)" : "transparent",
                            border: "none",
                            borderRadius: "var(--radius-sm)",
                            cursor: "pointer",
                            fontFamily: "var(--font-jakarta)",
                            fontSize: "var(--text-secondary)",
                            color: "var(--ui-text-1)",
                            textAlign: "left",
                          }}
                        >
                          <span
                            className="material-symbols-rounded"
                            style={{
                              fontVariationSettings: checked ? "'FILL' 1" : "'FILL' 0",
                              fontSize: "var(--text-body)",
                              transition: "font-variation-settings 150ms ease",
                            }}
                          >
                            {icon}
                          </span>
                          <span style={{ flex: 1 }}>{label}</span>
                        </button>
                      );
                    })}
                    {activeCategories.size > 0 && (
                      <button
                        type="button"
                        onClick={clearCategories}
                        style={{
                          padding: "var(--0-5) var(--0-75)",
                          background: "transparent",
                          border: "none",
                          borderRadius: "var(--radius-sm)",
                          cursor: "pointer",
                          fontFamily: "var(--font-jakarta)",
                          fontSize: "var(--text-small)",
                          color: "var(--ui-text-2)",
                          textAlign: "left",
                        }}
                      >
                        Clear filters
                      </button>
                    )}

                    {/* DIVIDER */}
                    <div style={{ height: "1px", background: "var(--ui-border)", margin: "var(--0-25) 0" }} />

                    {/* VIEW */}
                    <p style={sectionHeaderStyle}>View</p>
                    <div style={{ display: "flex", gap: "var(--0-25)", padding: "var(--0-25) var(--0-75)" }}>
                      {(["grid", "list"] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setTokensView(v)}
                          aria-pressed={tokensView === v}
                          style={{
                            flex: 1,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: "var(--0-5)",
                            padding: "var(--0-5)",
                            background: tokensView === v ? "var(--ui-fill-3)" : "transparent",
                            border: "1px solid var(--ui-border)",
                            borderRadius: "var(--radius-sm)",
                            cursor: "pointer",
                            fontFamily: "var(--font-jakarta)",
                            fontSize: "var(--text-small)",
                            color: "var(--ui-text-1)",
                          }}
                        >
                          <span
                            className="material-symbols-rounded"
                            style={{
                              fontVariationSettings: tokensView === v ? "'FILL' 1" : "'FILL' 0",
                              fontSize: "var(--text-body)",
                              transition: "font-variation-settings 150ms ease",
                            }}
                          >
                            {v === "grid" ? "grid_view" : "table_rows"}
                          </span>
                          {v === "grid" ? "Grid" : "List"}
                        </button>
                      ))}
                    </div>

                    {/* DIVIDER */}
                    <div style={{ height: "1px", background: "var(--ui-border)", margin: "var(--0-25) 0" }} />

                    {/* MANAGE */}
                    <p style={sectionHeaderStyle}>Manage</p>
                    {selectedRules.size > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setViewControlsOpen(false);
                          deleteSelected();
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "var(--0-75)",
                          padding: "var(--0-5) var(--0-75)",
                          background: "transparent",
                          border: "none",
                          borderRadius: "var(--radius-sm)",
                          cursor: "pointer",
                          fontFamily: "var(--font-jakarta)",
                          fontSize: "var(--text-secondary)",
                          color: "var(--color-destructive)",
                          textAlign: "left",
                        }}
                      >
                        <span className="material-symbols-rounded" style={{ fontVariationSettings: "'FILL' 0", fontSize: "var(--text-body)" }}>
                          delete
                        </span>
                        Delete selected ({selectedRules.size})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={deleteAll}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "var(--0-75)",
                        padding: "var(--0-5) var(--0-75)",
                        background: "transparent",
                        border: "none",
                        borderRadius: "var(--radius-sm)",
                        cursor: "pointer",
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-secondary)",
                        color: "var(--color-destructive)",
                        textAlign: "left",
                      }}
                    >
                      <span
                        className="material-symbols-rounded"
                        style={{
                          fontVariationSettings: "'FILL' 0",
                          fontSize: "var(--text-body)",
                        }}
                      >
                        delete
                      </span>
                      Delete all tokens
                    </button>
                  </div>
                );
              })()}
            </div>
          ) : tab === "composition" ? (
            <FilterControl activeCount={compRelTypes.size + compCategories.size}>
              <p style={SECTION_HEADER}>Relationship</p>
              {(["works_well_with", "doesnt_work_with", "derived_from"] as const).map((rel) => {
                const checked = compRelTypes.has(rel);
                return (
                  <button
                    key={rel}
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={checked}
                    onClick={() => setCompRelTypes((prev) => toggle(prev, rel))}
                    style={menuItemStyle(checked)}
                  >
                    <span
                      className="material-symbols-rounded"
                      style={{
                        fontVariationSettings: checked ? "'FILL' 1" : "'FILL' 0",
                        fontSize: "var(--text-body)",
                        transition: "font-variation-settings 150ms ease",
                        flexShrink: 0,
                      }}
                    >
                      {RELATIONSHIP_ICONS[rel]}
                    </span>
                    <span style={{ flex: 1 }}>{RELATIONSHIP_LABELS[rel]}</span>
                  </button>
                );
              })}
              <div style={DIVIDER} />
              <p style={SECTION_HEADER}>Category</p>
              {COMPOSITION_CATEGORIES.map((cat) => {
                const checked = compCategories.has(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={checked}
                    onClick={() => setCompCategories((prev) => toggle(prev, cat))}
                    style={menuItemStyle(checked)}
                  >
                    <span
                      className="material-symbols-rounded"
                      style={{
                        fontVariationSettings: checked ? "'FILL' 1" : "'FILL' 0",
                        fontSize: "var(--text-body)",
                        transition: "font-variation-settings 150ms ease",
                        flexShrink: 0,
                      }}
                    >
                      {CATEGORY_ICONS[cat] ?? "adjust"}
                    </span>
                    <span style={{ flex: 1 }}>{cat}</span>
                  </button>
                );
              })}
              {(compRelTypes.size + compCategories.size) > 0 && (
                <button
                  type="button"
                  style={CLEAR_ITEM}
                  onClick={() => {
                    setCompRelTypes(new Set());
                    setCompCategories(new Set());
                  }}
                >
                  Clear filters
                </button>
              )}
            </FilterControl>
          ) : undefined
        }
        actionSlot={
          tab === "tokens" ? (
            <div style={{ position: "relative", flexShrink: 0 }} ref={importMenuRef}>
              <button
                type="button"
                onClick={() => setShowImportMenu(!showImportMenu)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "var(--0-5)",
                  background: "var(--ui-fill-2)",
                  border: "1px solid var(--ui-border)",
                  borderRadius: "var(--radius-pill)",
                  padding: "var(--0-25) var(--0-75)",
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-small)",
                  color: "var(--ui-text-1)",
                  cursor: "pointer",
                }}
              >
                <span
                  className="material-symbols-rounded"
                  style={{
                    fontVariationSettings: "'FILL' 0",
                    fontSize: "var(--text-body)",
                  }}
                >
                  add
                </span>
                Add token
              </button>

              {showImportMenu && (
                <div style={{
                  position: "absolute",
                  top: "calc(100% + 4px)",
                  right: 0,
                  background: "var(--ui-fill-1)",
                  border: "1px solid var(--ui-border)",
                  borderRadius: "var(--radius-md)",
                  padding: "var(--0-25)",
                  minWidth: "160px",
                  zIndex: 20,
                  boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
                }}>
                  {TOKEN_IMPORT_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      onClick={() => handleImportOption(option.id)}
                      style={{
                        display: "block",
                        width: "100%",
                        textAlign: "left",
                        padding: "var(--0-5) var(--0-75)",
                        fontFamily: "var(--font-jakarta)",
                        fontSize: "var(--text-secondary)",
                        color: "var(--ui-text-1)",
                        borderRadius: "var(--radius-sm)",
                        border: "none",
                        background: "transparent",
                        cursor: "pointer",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = "var(--ui-fill-3)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "transparent";
                      }}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : undefined
        }
      />

      {/* ── Composition tab */}
      {tab === "composition" && projectId && (
        <div style={{ flex: "1 0 0", overflow: "auto" }}>
          <CompositionTab
            projectId={projectId}
            addTriggered={compAddTriggered}
            onAddHandled={() => setCompAddTriggered(false)}
            showToast={showToast}
            filterRelationshipTypes={compRelTypes}
            filterCategories={compCategories}
          />
        </div>
      )}

      {/* ── Design Profile tab */}
      {tab === "design-profile" && projectId && (
        <div style={{ flex: "1 0 0", overflow: "auto" }}>
          <BrandProfileTab projectId={projectId} showToast={showToast} />
        </div>
      )}

      {tab === "tokens" && <>
      {/* ── Content */}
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
              <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 8px 0" }}>
                Memory is empty
              </p>
              <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", maxWidth: "320px", lineHeight: "var(--line-height-prose)", margin: 0 }}>
                Bring in your tokens using one of the options below.
              </p>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--0-75)", justifyContent: "center" }}>
              {TOKEN_IMPORT_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleImportOption(option.id)}
                  style={{
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--text-secondary)",
                    fontWeight: 500,
                    color: "var(--ui-text-1)",
                    background: "var(--ui-fill-2)",
                    border: "1px solid var(--ui-border)",
                    borderRadius: "var(--radius-pill)",
                    padding: "var(--0-5) var(--1)",
                    cursor: "pointer",
                    lineHeight: "var(--line-height-ui)",
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        ) : filteredRules.length === 0 ? (
          <div style={{ padding: "48px 24px", textAlign: "center" }}>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>
              No tokens match this filter.
            </p>
          </div>
        ) : tokensView === "list" ? (
          <div style={{ padding: "var(--section-gap)" }}>
            <TokenTableView
              rules={filteredRules}
              onEdit={(rule) => setEditingRule(rule)}
              selectedRules={selectedRules}
              onToggle={toggleRule}
            />
            {lastSynced && (
              <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", textAlign: "center", opacity: 0.6, margin: "var(--block-gap) 0 0" }}>
                Last updated {lastSynced}
              </p>
            )}
          </div>
        ) : (
          <div style={{ padding: "var(--section-gap)", display: "flex", flexDirection: "column", gap: "var(--block-gap)" }}>
            {groupedSections.map(({ cat, sectionRules }) => (
              <PageSection key={cat} title={cat}>
                {cat === "Colors" ? (
                  <ColorGroupedSection
                    rules={sectionRules}
                    selectedIds={selectedRules}
                    onSelect={(rule) => toggleRule(rule._id)}
                    onEdit={(rule) => setEditingRule(rule as Rule)}
                  />
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(var(--card-min-width), 1fr))", gap: "12px" }}>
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
                )}
              </PageSection>
            ))}
            {lastSynced && (
              <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", textAlign: "center", opacity: 0.6, margin: 0 }}>
                Last updated {lastSynced}
              </p>
            )}
          </div>
        )}
      </div>
      </>}

      {/* ── Figma Import Modal */}
      {showFigmaModal && <FigmaImportModal onClose={() => setShowFigmaModal(false)} />}

      {/* ── GitHub Import Modal */}
      {showGitHubModal && (
        <GitHubImportModal
          projectId={projectId ?? ""}
          onClose={() => setShowGitHubModal(false)}
          onImported={() => { fetchRules(); notifyTokensChanged(); }}
        />
      )}

      {/* ── New Token Modal */}
      {showNewModal && (
        <NewTokenModal
          projectId={projectId ?? ""}
          onClose={() => setShowNewModal(false)}
          onCreated={() => { fetchRules(); notifyTokensChanged(); }}
        />
      )}

      {/* ── Edit Token Modal */}
      {editingRule && (
        <NewTokenModal
          key={editingRule._id}
          projectId={projectId ?? ""}
          editRule={editingRule}
          onClose={() => setEditingRule(null)}
          onCreated={() => { fetchRules(); notifyTokensChanged(); showToast("Token updated"); }}
        />
      )}

      {/* ── Bulk Import Modal */}
      {showBulkImport && (
        <ImportModalShell
          title={bulkPreview === null ? "Bulk import" : "Preview"}
          onClose={() => { setShowBulkImport(false); setBulkPreview(null); }}
          footer={
            bulkPreview === null ? (
              <>
                <Button variant="text" onClick={() => setShowBulkImport(false)}>Cancel</Button>
                <Button variant="primary" onClick={handleBulkPreview} disabled={!bulkText.trim()}>
                  Preview tokens
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" onClick={() => setBulkPreview(null)}>← Back</Button>
                <Button variant="primary" onClick={confirmBulkImport}>
                  Import {bulkPreview.length} token{bulkPreview.length !== 1 ? "s" : ""}
                </Button>
              </>
            )
          }
        >
          {bulkPreview === null ? (
            <>
              <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-body)", color: "var(--ui-text-1)", margin: 0, lineHeight: 1.5 }}>
                Paste CSS custom properties — one per line. Categories are inferred from token names.
              </p>
              <textarea
                autoFocus
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                style={{ ...inputStyle, fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-secondary)", padding: "12px", borderRadius: "10px", border: "0.8px solid var(--ui-border)", resize: "none", outline: "none", width: "100%", boxSizing: "border-box" }}
                rows={10}
                placeholder={"--color-primary: #10b981;\n--spacing-4: 16px;\n--radius-md: 12px;"}
              />
            </>
          ) : (
            <>
              {/* Token count badge */}
              <div>
                <Chip variant="badge">
                  {bulkPreview.length} token{bulkPreview.length !== 1 ? "s" : ""}
                </Chip>
              </div>
              {/* Category chips */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {Object.entries(
                  bulkPreview.reduce((acc, r) => { acc[r.category] = (acc[r.category] ?? 0) + 1; return acc; }, {} as Record<string, number>)
                ).map(([cat, count]) => (
                  <Chip key={cat} variant="badge">
                    {cat} <span style={{ color: "var(--ui-text-1)" }}>{count}</span>
                  </Chip>
                ))}
              </div>
              {/* Token list */}
              <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "280px", overflowY: "auto" }}>
                {bulkPreview.slice(0, 20).map((t, i) => (
                  <div key={i} style={{ display: "flex", gap: "8px", alignItems: "center", padding: "6px 10px", borderRadius: "8px", background: "var(--ui-fill-2)" }}>
                    <span style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", color: "var(--ui-text-1)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      --{t.name}
                    </span>
                    <span style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", flexShrink: 0, maxWidth: "120px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {t.value || "—"}
                    </span>
                    <span style={{ fontSize: "var(--text-micro)", color: "var(--ui-text-2)", flexShrink: 0, background: "var(--ui-fill-3)", borderRadius: "4px", padding: "1px 6px", border: "0.8px solid var(--ui-border)" }}>
                      {t.category}
                    </span>
                  </div>
                ))}
                {bulkPreview.length > 20 && (
                  <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", textAlign: "center", margin: "4px 0 0 0" }}>
                    +{bulkPreview.length - 20} more
                  </p>
                )}
              </div>
            </>
          )}
        </ImportModalShell>
      )}

      {pendingDeleteAll && (
        <div
          className="fixed inset-0 flex items-center justify-center p-4 z-50"
          style={{ backgroundColor: "var(--color-overlay, rgba(0,0,0,0.5))" }}
          onClick={() => setPendingDeleteAll(false)}
        >
          <div
            className="w-full border"
            style={{ borderRadius: "var(--modal-radius)", maxWidth: "var(--modal-sm)", padding: "var(--modal-padding)", maxHeight: "var(--modal-max-height)", overflowY: "auto", backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)", marginBottom: "12px" }}>
              Delete all tokens
            </h2>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", lineHeight: "var(--line-height-prose)", marginBottom: "20px" }}>
              This will permanently delete all {rules.length} tokens and cannot be undone. Related suggestions and fixes will also be dismissed.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="text" onClick={() => setPendingDeleteAll(false)}>Cancel</Button>
              <button
                onClick={executeDeleteAll}
                style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                  fontWeight: 500,
                  color: "var(--ui-fill-1)",
                  background: "var(--relationship-negative)",
                  border: "none",
                  borderRadius: "var(--radius-pill)",
                  padding: "var(--btn-padding-y-sm) var(--btn-padding-x-sm)",
                  cursor: "pointer",
                  lineHeight: "var(--line-height-ui)",
                }}
              >
                Delete all tokens
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingDeleteSelected && (
        <div
          className="fixed inset-0 flex items-center justify-center p-4 z-50"
          style={{ backgroundColor: "var(--color-overlay, rgba(0,0,0,0.5))" }}
          onClick={() => setPendingDeleteSelected(false)}
        >
          <div
            className="w-full border"
            style={{ borderRadius: "var(--modal-radius)", maxWidth: "var(--modal-sm)", padding: "var(--modal-padding)", maxHeight: "var(--modal-max-height)", overflowY: "auto", backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 600, color: "var(--ui-text-1)", marginBottom: "12px" }}>
              Delete selected tokens
            </h2>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", lineHeight: "var(--line-height-prose)", marginBottom: "20px" }}>
              This will permanently delete {selectedRules.size} selected token{selectedRules.size !== 1 ? "s" : ""} and cannot be undone. Related suggestions and fixes will also be dismissed.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="text" onClick={() => setPendingDeleteSelected(false)}>Cancel</Button>
              <button
                onClick={executeDeleteSelected}
                style={{
                  fontFamily: "var(--font-jakarta)",
                  fontSize: "var(--text-secondary)",
                  fontWeight: 500,
                  color: "var(--ui-fill-1)",
                  background: "var(--relationship-negative)",
                  border: "none",
                  borderRadius: "var(--radius-pill)",
                  padding: "var(--btn-padding-y-sm) var(--btn-padding-x-sm)",
                  cursor: "pointer",
                  lineHeight: "var(--line-height-ui)",
                }}
              >
                Delete selected
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMsg && <Toast message={toastMsg} />}
    </div>
  );
}

export default function MemoryTabRoute() {
  return <MemoryTabPage />;
}
