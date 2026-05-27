"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Button, Chip, IconButton } from "@/components/ui";
import { Icon } from "@/components/Icon";

interface Dimension {
  axis: string;
  leftPole: string;
  rightPole: string;
  brandPosition: number;
  tolerance: number;
}

interface ChannelTone {
  channel: string;
  permittedTone: string[];
  prohibitedTone: string[];
}

interface BrandProfile {
  _id: string;
  projectId: string;
  dimensions: Dimension[];
  visualLanguage: {
    descriptors: string[];
    antiDescriptors: string[];
  };
  channelTones: ChannelTone[];
}

// ── Font types ────────────────────────────────────────────────────────────────

interface FontAssetRecord {
  _id: string;
  family: string;
  weight: number;
  style: "normal" | "italic";
  format: "woff2" | "woff";
  blobUrl: string;
  fileName: string;
}

interface PendingFont {
  id: string;
  file: File;
  family: string;
  weight: number;
  style: "normal" | "italic";
  format: "woff2" | "woff";
  uploading: boolean;
  error?: string;
}

// ── Brand Standards types ──────────────────────────────────────────────────────

const TOLERANCE_CATEGORIES = ["Colors", "Typography", "Size", "Spacing", "Radius", "Motion", "Other"] as const;
type ToleranceCategory = typeof TOLERANCE_CATEGORIES[number];

const DEFAULT_TOLERANCES: Record<ToleranceCategory, number> = {
  Colors: 0, Typography: 0, Size: 5, Spacing: 10, Radius: 10, Motion: 20, Other: 0,
};

function getStandardsChip(val: number): { label: string; color: string; bg: string; border: string } {
  if (val <= 20) return { label: "Strict",   color: "var(--ui-text-2)",          bg: "var(--ui-fill-3)",                  border: "1px solid var(--ui-border)" };
  if (val <= 60) return { label: "Flexible", color: "var(--confidence-medium)",   bg: "var(--confidence-medium-subtle)",   border: "1px solid var(--confidence-medium)" };
  return           { label: "Open",     color: "var(--primary-500)",          bg: "var(--confidence-high-subtle)",     border: "1px solid color-mix(in srgb, var(--primary-500) 40%, transparent)" };
}

interface BrandContextRecord {
  _id: string;
  name: string;
  description?: string;
  startDate: string;
  endDate: string;
  active: boolean;
  tolerances: Partial<Record<ToleranceCategory, number | null>>;
}

// ─────────────────────────────────────────────────────────────────────────────

const inputBase: React.CSSProperties = {
  width: "100%",
  border: "1px solid var(--ui-border)",
  borderRadius: "8px",
  padding: "10px 14px",
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-secondary)",
  background: "var(--ui-fill-1)",
  color: "var(--ui-text-1)",
  outline: "none",
  boxSizing: "border-box",
};

// ── Tag Input ─────────────────────────────────────────────────────────────────

function TagInput({
  tags,
  onChange,
  placeholder,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
}) {
  const [value, setValue] = useState("");

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if ((e.key === "Enter" || e.key === ",") && value.trim()) {
      e.preventDefault();
      const tag = value.trim().replace(/,$/, "");
      if (tag && !tags.includes(tag)) {
        onChange([...tags, tag]);
      }
      setValue("");
    } else if (e.key === "Backspace" && !value && tags.length > 0) {
      onChange(tags.slice(0, -1));
    }
  }

  function removeTag(i: number) {
    onChange(tags.filter((_, idx) => idx !== i));
  }

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "6px",
        padding: "8px 10px",
        border: "1px solid var(--ui-border)",
        borderRadius: "8px",
        background: "var(--ui-fill-1)",
        cursor: "text",
        minHeight: "44px",
        alignItems: "center",
      }}
      onClick={(e) => (e.currentTarget.querySelector("input") as HTMLInputElement | null)?.focus()}
    >
      {tags.map((tag, i) => (
        <span
          key={i}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "4px",
            background: "var(--ui-fill-3)",
            border: "1px solid var(--ui-border)",
            borderRadius: "40px",
            padding: "2px 8px 2px 10px",
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-secondary)",
            color: "var(--ui-text-1)",
          }}
        >
          {tag}
          <button
            type="button"
            onClick={() => removeTag(i)}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--ui-text-2)", padding: 0, lineHeight: "var(--line-height-tight)", fontSize: "var(--text-secondary)", display: "flex", alignItems: "center" }}
          >
            ×
          </button>
        </span>
      ))}
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={tags.length === 0 ? placeholder : ""}
        style={{
          border: "none",
          outline: "none",
          background: "transparent",
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-secondary)",
          color: "var(--ui-text-1)",
          flex: 1,
          minWidth: "120px",
          padding: "2px 4px",
        }}
      />
    </div>
  );
}

// ── Dimension Slider ──────────────────────────────────────────────────────────

function toSentenceCase(s: string) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

const POLE_INPUT_BASE: React.CSSProperties = {
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-body)",
  fontWeight: 500,
  color: "var(--ui-text-1)",
  background: "transparent",
  border: "none",
  borderBottom: "1px solid transparent",
  outline: "none",
  padding: "2px 0",
  minWidth: 0,
  flex: 1,
  transition: "border-color 0.15s",
  textAlign: "center",
};

function DimensionSlider({
  dim,
  onChange,
  projectId,
}: {
  dim: Dimension;
  onChange: (d: Dimension) => void;
  projectId: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [suggestingAxis, setSuggestingAxis] = useState(false);
  const THUMB = 38;

  const pos = Math.max(0, Math.min(1, dim.brandPosition));
  const tol = Math.max(0, Math.min(0.5, dim.tolerance));
  const bandLeft = Math.max(0, pos - tol) * 100;
  const bandWidth = Math.min(100, (pos + tol) * 100) - bandLeft;

  function handleTrackClick(e: React.MouseEvent<HTMLDivElement>) {
    if (!trackRef.current) return;
    const rect = trackRef.current.getBoundingClientRect();
    const newPos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onChange({ ...dim, brandPosition: Math.round(newPos * 100) / 100 });
  }

  async function suggestAxis() {
    setSuggestingAxis(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/suggest-axis`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ dim }),
      });
      if (res.ok) {
        const data = await res.json();
        onChange({
          ...dim,
          leftPole: data.leftPole ?? dim.leftPole,
          rightPole: data.rightPole ?? dim.rightPole,
        });
      }
    } catch {} finally {
      setSuggestingAxis(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--0-75)", width: "100%" }}>
      {/* Row 1: [left pole input] [suggest button] [right pole input] */}
      <div style={{ display: "flex", alignItems: "center", gap: "var(--0-5)", width: "100%" }}>
        <input
          type="text"
          value={dim.leftPole}
          onChange={(e) => onChange({ ...dim, leftPole: e.target.value })}
          style={POLE_INPUT_BASE}
          onFocus={(e) => { e.currentTarget.style.borderBottomColor = "var(--ui-border)"; }}
          onBlur={(e) => {
            e.currentTarget.style.borderBottomColor = "transparent";
            const normalised = toSentenceCase(e.currentTarget.value.trim());
            if (normalised !== dim.leftPole) onChange({ ...dim, leftPole: normalised });
          }}
        />
        <button
          type="button"
          onClick={suggestAxis}
          disabled={suggestingAxis}
          title="Suggest axis labels"
          style={{
            background: "none",
            border: "none",
            cursor: suggestingAxis ? "default" : "pointer",
            color: "var(--primary-500)",
            padding: "var(--0-25)",
            display: "flex",
            alignItems: "center",
            flexShrink: 0,
            opacity: suggestingAxis ? 0.4 : 1,
          }}
        >
          <span
            className={`material-symbols-rounded${suggestingAxis ? " animate-spin" : ""}`}
            style={{ fontSize: 16 }}
          >
            {suggestingAxis ? "refresh" : "auto_awesome"}
          </span>
        </button>
        <input
          type="text"
          value={dim.rightPole}
          onChange={(e) => onChange({ ...dim, rightPole: e.target.value })}
          style={POLE_INPUT_BASE}
          onFocus={(e) => { e.currentTarget.style.borderBottomColor = "var(--ui-border)"; }}
          onBlur={(e) => {
            e.currentTarget.style.borderBottomColor = "transparent";
            const normalised = toSentenceCase(e.currentTarget.value.trim());
            if (normalised !== dim.rightPole) onChange({ ...dim, rightPole: normalised });
          }}
        />
      </div>

      {/* Row 2: main slider + Row 3: tolerance — full width */}
      <div style={{ width: "100%" }}>
        {/* Main slider wrapper */}
        <div style={{ position: "relative", height: `${THUMB}px`, display: "flex", alignItems: "center" }}>
          {/* Background track */}
          <div
            ref={trackRef}
            onClick={handleTrackClick}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              height: "6px",
              borderRadius: "3px",
              background: "var(--ui-fill-3)",
              cursor: "pointer",
            }}
          />
          {/* Tolerance band */}
          <div style={{
            position: "absolute",
            left: `${bandLeft}%`,
            width: `${bandWidth}%`,
            height: "6px",
            borderRadius: "3px",
            background: "color-mix(in srgb, var(--primary-500) 25%, transparent)",
            border: "1px solid color-mix(in srgb, var(--primary-500) 40%, transparent)",
            pointerEvents: "none",
          }} />
          {/* Native range input — handles drag */}
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(pos * 100)}
            onChange={(e) => onChange({ ...dim, brandPosition: Number(e.target.value) / 100 })}
            className="dim-slider"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              width: "100%",
              appearance: "none",
              WebkitAppearance: "none",
              background: "transparent",
              cursor: "pointer",
              margin: 0,
              padding: 0,
              height: `${THUMB}px`,
              zIndex: 1,
            }}
          />
          {/* Visual thumb + % label — native thumb is transparent, this div is the visual */}
          <div
            style={{
              position: "absolute",
              left: `calc(${pos * 100}% - ${pos * 100 * 0.38}px)`,
              width: `${THUMB}px`,
              height: `${THUMB}px`,
              borderRadius: "50%",
              background: "var(--primary-500)",
              border: "2px solid var(--ui-fill-1)",
              boxShadow: "0 1px 6px rgba(0,0,0,0.25)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "none",
              zIndex: 2,
            }}
          >
            <span style={{
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-small)",
              fontWeight: 600,
              color: "var(--ui-fill-1)",
              lineHeight: 1,
              userSelect: "none",
            }}>
              {Math.round(pos * 100)}
            </span>
          </div>
        </div>

        {/* Tolerance slider — full-width, aligned with main slider above */}
        <div style={{ marginTop: "8px" }}>
          <span style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-small)",
            color: "var(--ui-text-2)",
            display: "block",
            marginBottom: "4px",
            textAlign: "center",
          }}>
            Tolerance ±{Math.round(tol * 100)}%
          </span>
          <input
            type="range"
            min={0}
            max={50}
            step={1}
            value={Math.round(tol * 100)}
            onChange={(e) => onChange({ ...dim, tolerance: Number(e.target.value) / 100 })}
            style={{
              display: "block",
              width: "100%",
              appearance: "none",
              WebkitAppearance: "none",
              background: "var(--ui-fill-3)",
              height: "6px",
              borderRadius: "3px",
              cursor: "pointer",
              padding: 0,
              margin: 0,
            }}
          />
        </div>
      </div>
    </div>
  );
}

// ── Channel Tone Card ─────────────────────────────────────────────────────────

function ChannelToneCard({
  ct,
  onUpdate,
  onRemove,
  canRemove,
}: {
  ct: ChannelTone;
  onUpdate: (updated: ChannelTone) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  return (
    <div style={{
      borderRadius: "12px",
      border: "1px solid var(--ui-border)",
      background: "var(--ui-fill-2)",
      padding: "16px",
      display: "flex",
      flexDirection: "column",
      gap: "14px",
    }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", textTransform: ct.channel === "general" ? "capitalize" : "none" }}>
          {ct.channel === "general" ? "General" : ct.channel}
        </span>
        {canRemove && (
          <IconButton icon="close" size="sm" onClick={onRemove} />
        )}
      </div>

      <div>
        <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", fontWeight: 500, color: "var(--ui-text-2)", margin: "0 0 6px 0" }}>
          Permitted tone
        </p>
        <TagInput
          tags={ct.permittedTone}
          onChange={(tags) => onUpdate({ ...ct, permittedTone: tags })}
          placeholder="Add tone descriptor, press Enter…"
        />
      </div>

      <div>
        <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", fontWeight: 500, color: "var(--ui-text-2)", margin: "0 0 6px 0" }}>
          Prohibited tone
        </p>
        <TagInput
          tags={ct.prohibitedTone}
          onChange={(tags) => onUpdate({ ...ct, prohibitedTone: tags })}
          placeholder="Add tone to avoid, press Enter…"
        />
      </div>
    </div>
  );
}

// ── Add Channel Modal ─────────────────────────────────────────────────────────

function AddChannelModal({
  existingChannels,
  onAdd,
  onClose,
}: {
  existingChannels: string[];
  onAdd: (channel: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState("");

  const SUGGESTIONS = ["email", "social", "print", "digital", "outdoor", "video"].filter(
    (c) => !existingChannels.includes(c)
  );

  function handleSubmit() {
    const ch = value.trim().toLowerCase();
    if (!ch || existingChannels.includes(ch)) return;
    onAdd(ch);
    onClose();
  }

  return (
    <div
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px", zIndex: 50 }}
      onClick={onClose}
    >
      <div
        style={{ background: "var(--ui-fill-1)", borderRadius: "20px", border: "1px solid var(--ui-border)", padding: "24px", width: "380px", maxWidth: "100%", display: "flex", flexDirection: "column", gap: "16px" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>Add channel</h2>
          <IconButton icon="close" onClick={onClose} />
        </div>

        <input
          autoFocus
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
          placeholder="e.g. email, social, print"
          style={inputBase}
        />

        {SUGGESTIONS.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {SUGGESTIONS.map((s) => (
              <Chip key={s} variant="category" onClick={() => { onAdd(s); onClose(); }}>{s}</Chip>
            ))}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
          <Button variant="text" onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!value.trim()} onClick={handleSubmit}>Add</Button>
        </div>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function BrandProfileTab({
  projectId,
  showToast,
}: {
  projectId: string;
  showToast: (msg: string) => void;
}) {
  // Brand profile state
  const [profile, setProfile] = useState<BrandProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [showSaved, setShowSaved] = useState(false);
  const [showAddChannel, setShowAddChannel] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const profileIdRef = useRef<string | null>(null);

  // Brand Standards state
  const [tolerances, setTolerances] = useState<Record<ToleranceCategory, number>>({ ...DEFAULT_TOLERANCES });
  const [toleranceLoading, setToleranceLoading] = useState(false);
  const [toleranceSavedFor, setToleranceSavedFor] = useState<ToleranceCategory | null>(null);
  const [contexts, setContexts] = useState<BrandContextRecord[]>([]);
  const [contextsLoading, setContextsLoading] = useState(false);
  const [showContextForm, setShowContextForm] = useState(false);
  const [ctxName, setCtxName] = useState("");
  const [ctxDescription, setCtxDescription] = useState("");
  const [ctxStartDate, setCtxStartDate] = useState("");
  const [ctxEndDate, setCtxEndDate] = useState("");
  const [ctxTolerances, setCtxTolerances] = useState<Partial<Record<ToleranceCategory, number>>>({});
  const [ctxSaving, setCtxSaving] = useState(false);
  const [ctxError, setCtxError] = useState<string | null>(null);
  const [deletingContextId, setDeletingContextId] = useState<string | null>(null);
  const debounceRefs = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  // Brand Fonts state
  const [fonts, setFonts] = useState<FontAssetRecord[]>([]);
  const [fontsLoading, setFontsLoading] = useState(false);
  const [pendingFonts, setPendingFonts] = useState<PendingFont[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [deletingFontId, setDeletingFontId] = useState<string | null>(null);
  const fontInputRef = useRef<HTMLInputElement>(null);
  const [suggestingAxes, setSuggestingAxes] = useState(false);

  const fetchContextsData = useCallback(async () => {
    setContextsLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/contexts`, { credentials: "include" });
      if (!res.ok) return;
      const { contexts: data } = await res.json();
      setContexts(data);
    } catch {
      // non-fatal
    } finally {
      setContextsLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (!projectId) return;
    fetchProfile();
    // Tolerance
    setToleranceLoading(true);
    fetch(`/api/projects/${projectId}/tolerance`, { credentials: "include" })
      .then((r) => r.ok ? r.json() : null)
      .then((d) => { if (d) setTolerances((prev) => ({ ...prev, ...d.categories })); })
      .finally(() => setToleranceLoading(false));
    // Contexts
    fetchContextsData();
    // Fonts
    fetchFonts();
  }, [projectId, fetchContextsData]); // eslint-disable-line react-hooks/exhaustive-deps

  async function fetchProfile() {
    setLoading(true);
    try {
      const res = await fetch(`/api/brand-profile?projectId=${projectId}`, { credentials: "include" });
      if (!res.ok) { setProfile(null); return; }
      const data = await res.json();
      setProfile(data);
      profileIdRef.current = data?._id ?? null;
    } catch (err) {
      console.error("Failed to fetch brand profile:", err);
    } finally {
      setLoading(false);
    }
  }

  const scheduleSave = useCallback((updated: BrandProfile) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      if (!profileIdRef.current) return;
      try {
        const res = await fetch(`/api/brand-profile/${profileIdRef.current}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            dimensions: updated.dimensions,
            visualLanguage: updated.visualLanguage,
            channelTones: updated.channelTones,
          }),
        });
        if (res.ok) {
          setShowSaved(true);
          setTimeout(() => setShowSaved(false), 2000);
        }
      } catch (err) {
        console.error("Failed to save brand profile:", err);
      }
    }, 500);
  }, []);

  function updateProfile(next: BrandProfile) {
    setProfile(next);
    scheduleSave(next);
  }

  async function suggestAllAxes() {
    if (!profile) return;
    setSuggestingAxes(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/suggest-axes`, {
        method: "POST",
        credentials: "include",
      });
      if (res.ok) {
        const { axes } = await res.json();
        if (Array.isArray(axes) && axes.length > 0) {
          updateProfile({ ...profile, dimensions: axes });
        }
      }
    } catch {} finally {
      setSuggestingAxes(false);
    }
  }

  function updateDimension(i: number, dim: Dimension) {
    if (!profile) return;
    const dims = profile.dimensions.map((d, idx) => idx === i ? dim : d);
    updateProfile({ ...profile, dimensions: dims });
  }

  function updateVisualLanguage(key: "descriptors" | "antiDescriptors", tags: string[]) {
    if (!profile) return;
    updateProfile({ ...profile, visualLanguage: { ...profile.visualLanguage, [key]: tags } });
  }

  function updateChannelTone(i: number, ct: ChannelTone) {
    if (!profile) return;
    const tones = profile.channelTones.map((t, idx) => idx === i ? ct : t);
    updateProfile({ ...profile, channelTones: tones });
  }

  function removeChannelTone(i: number) {
    if (!profile) return;
    updateProfile({ ...profile, channelTones: profile.channelTones.filter((_, idx) => idx !== i) });
  }

  function addChannelTone(channel: string) {
    if (!profile) return;
    const newTone: ChannelTone = { channel, permittedTone: [], prohibitedTone: [] };
    updateProfile({ ...profile, channelTones: [...profile.channelTones, newTone] });
  }

  // Brand Standards functions

  function handleSliderChange(cat: ToleranceCategory, value: number) {
    setTolerances((prev) => ({ ...prev, [cat]: value }));
    clearTimeout(debounceRefs.current[cat]);
    debounceRefs.current[cat] = setTimeout(async () => {
      try {
        await fetch(`/api/projects/${projectId}/tolerance`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ categories: { [cat]: value } }),
        });
        setToleranceSavedFor(cat);
        setTimeout(() => setToleranceSavedFor(null), 1800);
      } catch {
        // non-fatal
      }
    }, 500);
  }

  async function saveContext() {
    if (!ctxName.trim() || !ctxStartDate || !ctxEndDate) return;
    setCtxSaving(true);
    setCtxError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/contexts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: ctxName.trim(),
          description: ctxDescription.trim() || undefined,
          startDate: ctxStartDate,
          endDate: ctxEndDate,
          tolerances: ctxTolerances,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed to save context");
      }
      setShowContextForm(false);
      setCtxName(""); setCtxDescription(""); setCtxStartDate(""); setCtxEndDate(""); setCtxTolerances({});
      await fetchContextsData();
    } catch (err: any) {
      setCtxError(err.message);
    } finally {
      setCtxSaving(false);
    }
  }

  async function deleteContext(contextId: string) {
    if (!confirm("Delete this campaign context?")) return;
    setDeletingContextId(contextId);
    try {
      await fetch(`/api/projects/${projectId}/contexts/${contextId}`, { method: "DELETE", credentials: "include" });
      await fetchContextsData();
    } finally {
      setDeletingContextId(null);
    }
  }

  // ── Brand Fonts functions ─────────────────────────────────────────────────

  async function fetchFonts() {
    setFontsLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/fonts`, { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      setFonts(Array.isArray(data) ? data : []);
    } catch {
      // non-fatal
    } finally {
      setFontsLoading(false);
    }
  }

  function inferFormatFromFile(file: File): "woff2" | "woff" | null {
    if (file.name.endsWith(".woff2") || file.type === "font/woff2" || file.type === "application/font-woff2") return "woff2";
    if (file.name.endsWith(".woff") || file.type === "font/woff" || file.type === "application/font-woff" || file.type === "application/x-font-woff") return "woff";
    return null;
  }

  function inferFamilyName(fileName: string): string {
    const base = fileName.replace(/\.(woff2?|ttf|otf)$/i, "");
    const cleaned = base
      .replace(/[-_]?(regular|bold|italic|light|thin|medium|semibold|extrabold|black|normal|\d00)[-_]?/gi, " ")
      .replace(/[-_]+/g, " ")
      .trim();
    return cleaned
      .split(" ")
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ") || base;
  }

  function addFilesToPending(files: FileList | File[]) {
    const newPending: PendingFont[] = [];
    for (const file of Array.from(files)) {
      const format = inferFormatFromFile(file);
      if (!format) { showToast(`${file.name}: only .woff2 and .woff files are accepted`); continue; }
      if (file.size > 5 * 1024 * 1024) { showToast(`${file.name}: exceeds the 5 MB limit`); continue; }
      newPending.push({
        id: Math.random().toString(36).slice(2),
        file,
        family: inferFamilyName(file.name),
        weight: 400,
        style: "normal",
        format,
        uploading: false,
      });
    }
    if (newPending.length > 0) setPendingFonts((prev) => [...prev, ...newPending]);
  }

  async function uploadPendingFont(pendingId: string) {
    const pending = pendingFonts.find((p) => p.id === pendingId);
    if (!pending) return;
    setPendingFonts((prev) => prev.map((p) => p.id === pendingId ? { ...p, uploading: true, error: undefined } : p));
    try {
      const fd = new FormData();
      fd.append("file", pending.file);
      fd.append("family", pending.family.trim());
      fd.append("weight", String(pending.weight));
      fd.append("style", pending.style);
      const res = await fetch(`/api/projects/${projectId}/fonts`, { method: "POST", body: fd, credentials: "include" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error((data as { error?: string }).error ?? "Upload failed");
      }
      const { font } = await res.json() as { font: FontAssetRecord };
      setFonts((prev) => [...prev, font]);
      setPendingFonts((prev) => prev.filter((p) => p.id !== pendingId));
      showToast(`${pending.family} uploaded`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      setPendingFonts((prev) => prev.map((p) => p.id === pendingId ? { ...p, uploading: false, error: msg } : p));
    }
  }

  async function deleteFontAsset(fontId: string, familyName: string) {
    if (!confirm(`Remove "${familyName}" from this project?`)) return;
    setDeletingFontId(fontId);
    try {
      const res = await fetch(`/api/projects/${projectId}/fonts/${fontId}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error("Delete failed");
      setFonts((prev) => prev.filter((f) => f._id !== fontId));
    } catch {
      showToast("Failed to remove font");
    } finally {
      setDeletingFontId(null);
    }
  }

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "64px 24px" }}>
        <div className="w-8 h-8 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "80px 24px", gap: "12px" }}>
        <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)" }}>
          No brand profile found for this project.
        </p>
      </div>
    );
  }

  return (
    <>
      <style>{`
        input[type='range']::-webkit-slider-thumb {
          -webkit-appearance: none;
          width: 16px;
          height: 16px;
          border-radius: 50%;
          background: var(--color-vira-primary-500, #6366f1);
          cursor: pointer;
          border: 2px solid #fff;
          box-shadow: 0 1px 4px rgba(0,0,0,0.2);
        }
        input[type='range']::-moz-range-thumb {
          width: 16px;
          height: 16px;
          border-radius: 50%;
          background: var(--color-vira-primary-500, #6366f1);
          cursor: pointer;
          border: 2px solid #fff;
          box-shadow: 0 1px 4px rgba(0,0,0,0.2);
        }
        .dim-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          width: 38px;
          height: 38px;
          border-radius: 50%;
          background: transparent;
          cursor: pointer;
          border: none;
          box-shadow: none;
          opacity: 0;
        }
        .dim-slider::-moz-range-thumb {
          width: 38px;
          height: 38px;
          border-radius: 50%;
          background: transparent;
          cursor: pointer;
          border: none;
          box-shadow: none;
          opacity: 0;
        }
        .brand-latitude-sliders input[type="range"] {
          -webkit-appearance: none;
          appearance: none;
          background: transparent;
          cursor: pointer;
          width: 100%;
        }
        .brand-latitude-sliders input[type="range"]::-webkit-slider-runnable-track {
          background: var(--ui-border);
          height: 4px;
          border-radius: 2px;
        }
        .brand-latitude-sliders input[type="range"]::-moz-range-track {
          background: var(--ui-border);
          height: 4px;
          border-radius: 2px;
        }
      `}</style>

      <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "var(--block-gap)", maxWidth: "680px", margin: "0 auto", width: "100%" }}>

        {/* Auto-save indicator */}
        {showSaved && (
          <div style={{ position: "fixed", bottom: "24px", right: "24px", background: "var(--ui-text-1)", color: "var(--ui-fill-1)", borderRadius: "40px", padding: "8px 16px", fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", zIndex: 100, pointerEvents: "none" }}>
            Saved
          </div>
        )}

        {/* ── Brand Standards ── */}
        <section className="brand-latitude-sliders" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div>
            <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 4px 0" }}>
              Brand Standards
            </h2>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0, lineHeight: "var(--line-height-prose)" }}>
              Set how strictly Vira enforces each token category. Tighter tolerances flag more drift; looser tolerances give your team more creative room.
            </p>
          </div>

          {toleranceLoading ? (
            <div style={{ borderRadius: "var(--card-radius-list)", border: "1px solid var(--ui-border)", background: "var(--ui-fill-2)", padding: "20px" }}>
              <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0 }}>Loading…</p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--card-gap)" }}>
              {TOLERANCE_CATEGORIES.map((cat) => {
                const val = tolerances[cat] ?? DEFAULT_TOLERANCES[cat];
                const chip = getStandardsChip(val);
                const savedHere = toleranceSavedFor === cat;
                return (
                  <div key={cat} style={{ borderRadius: "var(--card-radius-list)", border: "1px solid var(--ui-border)", background: "var(--ui-fill-2)", padding: "20px", display: "flex", flexDirection: "column", gap: "var(--card-gap)" }}>
                    {/* Row 1: [chip][name] left, [±% or Saved] right */}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "var(--0-5)" }}>
                        <span
                          title="0–20% Strict · 21–60% Flexible · 61–100% Open"
                          style={{
                            padding: "2px 8px",
                            borderRadius: "var(--radius-pill)",
                            border: chip.border,
                            fontSize: "var(--text-micro)",
                            fontFamily: "var(--font-jakarta)",
                            fontWeight: 500,
                            background: chip.bg,
                            color: chip.color,
                            flexShrink: 0,
                            transition: "color 0.15s, background 0.15s, border-color 0.15s",
                          }}>
                          {chip.label}
                        </span>
                        <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)" }}>{cat}</span>
                      </div>
                      <div style={{ flexShrink: 0 }}>
                        {savedHere ? (
                          <span style={{ fontSize: "var(--text-small)", color: "var(--primary-500)", fontFamily: "var(--font-jakarta)" }}>Saved</span>
                        ) : (
                          <span style={{ fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", fontFamily: "var(--font-jakarta)", fontVariantNumeric: "tabular-nums" }}>±{val}%</span>
                        )}
                      </div>
                    </div>
                    {/* Row 2: full-width slider track */}
                    <input
                      type="range"
                      min={0} max={100} step={5}
                      value={val}
                      onChange={(e) => handleSliderChange(cat, Number(e.target.value))}
                      style={{ width: "100%", margin: 0 }}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {/* Campaign contexts */}
          <div style={{ borderRadius: "var(--card-radius-list)", border: "1px solid var(--ui-border)", background: "var(--ui-fill-2)", padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>
            <div>
              <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 600, color: "var(--ui-text-1)", margin: "0 0 4px 0" }}>
                Campaign contexts
              </p>
              <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0, lineHeight: "var(--line-height-prose)" }}>
                Override tolerances for a specific campaign or time period. Active contexts take precedence over your base settings.
              </p>
            </div>

            {contextsLoading ? (
              <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", margin: 0 }}>Loading…</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {contexts.map((ctx) => {
                  const now = new Date();
                  const start = new Date(ctx.startDate);
                  const end = new Date(ctx.endDate);
                  const isCurrentlyActive = ctx.active && start <= now && end >= now;
                  const overrides = Object.entries(ctx.tolerances).filter(([, v]) => v !== null && v !== undefined) as [string, number][];
                  return (
                    <div key={ctx._id} style={{ borderRadius: "10px", padding: "12px", background: "var(--ui-fill-1)", border: "1px solid var(--ui-border)" }}>
                      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "8px" }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                            <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)" }}>{ctx.name}</span>
                            {isCurrentlyActive && (
                              <span style={{ padding: "1px 6px", borderRadius: "4px", fontSize: "var(--text-micro)", background: "color-mix(in srgb, var(--primary-500) 12%, transparent)", color: "var(--primary-500)", fontFamily: "var(--font-jakarta)", fontWeight: 500 }}>
                                Active
                              </span>
                            )}
                          </div>
                          <p style={{ margin: "2px 0 0", fontSize: "var(--text-small)", color: "var(--ui-text-2)", fontFamily: "var(--font-jakarta)" }}>
                            {start.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                            {" — "}
                            {end.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                          </p>
                          {overrides.length > 0 && (
                            <p style={{ margin: "4px 0 0", fontSize: "var(--text-small)", color: "var(--ui-text-2)", fontFamily: "var(--font-jakarta)" }}>
                              {overrides.map(([c, v]) => `${c}: ±${v}%`).join(" · ")}
                            </p>
                          )}
                        </div>
                        <Button variant="text-danger" size="sm" disabled={deletingContextId === ctx._id} onClick={() => deleteContext(ctx._id)}>
                          {deletingContextId === ctx._id ? "…" : "Delete"}
                        </Button>
                      </div>
                    </div>
                  );
                })}
                {contexts.length === 0 && !showContextForm && (
                  <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", margin: 0 }}>No campaign contexts yet.</p>
                )}
              </div>
            )}

            {showContextForm ? (
              <div style={{ borderRadius: "10px", padding: "16px", display: "flex", flexDirection: "column", gap: "12px", background: "var(--ui-fill-1)", border: "1px solid var(--ui-border)" }}>
                <input
                  type="text" value={ctxName} onChange={(e) => setCtxName(e.target.value)}
                  placeholder="Campaign name"
                  style={inputBase}
                />
                <input
                  type="text" value={ctxDescription} onChange={(e) => setCtxDescription(e.target.value)}
                  placeholder="Description (optional)"
                  style={inputBase}
                />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                  <div>
                    <label style={{ display: "block", marginBottom: "4px", fontSize: "var(--text-small)", color: "var(--ui-text-2)", fontFamily: "var(--font-jakarta)" }}>Start date</label>
                    <input type="date" value={ctxStartDate} onChange={(e) => setCtxStartDate(e.target.value)} style={inputBase} />
                  </div>
                  <div>
                    <label style={{ display: "block", marginBottom: "4px", fontSize: "var(--text-small)", color: "var(--ui-text-2)", fontFamily: "var(--font-jakarta)" }}>End date</label>
                    <input type="date" value={ctxEndDate} onChange={(e) => setCtxEndDate(e.target.value)} style={inputBase} />
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", margin: 0 }}>
                    Tolerance overrides (leave blank to inherit base settings)
                  </p>
                  {TOLERANCE_CATEGORIES.map((cat) => (
                    <div key={cat} style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <span style={{ width: "96px", flexShrink: 0, fontSize: "var(--text-small)", color: "var(--ui-text-1)", fontFamily: "var(--font-jakarta)" }}>{cat}</span>
                      <input
                        type="number" min={0} max={100}
                        value={ctxTolerances[cat] ?? ""}
                        onChange={(e) => {
                          const v = e.target.value === "" ? undefined : Number(e.target.value);
                          setCtxTolerances((prev) => {
                            const next = { ...prev };
                            if (v === undefined) delete next[cat];
                            else next[cat] = v;
                            return next;
                          });
                        }}
                        placeholder="—"
                        style={{ width: "80px", textAlign: "center", ...inputBase }}
                      />
                      <span style={{ fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>%</span>
                    </div>
                  ))}
                </div>
                {ctxError && <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--color-destructive)", margin: 0 }}>{ctxError}</p>}
                <div style={{ display: "flex", gap: "8px", paddingTop: "4px" }}>
                  <Button variant="primary" loading={ctxSaving} disabled={ctxSaving || !ctxName.trim() || !ctxStartDate || !ctxEndDate} onClick={saveContext}>
                    {ctxSaving ? "Saving…" : "Save context"}
                  </Button>
                  <Button variant="text" onClick={() => { setShowContextForm(false); setCtxError(null); }}>Cancel</Button>
                </div>
              </div>
            ) : (
              <div>
                <Button variant="text" onClick={() => setShowContextForm(true)}>+ Add context</Button>
              </div>
            )}
          </div>
        </section>

        {/* ── Personality dimensions ── */}
        <section style={{ display: "flex", flexDirection: "column", gap: "var(--section-gap)" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "var(--0-75)" }}>
            <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 500, color: "var(--ui-text-1)", margin: 0, textAlign: "left" }}>
              Brand personality
            </h2>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0, lineHeight: "var(--line-height-prose)", textAlign: "left" }}>
              Position your brand on each axis. The tolerance band defines acceptable variation Vira will allow before flagging an asset.
            </p>
            <button
              type="button"
              onClick={suggestAllAxes}
              disabled={suggestingAxes}
              style={{
                display: "flex",
                alignItems: "center",
                alignSelf: "flex-start",
                gap: "6px",
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-secondary)",
                fontWeight: 500,
                color: "var(--primary-500)",
                background: "transparent",
                border: "1px solid color-mix(in srgb, var(--primary-500) 40%, transparent)",
                borderRadius: "var(--radius-pill)",
                padding: "6px 14px",
                cursor: suggestingAxes ? "default" : "pointer",
                opacity: suggestingAxes ? 0.5 : 1,
                whiteSpace: "nowrap",
              }}
            >
              <span
                className={`material-symbols-rounded${suggestingAxes ? " animate-spin" : ""}`}
                style={{ fontSize: 16 }}
              >
                {suggestingAxes ? "refresh" : "auto_awesome"}
              </span>
              {suggestingAxes ? "Suggesting…" : "Suggest axes for my brand"}
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "var(--section-gap)" }}>
            {profile.dimensions.map((dim, i) => (
              <div key={dim.axis} style={{ borderRadius: "var(--card-radius-list)", border: "1px solid var(--ui-border)", background: "var(--ui-fill-2)", padding: "20px" }}>
                <DimensionSlider dim={dim} onChange={(d) => updateDimension(i, d)} projectId={projectId} />
              </div>
            ))}
          </div>
        </section>

        {/* ── Visual language ── */}
        <section style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div>
            <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 4px 0" }}>
              Visual language
              <span style={{ fontSize: "var(--text-small)", color: "var(--ui-text-2)", background: "var(--ui-fill-3)", borderRadius: "var(--radius-pill)", padding: "2px 8px", marginLeft: "var(--0-5)" }}>Coming soon</span>
            </h2>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0, lineHeight: "var(--line-height-prose)" }}>
              Words that should and should not describe the visual feel of your brand assets.
            </p>
          </div>

          <div style={{ opacity: 0.4, pointerEvents: "none" }}>
            <div style={{ borderRadius: "var(--card-radius-list)", border: "1px solid var(--ui-border)", background: "var(--ui-fill-2)", padding: "20px", display: "flex", flexDirection: "column", gap: "20px" }}>
              <div>
                <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 8px 0" }}>
                  Descriptors <span style={{ fontWeight: 400, color: "var(--ui-text-2)" }}>— how your brand should feel</span>
                </p>
                <TagInput
                  tags={profile.visualLanguage.descriptors}
                  onChange={(tags) => updateVisualLanguage("descriptors", tags)}
                  placeholder="e.g. bold, confident, approachable — press Enter to add"
                />
              </div>
              <div>
                <p style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 8px 0" }}>
                  Anti-descriptors <span style={{ fontWeight: 400, color: "var(--ui-text-2)" }}>— how your brand should never feel</span>
                </p>
                <TagInput
                  tags={profile.visualLanguage.antiDescriptors}
                  onChange={(tags) => updateVisualLanguage("antiDescriptors", tags)}
                  placeholder="e.g. chaotic, cold, corporate — press Enter to add"
                />
              </div>
            </div>
          </div>
        </section>

        {/* ── Channel tones ── */}
        <section style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div>
            <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 4px 0" }}>
              Channel tones
              <span style={{ fontSize: "var(--text-small)", color: "var(--ui-text-2)", background: "var(--ui-fill-3)", borderRadius: "var(--radius-pill)", padding: "2px 8px", marginLeft: "var(--0-5)" }}>Coming soon</span>
            </h2>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0, lineHeight: "var(--line-height-prose)" }}>
              Define tone-of-voice rules per distribution channel.
            </p>
          </div>

          <div style={{ opacity: 0.4, pointerEvents: "none", display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <Button variant="ghost" size="sm" onClick={() => setShowAddChannel(true)}>+ Add channel</Button>
            </div>
            {profile.channelTones.map((ct, i) => (
              <ChannelToneCard
                key={ct.channel}
                ct={ct}
                onUpdate={(updated) => updateChannelTone(i, updated)}
                onRemove={() => removeChannelTone(i)}
                canRemove={ct.channel.toLowerCase() !== "general"}
              />
            ))}
          </div>
        </section>

        {/* ── Brand Fonts ── */}
        <section style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div>
            <h2 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 4px 0" }}>
              Brand fonts
              <span style={{ fontSize: "var(--text-small)", color: "var(--ui-text-2)", background: "var(--ui-fill-3)", borderRadius: "var(--radius-pill)", padding: "2px 8px", marginLeft: "var(--0-5)" }}>Coming soon</span>
            </h2>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0, lineHeight: "var(--line-height-prose)" }}>
              Upload custom typefaces (woff2 or woff) used in your design system. Vira will use these to render live previews in the Composition tab.
            </p>
          </div>

          <div style={{ opacity: 0.4, pointerEvents: "none", display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Drop zone */}
          <div
            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => { e.preventDefault(); setDragActive(false); addFilesToPending(e.dataTransfer.files); }}
            onClick={() => fontInputRef.current?.click()}
            style={{
              border: `2px dashed ${dragActive ? "var(--primary-500)" : "var(--ui-border)"}`,
              borderRadius: "var(--card-radius-list)",
              padding: "28px 24px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "8px",
              cursor: "pointer",
              background: dragActive
                ? "color-mix(in srgb, var(--primary-500) 6%, transparent)"
                : "var(--ui-fill-2)",
              transition: "border-color 150ms ease, background 150ms ease",
            }}
          >
            <input
              ref={fontInputRef}
              type="file"
              accept=".woff2,.woff"
              multiple
              style={{ display: "none" }}
              onChange={(e) => { if (e.target.files) addFilesToPending(e.target.files); e.target.value = ""; }}
            />
            <span style={{ color: "var(--ui-text-2)", display: "flex" }}>
              <Icon name="upload_file" size={24} />
            </span>
            <p style={{ margin: 0, fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", textAlign: "center" }}>
              Drop .woff2 or .woff files here, or <span style={{ color: "var(--primary-500)", fontWeight: 500 }}>browse</span>
            </p>
            <p style={{ margin: 0, fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>
              Max 5 MB per file
            </p>
          </div>

          {/* Pending confirmations */}
          {pendingFonts.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {pendingFonts.map((pf) => (
                <div
                  key={pf.id}
                  style={{
                    borderRadius: "var(--card-radius-list)",
                    border: "0.8px solid var(--ui-border)",
                    background: "var(--ui-fill-2)",
                    padding: "14px 16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ color: "var(--ui-text-2)", display: "flex" }}>
                      <Icon name="font_download" size={16} />
                    </span>
                    <span style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {pf.file.name}
                    </span>
                    <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-micro)", color: "var(--ui-text-2)", background: "var(--ui-fill-3)", borderRadius: "4px", padding: "2px 6px", flexShrink: 0 }}>
                      {pf.format}
                    </span>
                    <button
                      onClick={() => setPendingFonts((prev) => prev.filter((p) => p.id !== pf.id))}
                      style={{ background: "none", border: "none", cursor: "pointer", padding: "2px", color: "var(--ui-text-2)", display: "flex", alignItems: "center" }}
                      aria-label="Remove"
                    >
                      <Icon name="close" size={14} />
                    </button>
                  </div>

                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "flex-end" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px", flex: "1 1 160px", minWidth: "120px" }}>
                      <label style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>Family name</label>
                      <input
                        value={pf.family}
                        onChange={(e) => setPendingFonts((prev) => prev.map((p) => p.id === pf.id ? { ...p, family: e.target.value } : p))}
                        style={{ ...inputBase, padding: "7px 10px" }}
                        placeholder="e.g. Roboto"
                      />
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "4px", flexShrink: 0 }}>
                      <label style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>Weight</label>
                      <select
                        value={pf.weight}
                        onChange={(e) => setPendingFonts((prev) => prev.map((p) => p.id === pf.id ? { ...p, weight: Number(e.target.value) } : p))}
                        style={{ ...inputBase, padding: "7px 10px", width: "90px", cursor: "pointer" }}
                      >
                        {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => (
                          <option key={w} value={w}>{w}</option>
                        ))}
                      </select>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: "4px", flexShrink: 0 }}>
                      <label style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>Style</label>
                      <select
                        value={pf.style}
                        onChange={(e) => setPendingFonts((prev) => prev.map((p) => p.id === pf.id ? { ...p, style: e.target.value as "normal" | "italic" } : p))}
                        style={{ ...inputBase, padding: "7px 10px", width: "100px", cursor: "pointer" }}
                      >
                        <option value="normal">Normal</option>
                        <option value="italic">Italic</option>
                      </select>
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      loading={pf.uploading}
                      disabled={pf.uploading || !pf.family.trim()}
                      onClick={() => uploadPendingFont(pf.id)}
                    >
                      {pf.uploading ? "Uploading…" : "Upload"}
                    </Button>
                  </div>

                  {pf.error && (
                    <p style={{ margin: 0, fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--color-destructive)" }}>
                      {pf.error}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Uploaded fonts grouped by family */}
          {fontsLoading ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "24px" }}>
              <div className="w-6 h-6 border-4 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
            </div>
          ) : fonts.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {Object.entries(
                fonts.reduce<Record<string, FontAssetRecord[]>>((acc, f) => {
                  (acc[f.family] ??= []).push(f);
                  return acc;
                }, {})
              ).map(([family, members]) => (
                <div key={family} style={{ borderRadius: "var(--card-radius-list)", border: "0.8px solid var(--ui-border)", background: "var(--ui-fill-2)", padding: "14px 16px", display: "flex", flexDirection: "column", gap: "10px" }}>
                  <p style={{ margin: 0, fontFamily: "var(--font-jakarta)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)" }}>
                    {family}
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                    {members.map((f) => (
                      <div
                        key={f._id}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          background: "var(--ui-fill-3)",
                          border: "0.8px solid var(--ui-border)",
                          borderRadius: "40px",
                          padding: "3px 10px 3px 12px",
                        }}
                      >
                        <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-1)" }}>
                          {f.weight} · {f.style}
                        </span>
                        <span style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-micro)", color: "var(--ui-text-2)" }}>
                          .{f.format}
                        </span>
                        <button
                          onClick={() => deleteFontAsset(f._id, `${family} ${f.weight}`)}
                          disabled={deletingFontId === f._id}
                          aria-label={`Remove ${family} ${f.weight}`}
                          style={{ display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer", padding: "1px", color: "var(--ui-text-2)" }}
                        >
                          <Icon name="close" size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ margin: 0, fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>
              No fonts uploaded yet.
            </p>
          )}
          </div>{/* end grey wrapper */}
        </section>

      </div>

      {showAddChannel && (
        <AddChannelModal
          existingChannels={profile.channelTones.map((ct) => ct.channel)}
          onAdd={addChannelTone}
          onClose={() => setShowAddChannel(false)}
        />
      )}
    </>
  );
}
