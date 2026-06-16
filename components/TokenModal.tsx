"use client";

import { useState } from "react";
import { Button, IconButton, MenuPopover } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { CATEGORY_ICONS } from "@/constants/categoryIcons";
import { ImportModalShell } from "@/components/ImportModalShell";

// ── Local types (Option A: mirror page.tsx to avoid a circular import) ──────────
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

// ── Shared pure helpers (duplicated from page.tsx; see Option A note) ───────────
function isHex(v: string) { return /^#[0-9A-Fa-f]{6,8}$/.test(v); }
function getProp(r: Rule, key: string): string {
  return r.properties?.find((p) => p.key === key)?.value ?? "";
}
function parseValueUnit(v: string): { num: string; unit: string } {
  const m = v.match(/^(-?[\d.]+)(px|rem|pt|%|em|ms|s)?$/);
  if (m) return { num: m[1], unit: m[2] ?? "" };
  return { num: v, unit: "" };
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

// ── Mode Row (Colors multi-mode editing) ──────────────────────────────────────

function ModeRow({
  mode, isPrimary, canDelete, isLast, onSetPrimary, onUpdateValue, onDelete,
}: {
  mode: { key: string; value: string };
  isPrimary: boolean;
  canDelete: boolean;
  isLast: boolean;
  onSetPrimary: () => void;
  onUpdateValue: (v: string) => void;
  onDelete: () => void;
}) {
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: "var(--0-75)",
      padding: "var(--0-5) 0",
      borderBottom: isLast ? "none" : "0.8px solid var(--ui-border)",
    }}>
      {/* Primary indicator */}
      <button
        type="button"
        onClick={onSetPrimary}
        disabled={isPrimary}
        title={isPrimary ? "Primary mode" : "Set as primary"}
        style={{
          width: 16, height: 16, borderRadius: "50%", padding: 0, flexShrink: 0,
          background: isPrimary ? "var(--primary-500)" : "transparent",
          border: isPrimary ? "none" : "1px solid var(--ui-border)",
          cursor: isPrimary ? "default" : "pointer",
        }}
      />
      {/* Mode key (read-only kebab) */}
      <span style={{
        fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)",
        minWidth: 56, flexShrink: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
      }}>{mode.key}</span>
      {/* Value input */}
      <input
        type="text"
        value={mode.value}
        onChange={(e) => onUpdateValue(e.target.value)}
        placeholder="#000000"
        style={{
          flex: 1, minWidth: 0, border: "0.8px solid var(--ui-border)", borderRadius: "8px",
          padding: "8px 12px", fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-secondary)",
          background: "var(--ui-fill-1)", color: "var(--ui-text-1)", outline: "none", boxSizing: "border-box",
        }}
      />
      {/* Live swatch */}
      <div style={{
        width: 16, height: 16, flexShrink: 0,
        background: isHex(mode.value) ? mode.value : "var(--ui-fill-3)",
        border: "0.8px solid var(--ui-border)", borderRadius: "var(--radius-xs)",
      }} />
      {/* Delete (fixed-width slot keeps rows aligned when hidden on last row) */}
      <div style={{ width: 28, flexShrink: 0, display: "flex", justifyContent: "center" }}>
        {canDelete && (
          <IconButton icon="remove" size="sm" onClick={onDelete} title={`Delete ${mode.key} mode`} />
        )}
      </div>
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

interface TokenModalProps {
  projectId: string;
  onClose: () => void;
  onCreated: () => void;
  editRule?: Rule;
}

export default function TokenModal({
  projectId,
  onClose,
  onCreated,
  editRule,
}: TokenModalProps) {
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

  // Colors — per-mode list; modes[0] is primary (implicit by position)
  const [modes, setModes] = useState<{ key: string; value: string }[]>(() => {
    if (!editRule || editRule.category !== "Colors") return [{ key: "default", value: "" }];
    const fromProps = (editRule.properties ?? []).filter((p) => isHex(p.value));
    if (fromProps.length > 0) return fromProps.map((p) => ({ key: p.key, value: p.value }));
    return [{ key: "default", value: editRule.value }]; // single-mode synthesis
  });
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

  const setPrimary = (i: number) => {
    if (i === 0) return;
    setModes((prev) => { const next = [...prev]; const [m] = next.splice(i, 1); next.unshift(m); return next; });
  };
  const updateModeValue = (i: number, value: string) =>
    setModes((prev) => prev.map((m, idx) => (idx === i ? { ...m, value } : m)));
  const removeMode = (i: number) =>
    setModes((prev) => (prev.length === 1 ? prev : prev.filter((_, idx) => idx !== i)));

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
        // isHex requires a leading # and 6/8 hex digits, so this catches empty + invalid in one pass
        const invalid = modes.findIndex((m) => !isHex(m.value.trim()));
        if (invalid >= 0) {
          setColorError(`Enter a valid hex colour in the '${modes[invalid].key}' row (e.g. #443460)`);
          return;
        }
        payload = {
          name: name.trim(),
          value: modes[0].value.trim(),                                          // primary mirror
          category: "Colors",
          properties: modes.map((m) => ({ key: m.key, value: m.value.trim() })), // always included
          projectId,
        };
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
        {isEditing ? (
          <div style={{
            display: "inline-flex", alignSelf: "flex-start", alignItems: "center", gap: "var(--0-25)",
            padding: "var(--0-25) var(--0-5)", background: "var(--ui-fill-2)", borderRadius: "var(--radius-pill)",
          }}>
            <Icon name={CATEGORY_ICONS[category]} size={14} />
            <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-1)" }}>{category}</span>
          </div>
        ) : (
          <MenuPopover
            align="left"
            minWidth={200}
            trigger={({ open, toggle }) => (
              <button
                type="button" onClick={toggle} aria-haspopup="menu" aria-expanded={open}
                style={{
                  display: "inline-flex", alignSelf: "flex-start", alignItems: "center", gap: "var(--0-5)",
                  padding: "8px 12px", border: "0.8px solid var(--ui-border)", borderRadius: "8px",
                  background: "var(--ui-fill-1)", color: "var(--ui-text-1)",
                  fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", cursor: "pointer",
                }}
              >
                <Icon name={CATEGORY_ICONS[category]} size={14} />
                <span>{category}</span>
                <Icon name={open ? "expand_less" : "expand_more"} size={14} style={{ color: "var(--ui-text-2)" }} />
              </button>
            )}
          >
            {({ close }) => (
              <>
                {MODAL_CATEGORIES.map((cat) => (
                  <button
                    key={cat} type="button"
                    onClick={() => { setCategory(cat); close(); }}
                    style={{
                      display: "flex", alignItems: "center", gap: "var(--0-5)", width: "100%",
                      padding: "var(--0-5) var(--0-75)", border: "none", borderRadius: "6px",
                      background: cat === category ? "var(--ui-fill-3)" : "transparent",
                      color: "var(--ui-text-1)", fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)",
                      cursor: "pointer", textAlign: "left",
                    }}
                  >
                    <Icon name={CATEGORY_ICONS[cat]} size={14} />
                    <span>{cat}</span>
                  </button>
                ))}
              </>
            )}
          </MenuPopover>
        )}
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
            <div style={{ display: "flex", flexDirection: "column" }}>
              {modes.map((mode, i) => (
                <ModeRow
                  key={`${mode.key}-${i}`}
                  mode={mode}
                  isPrimary={i === 0}
                  canDelete={modes.length > 1}
                  isLast={i === modes.length - 1}
                  onSetPrimary={() => setPrimary(i)}
                  onUpdateValue={(v) => { updateModeValue(i, v); setColorError(""); }}
                  onDelete={() => removeMode(i)}
                />
              ))}
            </div>
            {colorError && (
              <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--color-destructive)", margin: "8px 0 0 0" }}>{colorError}</p>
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
