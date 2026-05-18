"use client";

import { useState, useEffect } from "react";
import { Icon } from "@/components/Icon";

interface CompRule {
  _id: string;
  name: string;
  description?: string;
  type: CompRuleType;
  checkMethod: string;
  severity: "error" | "warning";
  active: boolean;
  parameters?: {
    threshold?: number;
    element?: string;
    condition?: string;
    minimumClearSpace?: string;
    permittedPairings?: string[][];
    dominanceLimit?: number;
  };
}

type CompRuleType = "hierarchy" | "spacing" | "density" | "element_usage" | "typography_pairing";

const TYPE_LABELS: Record<CompRuleType, string> = {
  hierarchy: "Hierarchy",
  spacing: "Spacing",
  density: "Density",
  element_usage: "Element usage",
  typography_pairing: "Typography pairing",
};

const TYPE_COLORS: Record<CompRuleType, { bg: string; text: string }> = {
  hierarchy:          { bg: "color-mix(in srgb, #3b82f6 15%, transparent)", text: "#3b82f6" },
  spacing:            { bg: "color-mix(in srgb, #10b981 15%, transparent)", text: "#10b981" },
  density:            { bg: "color-mix(in srgb, #f97316 15%, transparent)", text: "#f97316" },
  element_usage:      { bg: "color-mix(in srgb, #8b5cf6 15%, transparent)", text: "#8b5cf6" },
  typography_pairing: { bg: "color-mix(in srgb, #0d9488 15%, transparent)", text: "#0d9488" },
};

const DEFAULT_CHECK_METHODS: Record<CompRuleType, string> = {
  hierarchy:          "relative_size_ratio",
  spacing:            "proximity_analysis",
  density:            "negative_space_ratio",
  element_usage:      "saturation_analysis",
  typography_pairing: "font_family_detection",
};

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

// ── Rule Modal ────────────────────────────────────────────────────────────────

function RuleModal({
  projectId,
  editRule,
  onClose,
  onSaved,
}: {
  projectId: string;
  editRule: CompRule | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEditing = !!editRule;

  const [name, setName] = useState(editRule?.name ?? "");
  const [description, setDescription] = useState(editRule?.description ?? "");
  const [type, setType] = useState<CompRuleType>(editRule?.type ?? "hierarchy");
  const [severity, setSeverity] = useState<"error" | "warning">(editRule?.severity ?? "warning");
  const [checkMethod, setCheckMethod] = useState(editRule?.checkMethod ?? DEFAULT_CHECK_METHODS["hierarchy"]);
  const [threshold, setThreshold] = useState(editRule?.parameters?.threshold?.toString() ?? "");
  const [element, setElement] = useState(editRule?.parameters?.element ?? "");
  const [condition, setCondition] = useState(editRule?.parameters?.condition ?? "");
  const [minimumClearSpace, setMinimumClearSpace] = useState(editRule?.parameters?.minimumClearSpace ?? "");
  const [dominanceLimit, setDominanceLimit] = useState(editRule?.parameters?.dominanceLimit?.toString() ?? "");
  const [permittedPairings, setPermittedPairings] = useState<string[][]>(
    editRule?.parameters?.permittedPairings ?? [["", ""]]
  );
  const [nameError, setNameError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function handleTypeChange(t: CompRuleType) {
    setType(t);
    if (!isEditing) setCheckMethod(DEFAULT_CHECK_METHODS[t]);
  }

  const showThreshold = type !== "typography_pairing";
  const showElement = type === "spacing" || type === "element_usage";
  const showCondition = type === "element_usage";
  const showMinClearSpace = type === "spacing";
  const showDominance = type === "element_usage" || type === "density";
  const showPairings = type === "typography_pairing";

  function addPairingRow() {
    setPermittedPairings((p) => [...p, ["", ""]]);
  }

  function removePairingRow(i: number) {
    setPermittedPairings((p) => p.filter((_, idx) => idx !== i));
  }

  function updatePairingCell(row: number, col: number, val: string) {
    setPermittedPairings((p) => p.map((r, ri) => ri === row ? r.map((c, ci) => ci === col ? val : c) : r));
  }

  async function handleSubmit() {
    setNameError("");
    if (!name.trim()) { setNameError("Rule name is required"); return; }
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        name: name.trim(),
        description: description.trim(),
        type,
        severity,
        checkMethod: checkMethod.trim(),
        parameters: {
          ...(showThreshold && threshold ? { threshold: Number(threshold) } : {}),
          ...(showElement && element ? { element: element.trim() } : {}),
          ...(showCondition && condition ? { condition: condition.trim() } : {}),
          ...(showMinClearSpace && minimumClearSpace ? { minimumClearSpace: minimumClearSpace.trim() } : {}),
          ...(showDominance && dominanceLimit ? { dominanceLimit: Number(dominanceLimit) } : {}),
          ...(showPairings ? { permittedPairings: permittedPairings.filter((r) => r[0] || r[1]) } : {}),
        },
      };
      if (!isEditing) body.projectId = projectId;

      const url = isEditing ? `/api/composition-rules/${editRule!._id}` : "/api/composition-rules";
      const method = isEditing ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Failed to save rule");
      onSaved();
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px", zIndex: 50 }}
      onClick={onClose}
    >
      <div
        style={{ background: "var(--ui-fill-1)", borderRadius: "20px", border: "1px solid var(--ui-border)", padding: "24px", width: "520px", maxWidth: "100%", maxHeight: "85vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: "20px" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "20px", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>
            {isEditing ? "Edit composition rule" : "New composition rule"}
          </h2>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "18px", color: "var(--ui-text-2)", lineHeight: 1, padding: "2px" }}>×</button>
        </div>

        {/* Type selector */}
        <div>
          <span style={fieldLabel}>Type</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {(Object.keys(TYPE_LABELS) as CompRuleType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleTypeChange(t)}
                style={{
                  padding: "6px 12px",
                  borderRadius: "40px",
                  border: "0.8px solid var(--ui-border)",
                  background: type === t ? "var(--ui-text-1)" : "var(--ui-fill-3)",
                  color: type === t ? "var(--ui-fill-1)" : "var(--ui-text-2)",
                  fontFamily: "var(--font-sans)",
                  fontSize: "13px",
                  cursor: "pointer",
                }}
              >
                {TYPE_LABELS[t]}
              </button>
            ))}
          </div>
        </div>

        {/* Name */}
        <div>
          <label style={fieldLabel}>Rule name</label>
          <input
            autoFocus
            type="text"
            value={name}
            onChange={(e) => { setName(e.target.value); setNameError(""); }}
            placeholder="e.g. Hero headline dominance"
            style={inputBase}
          />
          {nameError && <p style={{ fontFamily: "var(--font-sans)", fontSize: "12px", color: "#dc2626", margin: "4px 0 0 0" }}>{nameError}</p>}
        </div>

        {/* Description */}
        <div>
          <label style={fieldLabel}>Description <span style={{ fontWeight: 400, color: "var(--ui-text-2)" }}>(optional)</span></label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="What this rule checks for…"
            style={{ ...inputBase, resize: "vertical" }}
          />
        </div>

        {/* Severity */}
        <div>
          <span style={fieldLabel}>Severity</span>
          <div style={{ display: "flex", gap: "8px" }}>
            {(["error", "warning"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSeverity(s)}
                style={{
                  padding: "6px 16px",
                  borderRadius: "40px",
                  border: "0.8px solid var(--ui-border)",
                  background: severity === s ? (s === "error" ? "#dc2626" : "#d97706") : "var(--ui-fill-3)",
                  color: severity === s ? "#fff" : "var(--ui-text-2)",
                  fontFamily: "var(--font-sans)",
                  fontSize: "13px",
                  cursor: "pointer",
                  textTransform: "capitalize",
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Check method */}
        <div>
          <label style={fieldLabel}>Check method</label>
          <input
            type="text"
            value={checkMethod}
            onChange={(e) => setCheckMethod(e.target.value)}
            placeholder="e.g. relative_size_ratio"
            style={inputBase}
          />
        </div>

        {/* Conditional parameter fields */}
        {showThreshold && (
          <div>
            <label style={fieldLabel}>Threshold <span style={{ fontWeight: 400, color: "var(--ui-text-2)" }}>(0–1)</span></label>
            <input
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              placeholder="e.g. 0.6"
              style={inputBase}
            />
          </div>
        )}

        {showElement && (
          <div>
            <label style={fieldLabel}>Target element</label>
            <input
              type="text"
              value={element}
              onChange={(e) => setElement(e.target.value)}
              placeholder="e.g. logo, headline, CTA"
              style={inputBase}
            />
          </div>
        )}

        {showCondition && (
          <div>
            <label style={fieldLabel}>Condition</label>
            <input
              type="text"
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
              placeholder="e.g. must appear in top-left quadrant"
              style={inputBase}
            />
          </div>
        )}

        {showMinClearSpace && (
          <div>
            <label style={fieldLabel}>Minimum clear space</label>
            <input
              type="text"
              value={minimumClearSpace}
              onChange={(e) => setMinimumClearSpace(e.target.value)}
              placeholder="e.g. 8px or 2x"
              style={inputBase}
            />
          </div>
        )}

        {showDominance && (
          <div>
            <label style={fieldLabel}>Dominance limit <span style={{ fontWeight: 400, color: "var(--ui-text-2)" }}>(0–1)</span></label>
            <input
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={dominanceLimit}
              onChange={(e) => setDominanceLimit(e.target.value)}
              placeholder="e.g. 0.4"
              style={inputBase}
            />
          </div>
        )}

        {showPairings && (
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
              <span style={fieldLabel}>Permitted pairings</span>
              <button
                type="button"
                onClick={addPairingRow}
                style={{ fontFamily: "var(--font-sans)", fontSize: "13px", color: "var(--color-vira-primary-500)", background: "none", border: "none", cursor: "pointer", padding: 0 }}
              >
                + Add pair
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {permittedPairings.map((pair, i) => (
                <div key={i} style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    type="text"
                    value={pair[0]}
                    onChange={(e) => updatePairingCell(i, 0, e.target.value)}
                    placeholder="Font A"
                    style={{ ...inputBase, flex: 1 }}
                  />
                  <span style={{ color: "var(--ui-text-2)", flexShrink: 0, fontFamily: "var(--font-sans)", fontSize: "14px" }}>+</span>
                  <input
                    type="text"
                    value={pair[1]}
                    onChange={(e) => updatePairingCell(i, 1, e.target.value)}
                    placeholder="Font B"
                    style={{ ...inputBase, flex: 1 }}
                  />
                  {permittedPairings.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePairingRow(i)}
                      style={{ background: "none", border: "none", cursor: "pointer", color: "var(--ui-text-2)", flexShrink: 0, padding: "4px", lineHeight: 1, fontSize: "16px" }}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "4px" }}>
          <button
            type="button"
            onClick={onClose}
            style={{ fontFamily: "var(--font-sans)", fontSize: "14px", color: "var(--ui-text-2)", background: "none", border: "none", cursor: "pointer", padding: "10px 16px" }}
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
            {isEditing ? "Save changes" : "Create rule"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Delete Confirm ────────────────────────────────────────────────────────────

function DeleteConfirm({
  rule,
  onCancel,
  onConfirm,
}: {
  rule: CompRule;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px", zIndex: 50 }}
      onClick={onCancel}
    >
      <div
        style={{ background: "var(--ui-fill-1)", borderRadius: "20px", border: "1px solid var(--ui-border)", padding: "24px", width: "400px", maxWidth: "100%", display: "flex", flexDirection: "column", gap: "16px" }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "18px", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>
          Delete rule?
        </h2>
        <p style={{ fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-2)", margin: 0, lineHeight: 1.6 }}>
          "{rule.name}" will be permanently deleted and removed from audits.
        </p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
          <button
            type="button"
            onClick={onCancel}
            style={{ fontFamily: "var(--font-sans)", fontSize: "14px", color: "var(--ui-text-2)", background: "none", border: "0.8px solid var(--ui-border)", borderRadius: "40px", cursor: "pointer", padding: "10px 20px" }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, color: "#fff", background: "#dc2626", border: "none", borderRadius: "40px", cursor: "pointer", padding: "10px 24px" }}
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Rule Card ─────────────────────────────────────────────────────────────────

function CompRuleCard({
  rule,
  onEdit,
  onDelete,
  onToggleActive,
}: {
  rule: CompRule;
  onEdit: () => void;
  onDelete: () => void;
  onToggleActive: (active: boolean) => void;
}) {
  const colors = TYPE_COLORS[rule.type];

  return (
    <div
      className="group"
      style={{
        position: "relative",
        borderRadius: "12px",
        border: "0.8px solid var(--ui-border)",
        background: "var(--ui-fill-2)",
        padding: "16px",
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        opacity: rule.active ? 1 : 0.55,
      }}
    >
      {/* Header row */}
      <div style={{ display: "flex", alignItems: "flex-start", gap: "8px" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "8px" }}>
            {/* Type badge */}
            <span style={{
              fontFamily: "var(--font-sans)",
              fontSize: "11px",
              fontWeight: 500,
              padding: "2px 8px",
              borderRadius: "40px",
              background: colors.bg,
              color: colors.text,
              border: `0.8px solid ${colors.text}40`,
            }}>
              {TYPE_LABELS[rule.type]}
            </span>
            {/* Severity badge */}
            <span style={{
              fontFamily: "var(--font-sans)",
              fontSize: "11px",
              padding: "2px 8px",
              borderRadius: "40px",
              background: rule.severity === "error"
                ? "color-mix(in srgb, #dc2626 12%, transparent)"
                : "color-mix(in srgb, #d97706 12%, transparent)",
              color: rule.severity === "error" ? "#dc2626" : "#d97706",
              border: `0.8px solid ${rule.severity === "error" ? "#dc262640" : "#d9770640"}`,
              textTransform: "capitalize",
            }}>
              {rule.severity}
            </span>
          </div>
          <p style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, color: "var(--ui-text-1)", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {rule.name}
          </p>
          {rule.description && (
            <p style={{ fontFamily: "var(--font-serif)", fontSize: "13px", color: "var(--ui-text-2)", margin: "4px 0 0 0", lineHeight: 1.5, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
              {rule.description}
            </p>
          )}
        </div>

        {/* Active toggle */}
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onToggleActive(!rule.active); }}
          title={rule.active ? "Disable rule" : "Enable rule"}
          style={{
            width: "36px",
            height: "20px",
            borderRadius: "10px",
            border: "none",
            cursor: "pointer",
            background: rule.active ? "var(--color-vira-primary-500)" : "var(--ui-fill-3)",
            position: "relative",
            flexShrink: 0,
            transition: "background 150ms ease",
          }}
        >
          <span style={{
            position: "absolute",
            top: "2px",
            left: rule.active ? "18px" : "2px",
            width: "16px",
            height: "16px",
            borderRadius: "50%",
            background: "#fff",
            transition: "left 150ms ease",
            boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
          }} />
        </button>
      </div>

      {/* Check method */}
      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
        <Icon name="code" size={12} />
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--ui-text-2)" }}>
          {rule.checkMethod}
        </span>
      </div>

      {/* Hover actions */}
      <div
        className="opacity-0 group-hover:opacity-100 transition-opacity"
        style={{ position: "absolute", bottom: "12px", right: "12px", display: "flex", gap: "4px" }}
      >
        <button
          onClick={(e) => { e.stopPropagation(); onEdit(); }}
          title="Edit rule"
          style={{ background: "var(--ui-fill-1)", border: "0.8px solid var(--ui-border)", borderRadius: "6px", padding: "4px 6px", color: "var(--ui-text-2)", cursor: "pointer", display: "flex", alignItems: "center" }}
        >
          <Icon name="edit" size={12} />
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); onDelete(); }}
          title="Delete rule"
          style={{ background: "var(--ui-fill-1)", border: "0.8px solid var(--ui-border)", borderRadius: "6px", padding: "4px 6px", color: "#dc2626", cursor: "pointer", display: "flex", alignItems: "center" }}
        >
          <Icon name="delete" size={12} />
        </button>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function CompositionTab({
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
  const [rules, setRules] = useState<CompRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalRule, setModalRule] = useState<CompRule | null | "new">(null);
  const [deleteTarget, setDeleteTarget] = useState<CompRule | null>(null);

  useEffect(() => {
    if (projectId) fetchRules();
  }, [projectId]);

  useEffect(() => {
    if (addTriggered) {
      setModalRule("new");
      onAddHandled();
    }
  }, [addTriggered]);

  async function fetchRules() {
    setLoading(true);
    try {
      const res = await fetch(`/api/composition-rules?projectId=${projectId}`, { credentials: "include" });
      const data = await res.json();
      setRules(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to fetch composition rules:", err);
    } finally {
      setLoading(false);
    }
  }

  async function handleToggleActive(rule: CompRule, active: boolean) {
    try {
      await fetch(`/api/composition-rules/${rule._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ active }),
      });
      setRules((prev) => prev.map((r) => r._id === rule._id ? { ...r, active } : r));
    } catch (err) {
      console.error("Failed to toggle rule:", err);
    }
  }

  async function handleDelete(rule: CompRule) {
    try {
      await fetch(`/api/composition-rules/${rule._id}`, { method: "DELETE", credentials: "include" });
      setRules((prev) => prev.filter((r) => r._id !== rule._id));
      showToast("Composition rule deleted");
    } catch (err) {
      console.error("Failed to delete rule:", err);
    } finally {
      setDeleteTarget(null);
    }
  }

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "64px 24px" }}>
        <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "24px" }}>
      {rules.length === 0 ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "80px 24px", gap: "16px" }}>
          <svg width="42" height="42" viewBox="0 0 42 42" fill="none">
            <rect x="1" y="7" width="40" height="28" rx="4" stroke="var(--ui-border)" strokeWidth="1.5" />
            <path d="M14 19h14M14 23h10" stroke="var(--ui-border)" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <div style={{ textAlign: "center" }}>
            <p style={{ fontFamily: "var(--font-sans)", fontSize: "15px", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 8px 0" }}>
              No composition rules yet
            </p>
            <p style={{ fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-2)", maxWidth: "320px", lineHeight: 1.6, margin: 0 }}>
              Composition rules define layout and structural patterns Vira checks when auditing assets.
            </p>
          </div>
          <button
            onClick={() => setModalRule("new")}
            style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, color: "var(--color-vira-primary-500)", background: "none", border: "none", cursor: "pointer", padding: 0 }}
          >
            Add a composition rule →
          </button>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "12px" }}>
          {rules.map((rule) => (
            <CompRuleCard
              key={rule._id}
              rule={rule}
              onEdit={() => setModalRule(rule)}
              onDelete={() => setDeleteTarget(rule)}
              onToggleActive={(active) => handleToggleActive(rule, active)}
            />
          ))}
        </div>
      )}

      {modalRule !== null && (
        <RuleModal
          projectId={projectId}
          editRule={modalRule === "new" ? null : modalRule}
          onClose={() => setModalRule(null)}
          onSaved={() => { fetchRules(); showToast("Composition rule saved"); }}
        />
      )}

      {deleteTarget && (
        <DeleteConfirm
          rule={deleteTarget}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => handleDelete(deleteTarget)}
        />
      )}
    </div>
  );
}
