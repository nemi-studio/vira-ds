"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useProject } from "@/lib/context/ProjectContext";
import { inferCategory } from "@/lib/inferCategory";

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

const FILTER_CATEGORIES = ["All", "Colors", "Typography", "Size", "Spacing", "Radius", "Motion", "Other"];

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

function isCompound(r: Rule) {
  return Array.isArray(r.properties) && r.properties.length > 0;
}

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

// ── Card shared pieces ────────────────────────────────────────────────────────

function SelectedDot() {
  return (
    <div className="absolute top-2.5 left-2.5 w-4 h-4 rounded-full bg-vira-primary-500 flex items-center justify-center z-10">
      <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
        <path d="M1.5 4l2 2 3-3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function CopyBtn({ copied, onCopy }: { copied: boolean; onCopy: (e: React.MouseEvent) => void }) {
  return (
    <button
      onClick={onCopy}
      className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0 px-2 py-1 rounded-lg text-[11px] font-semibold"
      style={{ backgroundColor: "var(--ui-bg-3)", color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}
    >
      {copied ? "Copied!" : "Copy"}
    </button>
  );
}

type CardProps = {
  rule: Rule;
  copied: boolean;
  onCopy: () => void;
  selected: boolean;
  onToggle: () => void;
};

function cardClass(selected: boolean) {
  return `group relative rounded-2xl border cursor-pointer transition-all overflow-hidden ${
    selected
      ? "ring-2 ring-vira-primary-500/30 border-vira-primary-500/40"
      : "border-[var(--color-border)] hover:border-[var(--color-border-subtle)]"
  }`;
}

// ── Category card types ───────────────────────────────────────────────────────

function ColorCard({ rule, copied, onCopy, selected, onToggle }: CardProps) {
  const modes = (rule.properties ?? []).filter((p) => isHex(p.value));
  const isMultiMode = modes.length > 1;
  const light = !isMultiMode && isHex(rule.value) && hexLuminance(rule.value) > 0.85;

  return (
    <div
      onClick={onToggle}
      className={cardClass(selected)}
      style={{ backgroundColor: "var(--ui-bg-1)" }}
    >
      {/* Swatch */}
      {isMultiMode ? (
        <div className="h-16 w-full flex overflow-hidden">
          {modes.map((mode) => {
            const lum = isHex(mode.value) ? hexLuminance(mode.value) : 0.5;
            return (
              <div
                key={mode.key}
                className="flex-1 relative"
                style={{
                  backgroundColor: mode.value,
                  boxShadow: lum > 0.85 ? "inset 0 0 0 1px rgba(0,0,0,0.08)" : undefined,
                }}
              >
                <span
                  className="absolute bottom-1 left-0 right-0 text-center text-[9px] leading-none"
                  style={{
                    fontFamily: "var(--font-sans)",
                    color: lum > 0.45 ? "rgba(0,0,0,0.4)" : "rgba(255,255,255,0.5)",
                  }}
                >
                  {mode.key}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div
          className="h-16 w-full"
          style={{
            backgroundColor: isHex(rule.value) ? rule.value : "var(--ui-bg-2)",
            boxShadow: light ? "inset 0 0 0 1px rgba(0,0,0,0.08)" : undefined,
          }}
        />
      )}

      <div className="p-3">
        <div className="flex items-start justify-between gap-2 mb-1.5">
          <p className="text-[11px] font-semibold truncate" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-mono)" }}>{rule.name}</p>
          <CopyBtn copied={copied} onCopy={(e) => { e.stopPropagation(); onCopy(); }} />
        </div>
        {isMultiMode ? (
          <div className="space-y-0.5">
            {modes.map((mode) => (
              <div key={mode.key} className="flex items-center gap-2">
                <span className="text-[10px] shrink-0 w-8 truncate" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}>{mode.key}</span>
                <span className="text-[10px] truncate" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-mono)" }}>{mode.value}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] truncate" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-mono)" }}>{rule.value}</p>
        )}
      </div>
      {selected && <SelectedDot />}
    </div>
  );
}

function TypographyCard({ rule, copied, onCopy, selected, onToggle }: CardProps) {
  const family  = getProp(rule, "font-family") || rule.value;
  const weight  = getProp(rule, "font-weight") || "400";
  const compound = isCompound(rule);
  const props   = compound ? sortedTypoProps(rule.properties!) : [];

  return (
    <div
      onClick={onToggle}
      className={cardClass(selected)}
      style={{ backgroundColor: "var(--ui-bg-1)" }}
    >
      {/* Preview */}
      <div className="px-4 pt-3 pb-2" style={{ backgroundColor: "var(--ui-bg-2)" }}>
        <p
          style={{
            fontFamily: family,
            fontSize: "18px",
            fontWeight: weight,
            color: "var(--ui-text-1)",
            overflow: "hidden",
            whiteSpace: "nowrap",
            textOverflow: "ellipsis",
          }}
        >
          Aa
        </p>
      </div>

      <div className="p-3">
        <div className="flex items-start justify-between gap-2 mb-2">
          <p className="text-[11px] font-semibold truncate" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-mono)" }}>{rule.name}</p>
          <button
            onClick={(e) => { e.stopPropagation(); onCopy(); }}
            className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0 px-2 py-1 rounded-lg text-[11px] font-semibold"
            style={{ backgroundColor: "var(--ui-bg-3)", color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}
          >
            {copied ? "Copied!" : compound ? "Copy all" : "Copy"}
          </button>
        </div>

        {compound ? (
          <div>
            {props.map((p, i) => (
              <div
                key={p.key}
                className="flex items-center gap-3"
                style={{
                  paddingTop: "3px",
                  paddingBottom: "3px",
                  borderBottom: i < props.length - 1
                    ? "1px solid color-mix(in srgb, var(--color-border) 50%, transparent)"
                    : undefined,
                }}
              >
                <span className="w-24 shrink-0 truncate text-[11px]" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}>
                  {p.key}
                </span>
                <span className="truncate text-[11px]" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-mono)" }}>
                  {p.value}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] truncate" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-mono)" }}>{rule.value}</p>
        )}
      </div>
      {selected && <SelectedDot />}
    </div>
  );
}

function SizeCard({ rule, min, max, copied, onCopy, selected, onToggle }: CardProps & { min: number; max: number }) {
  const px = parsePx(rule.value);
  const pct = max > min ? Math.max(4, ((px - min) / (max - min)) * 96 + 4) : 50;
  return (
    <div
      onClick={onToggle}
      className={cardClass(selected)}
      style={{ backgroundColor: "var(--ui-bg-1)" }}
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-2 mb-3">
          <p className="text-[11px] font-semibold truncate" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-mono)" }}>{rule.name}</p>
          <CopyBtn copied={copied} onCopy={(e) => { e.stopPropagation(); onCopy(); }} />
        </div>
        <div className="h-1.5 rounded-full mb-2" style={{ backgroundColor: "var(--ui-bg-2)" }}>
          <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: "var(--color-vira-primary-500)", opacity: 0.65 }} />
        </div>
        <p className="text-[11px]" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-mono)" }}>{rule.value}</p>
      </div>
      {selected && <SelectedDot />}
    </div>
  );
}

function SpacingCard({ rule, min, max, copied, onCopy, selected, onToggle }: CardProps & { min: number; max: number }) {
  const px = parsePx(rule.value);
  const pct = max > min ? Math.max(4, ((px - min) / (max - min)) * 96 + 4) : 50;
  return (
    <div
      onClick={onToggle}
      className={cardClass(selected)}
      style={{ backgroundColor: "var(--ui-bg-1)" }}
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-2 mb-3">
          <p className="text-[11px] font-semibold truncate" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-mono)" }}>{rule.name}</p>
          <CopyBtn copied={copied} onCopy={(e) => { e.stopPropagation(); onCopy(); }} />
        </div>
        <div className="flex items-center gap-1 mb-2">
          <div
            className="h-3 rounded-sm"
            style={{
              width: `${pct}%`,
              backgroundColor: "color-mix(in srgb, var(--color-vira-primary-500) 40%, transparent)",
              border: "1px solid color-mix(in srgb, var(--color-vira-primary-500) 60%, transparent)",
            }}
          />
        </div>
        <p className="text-[11px]" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-mono)" }}>{rule.value}</p>
      </div>
      {selected && <SelectedDot />}
    </div>
  );
}

function RadiusCard({ rule, copied, onCopy, selected, onToggle }: CardProps) {
  const px = Math.min(parsePx(rule.value), 32);
  return (
    <div
      onClick={onToggle}
      className={cardClass(selected)}
      style={{ backgroundColor: "var(--ui-bg-1)" }}
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-2 mb-3">
          <p className="text-[11px] font-semibold truncate" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-mono)" }}>{rule.name}</p>
          <CopyBtn copied={copied} onCopy={(e) => { e.stopPropagation(); onCopy(); }} />
        </div>
        <div className="flex items-end gap-3">
          <div
            className="w-9 h-9 border-2 shrink-0"
            style={{
              borderRadius: `${px}px`,
              borderColor: "var(--color-vira-primary-500)",
              opacity: 0.6,
              backgroundColor: "color-mix(in srgb, var(--color-vira-primary-500) 10%, transparent)",
            }}
          />
          <p className="text-[11px] mb-0.5" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-mono)" }}>{rule.value}</p>
        </div>
      </div>
      {selected && <SelectedDot />}
    </div>
  );
}

function MotionCard({ rule, copied, onCopy, selected, onToggle }: CardProps) {
  const dur = getProp(rule, "animation-duration") || rule.value;
  const ease = getProp(rule, "animation-timing-function") || "";
  return (
    <div
      onClick={onToggle}
      className={`${cardClass(selected)} motion-card`}
      style={{
        backgroundColor: "var(--ui-bg-1)",
        ...({ "--m-dur": dur, "--m-ease": ease || "ease" } as React.CSSProperties),
      }}
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-2 mb-3">
          <p className="text-[11px] font-semibold truncate" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-mono)" }}>{rule.name}</p>
          <CopyBtn copied={copied} onCopy={(e) => { e.stopPropagation(); onCopy(); }} />
        </div>
        <div className="relative h-4 mb-2 rounded-full overflow-hidden" style={{ backgroundColor: "var(--ui-bg-2)" }}>
          <div
            className="motion-dot absolute top-1/2 w-3 h-3 rounded-full"
            style={{ backgroundColor: "var(--color-vira-primary-500)", left: "4px" }}
          />
        </div>
        <p className="text-[11px]" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-mono)" }}>{dur}{ease ? ` · ${ease}` : ""}</p>
      </div>
      {selected && <SelectedDot />}
    </div>
  );
}

function OtherCard({ rule, copied, onCopy, selected, onToggle }: CardProps) {
  return (
    <div
      onClick={onToggle}
      className={cardClass(selected)}
      style={{ backgroundColor: "var(--ui-bg-1)" }}
    >
      <div className="p-4">
        <div className="flex items-start justify-between gap-2 mb-2">
          <p className="text-[11px] font-semibold truncate" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-mono)" }}>{rule.name}</p>
          <CopyBtn copied={copied} onCopy={(e) => { e.stopPropagation(); onCopy(); }} />
        </div>
        <p className="text-[11px] truncate" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-mono)" }}>{rule.value || "—"}</p>
      </div>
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

// ── Category summary strip ────────────────────────────────────────────────────

const CAT_PREVIEW_COLORS: Record<string, string> = {
  Colors:     "#10b981",
  Typography: "#6366f1",
  Size:       "#f59e0b",
  Spacing:    "#8b5cf6",
  Radius:     "#ec4899",
  Motion:     "#14b8a6",
  Other:      "#94a3b8",
};

function SummaryStrip({
  rules,
  activeCategory,
  onSelect,
}: {
  rules: Rule[];
  activeCategory: string;
  onSelect: (cat: string) => void;
}) {
  const cats = FILTER_CATEGORIES.slice(1).map((cat) => ({
    cat,
    count: rules.filter((r) => r.category === cat).length,
    samples: rules.filter((r) => r.category === cat).slice(0, 4),
  })).filter(({ count }) => count > 0);

  if (cats.length === 0) return null;

  return (
    <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-hide">
      {cats.map(({ cat, count, samples }) => {
        const active = activeCategory === cat;
        const accent = CAT_PREVIEW_COLORS[cat] ?? "#94a3b8";
        return (
          <button
            key={cat}
            onClick={() => onSelect(active ? "All" : cat)}
            className="shrink-0 rounded-xl border p-3 text-left transition-all"
            style={{
              width: "160px",
              height: "80px",
              backgroundColor: active
                ? `color-mix(in srgb, ${accent} 10%, var(--ui-bg-1))`
                : "var(--ui-bg-2)",
              borderColor: active ? accent : "var(--color-border)",
              boxShadow: active ? `0 0 0 1px ${accent}40` : undefined,
            }}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}>{cat}</span>
              <span className="text-[10px] font-semibold tabular-nums" style={{ color: active ? accent : "var(--ui-text-muted)", fontFamily: "var(--font-mono)" }}>{count}</span>
            </div>
            {/* Mini-preview */}
            {cat === "Colors" ? (
              <div className="flex gap-1">
                {samples.map((r) => (
                  <div
                    key={r._id}
                    className="w-4 h-4 rounded-full border border-black/10"
                    style={{ backgroundColor: isHex(r.value) ? r.value : accent }}
                  />
                ))}
              </div>
            ) : cat === "Typography" ? (
              <p className="text-lg font-bold leading-none" style={{ color: accent, opacity: 0.7 }}>Aa</p>
            ) : cat === "Radius" ? (
              <div className="flex gap-1.5 items-end">
                {[4, 8, 16].map((r) => (
                  <div key={r} className="w-4 h-4 border" style={{ borderRadius: `${r}px`, borderColor: accent, opacity: 0.6 }} />
                ))}
              </div>
            ) : cat === "Motion" ? (
              <div className="relative h-3 rounded-full overflow-hidden" style={{ backgroundColor: "var(--color-border)" }}>
                <div className="h-full w-2/3 rounded-full" style={{ backgroundColor: accent, opacity: 0.6 }} />
              </div>
            ) : (
              <div className="flex gap-1 items-end">
                {[30, 50, 80, 60].map((h, i) => (
                  <div key={i} className="w-2 rounded-sm" style={{ height: `${h * 0.2}px`, backgroundColor: accent, opacity: 0.5 }} />
                ))}
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ── Collapsible section ───────────────────────────────────────────────────────

function CategorySection({
  cat,
  sectionRules,
  collapsed,
  onToggle,
  copiedId,
  selectedRules,
  onCopyRule,
  onToggleRule,
}: {
  cat: string;
  sectionRules: Rule[];
  collapsed: boolean;
  onToggle: () => void;
  copiedId: string | null;
  selectedRules: Set<string>;
  onCopyRule: (rule: Rule) => void;
  onToggleRule: (id: string) => void;
}) {
  return (
    <div>
      <button
        onClick={onToggle}
        className="flex items-center gap-2 mb-3 w-full text-left group/sec"
      >
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)", letterSpacing: "0.06em" }}
        >
          {cat}
        </span>
        <span
          className="text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md"
          style={{
            color: "var(--ui-text-muted)",
            backgroundColor: "var(--ui-bg-2)",
            fontFamily: "var(--font-mono)",
          }}
        >
          {sectionRules.length}
        </span>
        <div className="flex-1" />
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          className="transition-transform duration-200"
          style={{ transform: collapsed ? "rotate(-90deg)" : "rotate(0deg)", color: "var(--ui-text-muted)" }}
        >
          <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <div
        className="transition-[grid-template-rows] duration-300 ease-in-out"
        style={{ display: "grid", gridTemplateRows: collapsed ? "0fr" : "1fr" }}
      >
        <div className="overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 pb-6">
            {sectionRules.map((rule) => (
              <RuleCard
                key={rule._id}
                rule={rule}
                sectionRules={sectionRules}
                copied={copiedId === rule._id}
                onCopy={() => onCopyRule(rule)}
                selected={selectedRules.has(rule._id)}
                onToggle={() => onToggleRule(rule._id)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function MemoryPage() {
  const { projectId } = useProject();
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRules, setSelectedRules] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showImportMenu, setShowImportMenu] = useState(false);
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});
  const importMenuRef = useRef<HTMLDivElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);

  const [bannerCollapsed, setBannerCollapsed] = useState(false);
  const [showSyncNotice, setShowSyncNotice] = useState(false);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [showNewModal, setShowNewModal] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);

  const [newRule, setNewRule] = useState({ name: "", value: "", category: "Other" });
  const [bulkText, setBulkText] = useState("");

  const [filterText, setFilterText] = useState("");
  const [filterCategory, setFilterCategory] = useState("All");

  useEffect(() => {
    setBannerCollapsed(localStorage.getItem("vira-figma-banner-collapsed") === "1");
    const map: Record<string, boolean> = {};
    for (const cat of FILTER_CATEGORIES.slice(1)) {
      map[cat] = localStorage.getItem(`vira-memory-collapsed-${cat}`) === "1";
    }
    setCollapsedMap(map);
  }, []);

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
        setShowSyncNotice(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    return () => { if (syncTimerRef.current) clearTimeout(syncTimerRef.current); };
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

  async function createRule() {
    if (!newRule.name.trim()) return;
    try {
      if (!projectId) { alert("Please select a project first"); return; }
      const res = await fetch("/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: newRule.name.trim(),
          value: newRule.value.trim(),
          category: newRule.category,
          projectId,
        }),
      });
      if (!res.ok) throw new Error("Failed to create rule");
      await fetchRules();
      setShowNewModal(false);
      setNewRule({ name: "", value: "", category: "Other" });
    } catch (err) {
      console.error("Failed to create rule:", err);
    }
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

  async function bulkImportRules() {
    if (!bulkText.trim()) return;
    try {
      if (!projectId) { alert("Please select a project first"); return; }
      const newRules = bulkText.split("\n").filter((l) => l.trim()).map((line) => {
        const m = line.trim().match(CSS_VAR_RE);
        if (m) {
          const name = normalizeCssVarName(m[1].trim());
          return { name, value: m[2].trim(), category: inferCategory(name), projectId };
        }
        return { name: line.trim(), value: "", category: "Other" as const, projectId };
      });
      for (const rule of newRules) {
        await fetch("/api/rules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(rule),
        });
      }
      await fetchRules();
      setShowBulkImport(false);
      setBulkText("");
    } catch (err) {
      console.error("Failed to bulk import:", err);
    }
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

  function toggleBanner() {
    const next = !bannerCollapsed;
    setBannerCollapsed(next);
    localStorage.setItem("vira-figma-banner-collapsed", next ? "1" : "0");
  }

  function toggleCollapsed(cat: string) {
    const next = !collapsedMap[cat];
    setCollapsedMap((m) => ({ ...m, [cat]: next }));
    localStorage.setItem(`vira-memory-collapsed-${cat}`, next ? "1" : "0");
  }

  function handleSyncFromFigma() {
    setShowImportMenu(false);
    setShowSyncNotice(true);
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => setShowSyncNotice(false), 6000);
  }

  function scrollToBanner() {
    setBannerCollapsed(false);
    localStorage.setItem("vira-figma-banner-collapsed", "0");
    setTimeout(() => bannerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  const filteredRules = rules.filter((rule) => {
    const matchesCat = filterCategory === "All" || rule.category === filterCategory;
    const q = filterText.toLowerCase().trim();
    const matchesText = !q || rule.name.toLowerCase().includes(q) || rule.value.toLowerCase().includes(q);
    return matchesCat && matchesText;
  });

  const isFiltering = filterText.trim() !== "" || filterCategory !== "All";

  const groupedSections = FILTER_CATEGORIES.slice(1).map((cat) => ({
    cat,
    sectionRules: filteredRules.filter((r) => r.category === cat),
  })).filter(({ sectionRules }) => sectionRules.length > 0);

  const lastSynced: string | null = (() => {
    const ts = rules.map((r) => (r.updatedAt ? new Date(r.updatedAt).getTime() : 0)).filter((t) => t > 0);
    return ts.length ? relativeTime(new Date(Math.max(...ts))) : null;
  })();

  const inputStyle = {
    backgroundColor: "var(--ui-bg-1)",
    borderColor: "var(--color-border)",
    color: "var(--ui-text-1)",
    fontFamily: "var(--font-sans)",
  };

  return (
    <div className="p-8">
      {/* Motion card CSS */}
      <style>{`
        .motion-dot {
          transition: left 0ms;
          transform: translateY(-50%);
        }
        .motion-card:hover .motion-dot {
          left: calc(100% - 16px) !important;
          transition: left var(--m-dur, 300ms) var(--m-ease, ease);
        }
      `}</style>

      <div className="max-w-7xl mx-auto space-y-6">

        {/* ── Header ───────────────────────────────────────────────── */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-h1 mb-1" style={{ color: "var(--ui-text-1)" }}>Memory</h1>
            <div className="flex items-center gap-3">
              <p className="text-sm" style={{ color: "var(--ui-text-muted)" }}>
                {rules.length} design {rules.length === 1 ? "token" : "tokens"}
              </p>
              {lastSynced && (
                <p style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "var(--ui-text-muted)" }}>
                  · Last synced {lastSynced}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {selectedRules.size > 0 ? (
              <button
                onClick={deleteSelected}
                className="px-4 py-2 rounded-xl text-sm font-semibold border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
              >
                Delete {selectedRules.size}
              </button>
            ) : rules.length > 0 && (
              <button
                onClick={deleteAll}
                className="px-4 py-2 rounded-xl text-sm font-semibold border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
              >
                Clear all
              </button>
            )}

            {/* Import dropdown */}
            <div className="relative" ref={importMenuRef}>
              <button
                onClick={() => setShowImportMenu(!showImportMenu)}
                className="px-4 py-2 rounded-xl text-sm font-semibold border border-vira-neutral-200 dark:border-white/10 text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors flex items-center gap-1.5"
              >
                Import
                <span className="material-icons text-[14px] leading-none">expand_more</span>
              </button>

              {showImportMenu && (
                <div
                  className="absolute right-0 top-full mt-1.5 w-48 rounded-xl border z-20 overflow-hidden py-1"
                  style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
                >
                  {[
                    ["Sync from Figma", handleSyncFromFigma],
                    ["Bulk import", () => { setShowBulkImport(true); setShowImportMenu(false); }],
                  ].map(([label, action]) => (
                    <button
                      key={label as string}
                      onClick={action as () => void}
                      className="w-full text-left px-4 py-2.5 text-sm font-semibold transition-colors"
                      style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--ui-bg-2)")}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                    >
                      {label as string}
                    </button>
                  ))}
                </div>
              )}

              {showSyncNotice && (
                <div
                  className="absolute right-0 top-full mt-1.5 w-72 rounded-xl border z-20 p-3"
                  style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <p style={{ fontFamily: "var(--font-sans)", fontSize: "13px", color: "var(--ui-text-1)", lineHeight: 1.5 }}>
                      Open the Figma plugin and click Sync — tokens will appear here automatically.
                    </p>
                    <button onClick={() => setShowSyncNotice(false)} style={{ color: "var(--ui-text-muted)", fontSize: "16px", lineHeight: 1, flexShrink: 0 }}>×</button>
                  </div>
                  <p style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "var(--ui-text-muted)" }}>
                    Need an API key?{" "}
                    <Link href="/account" style={{ color: "var(--color-vira-primary-500)", fontWeight: 500 }}>
                      Get one in Account →
                    </Link>
                  </p>
                </div>
              )}
            </div>

            <button
              onClick={() => setShowNewModal(true)}
              className="px-4 py-2 rounded-xl text-sm font-semibold bg-vira-neutral-700 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-vira-neutral-900 dark:hover:bg-white transition-colors"
            >
              + New token
            </button>
          </div>
        </div>

        {/* ── Figma connect banner ──────────────────────────────────── */}
        <div
          ref={bannerRef}
          className="rounded-xl border overflow-hidden"
          style={{ backgroundColor: "var(--ui-bg-2)", borderColor: "var(--color-border)" }}
        >
          {bannerCollapsed ? (
            <div className="flex items-center justify-between px-5" style={{ height: "48px" }}>
              <div className="flex items-center gap-3">
                <span style={{ fontFamily: "var(--font-sans)", fontSize: "11px", fontWeight: 500, color: "var(--ui-text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Figma Plugin
                </span>
                <span style={{ fontFamily: "var(--font-sans)", fontSize: "13px", color: "var(--ui-text-muted)" }}>
                  Sync tokens from Figma →
                </span>
              </div>
              <button onClick={toggleBanner} style={{ color: "var(--ui-text-muted)", padding: "4px" }} aria-label="Expand">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          ) : (
            <div className="flex gap-6 p-5">
              <div className="flex-1 min-w-0 space-y-3">
                <div className="space-y-1">
                  <p style={{ fontFamily: "var(--font-sans)", fontSize: "11px", fontWeight: 500, color: "var(--ui-text-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                    Figma Plugin
                  </p>
                  <p style={{ fontFamily: "var(--font-sans)", fontSize: "15px", fontWeight: 500, color: "var(--ui-text-1)" }}>
                    Sync your design tokens to Memory
                  </p>
                  <p style={{ fontFamily: "var(--font-serif)", fontSize: "13px", color: "var(--ui-text-muted)", lineHeight: 1.6 }}>
                    Install the Vira Figma plugin, add your API key, and sync your variables and styles directly into Memory.
                  </p>
                </div>
                <ol className="space-y-1.5 list-none">
                  {[
                    "Install the plugin from Figma Community",
                    "Go to Account → API Keys and generate a key for this project",
                    "Paste the key into the plugin and click Sync",
                  ].map((step, i) => (
                    <li key={i} className="flex items-start gap-2" style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "var(--ui-text-muted)" }}>
                      <span
                        className="shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-semibold"
                        style={{ backgroundColor: "color-mix(in srgb, var(--color-vira-primary-500) 12%, transparent)", color: "var(--color-vira-primary-500)", marginTop: "1px" }}
                      >
                        {i + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
              <div className="flex flex-col items-end gap-2 shrink-0 w-44">
                <button onClick={toggleBanner} style={{ color: "var(--ui-text-muted)", padding: "2px", alignSelf: "flex-end" }} aria-label="Collapse">
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path d="M3 9l4-4 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <a
                  href={FIGMA_PLUGIN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full text-center px-4 py-2 rounded-lg transition-opacity hover:opacity-90"
                  style={{ backgroundColor: "var(--color-vira-primary-500)", color: "#fff", fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, textDecoration: "none" }}
                >
                  Install plugin →
                </a>
                <Link
                  href="/account"
                  className="w-full text-center px-4 py-2 rounded-lg border transition-colors hover:opacity-90"
                  style={{ backgroundColor: "var(--ui-bg-2)", borderColor: "var(--color-border)", color: "var(--ui-text-1)", fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, textDecoration: "none" }}
                >
                  Get API key →
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* ── Filter bar ───────────────────────────────────────────── */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
          <div className="relative flex-1 max-w-sm">
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter tokens..."
              className="w-full pl-3 pr-8 py-2 rounded-xl border text-sm outline-none transition-colors"
              style={{
                ...inputStyle,
                borderColor: filterText ? "rgba(16,185,129,0.4)" : "var(--color-border)",
              }}
            />
            {filterText && (
              <button
                onClick={() => setFilterText("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-base leading-none hover:opacity-70"
                style={{ color: "var(--ui-text-muted)" }}
              >
                ×
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {FILTER_CATEGORIES.map((cat) => {
              const active = filterCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setFilterCategory(cat)}
                  className="px-3 py-1.5 rounded-lg border transition-colors"
                  style={{
                    fontSize: "12px",
                    fontFamily: "var(--font-sans)",
                    color: active ? "var(--color-vira-primary-500)" : "var(--ui-text-muted)",
                    backgroundColor: active ? "rgba(16,185,129,0.1)" : "var(--ui-bg-2)",
                    borderColor: active ? "rgba(16,185,129,0.3)" : "var(--color-border)",
                  }}
                >
                  {cat}
                </button>
              );
            })}
            {isFiltering && (
              <button
                onClick={() => { setFilterText(""); setFilterCategory("All"); }}
                className="px-2 py-1.5 rounded-lg text-xs hover:opacity-70"
                style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}
              >
                × Clear
              </button>
            )}
          </div>
        </div>

        {/* ── Content ──────────────────────────────────────────────── */}
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
          </div>
        ) : rules.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4">
            <svg width="42" height="42" viewBox="0 0 42 42" fill="none">
              <rect x="1" y="1" width="16" height="16" rx="2" stroke="var(--color-border)" strokeWidth="1.5" />
              <rect x="25" y="1" width="16" height="16" rx="2" stroke="var(--color-border)" strokeWidth="1.5" />
              <rect x="1" y="25" width="16" height="16" rx="2" stroke="var(--color-border)" strokeWidth="1.5" />
              <rect x="25" y="25" width="16" height="16" rx="2" stroke="var(--color-border)" strokeWidth="1.5" />
            </svg>
            <div className="text-center space-y-2">
              <p style={{ fontFamily: "var(--font-sans)", fontSize: "15px", fontWeight: 500, color: "var(--ui-text-1)" }}>
                Memory is empty
              </p>
              <p style={{ fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-muted)", maxWidth: "320px", lineHeight: 1.6 }}>
                Your design tokens will appear here once you sync from Figma or add them manually.
              </p>
            </div>
            <div className="flex items-center gap-4">
              <button
                onClick={scrollToBanner}
                style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, color: "var(--color-vira-primary-500)", background: "none", border: "none", cursor: "pointer", padding: 0 }}
              >
                Sync from Figma →
              </button>
              <span style={{ color: "var(--color-border)" }}>·</span>
              <button
                onClick={() => setShowNewModal(true)}
                style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, color: "var(--color-vira-primary-500)", background: "none", border: "none", cursor: "pointer", padding: 0 }}
              >
                Add a token manually →
              </button>
            </div>
          </div>
        ) : filteredRules.length === 0 ? (
          <div className="py-12 text-center">
            <p style={{ fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-muted)" }}>
              No tokens match this filter.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Summary strip — only when not filtering by a specific category */}
            {filterCategory === "All" && !filterText && (
              <SummaryStrip
                rules={rules}
                activeCategory={filterCategory}
                onSelect={setFilterCategory}
              />
            )}

            {/* Grouped sections (always show grouped; filtering narrows within groups) */}
            {groupedSections.map(({ cat, sectionRules }) => (
              <CategorySection
                key={cat}
                cat={cat}
                sectionRules={sectionRules}
                collapsed={!!collapsedMap[cat]}
                onToggle={() => toggleCollapsed(cat)}
                copiedId={copiedId}
                selectedRules={selectedRules}
                onCopyRule={handleCopyRule}
                onToggleRule={toggleRule}
              />
            ))}
          </div>
        )}
      </div>

      {/* ── New Token Modal ───────────────────────────────────────────── */}
      {showNewModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowNewModal(false)}>
          <div
            className="rounded-2xl max-w-lg w-full p-6 border"
            style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-h2 mb-4" style={{ color: "var(--ui-text-1)" }}>New token</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold mb-1" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}>Name</label>
                <input
                  autoFocus
                  type="text"
                  value={newRule.name}
                  onChange={(e) => setNewRule({ ...newRule, name: e.target.value })}
                  placeholder="e.g. color-primary-500"
                  className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                  style={{ ...inputStyle, fontFamily: "var(--font-mono)" }}
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}>Value</label>
                <input
                  type="text"
                  value={newRule.value}
                  onChange={(e) => setNewRule({ ...newRule, value: e.target.value })}
                  placeholder="e.g. #10b981"
                  className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                  style={{ ...inputStyle, fontFamily: "var(--font-mono)" }}
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1" style={{ color: "var(--ui-text-1)", fontFamily: "var(--font-sans)" }}>Category</label>
                <select
                  value={newRule.category}
                  onChange={(e) => setNewRule({ ...newRule, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
                  style={inputStyle}
                >
                  {FILTER_CATEGORIES.slice(1).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold hover:opacity-70 transition-opacity"
                  style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}
                >
                  Cancel
                </button>
                <button
                  onClick={createRule}
                  disabled={!newRule.name.trim()}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Create token
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Bulk Import Modal ─────────────────────────────────────────── */}
      {showBulkImport && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowBulkImport(false)}>
          <div
            className="rounded-2xl max-w-lg w-full p-6 border"
            style={{ backgroundColor: "var(--ui-bg-1)", borderColor: "var(--color-border)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-h2 mb-1" style={{ color: "var(--ui-text-1)" }}>Bulk import</h2>
            <p className="text-sm mb-4" style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}>
              Paste CSS custom properties — one per line. Categories are inferred from token names.
            </p>
            <div className="space-y-4">
              <textarea
                autoFocus
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border text-sm outline-none resize-none"
                style={{ ...inputStyle, fontFamily: "var(--font-mono)" }}
                rows={10}
                placeholder="--color-primary: #10b981;&#10;--spacing-4: 16px;&#10;--radius-md: 12px;"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkImport(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold hover:opacity-70 transition-opacity"
                  style={{ color: "var(--ui-text-muted)", fontFamily: "var(--font-sans)" }}
                >
                  Cancel
                </button>
                <button
                  onClick={bulkImportRules}
                  disabled={!bulkText.trim()}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Import tokens
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
