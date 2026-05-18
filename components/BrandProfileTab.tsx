"use client";

import { useState, useEffect, useRef, useCallback } from "react";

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
        border: "0.8px solid var(--ui-border)",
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
            border: "0.8px solid var(--ui-border)",
            borderRadius: "40px",
            padding: "2px 8px 2px 10px",
            fontFamily: "var(--font-sans)",
            fontSize: "13px",
            color: "var(--ui-text-1)",
          }}
        >
          {tag}
          <button
            type="button"
            onClick={() => removeTag(i)}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--ui-text-2)", padding: 0, lineHeight: 1, fontSize: "14px", display: "flex", alignItems: "center" }}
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
          fontFamily: "var(--font-sans)",
          fontSize: "14px",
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

function DimensionSlider({
  dim,
  onChange,
}: {
  dim: Dimension;
  onChange: (d: Dimension) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);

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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      {/* Axis label */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, color: "var(--ui-text-1)" }}>
          {dim.axis}
        </span>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--ui-text-2)" }}>
          {Math.round(pos * 100)}%
        </span>
      </div>

      {/* Track */}
      <div style={{ position: "relative", paddingBottom: "4px" }}>
        {/* Pole labels */}
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
          <span style={{ fontFamily: "var(--font-sans)", fontSize: "11px", color: "var(--ui-text-2)" }}>{dim.leftPole}</span>
          <span style={{ fontFamily: "var(--font-sans)", fontSize: "11px", color: "var(--ui-text-2)" }}>{dim.rightPole}</span>
        </div>

        {/* Slider wrapper */}
        <div style={{ position: "relative", height: "20px", display: "flex", alignItems: "center" }}>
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
            background: "color-mix(in srgb, var(--color-vira-primary-500) 25%, transparent)",
            border: "0.8px solid color-mix(in srgb, var(--color-vira-primary-500) 40%, transparent)",
            pointerEvents: "none",
          }} />
          {/* Native range input for thumb drag */}
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(pos * 100)}
            onChange={(e) => onChange({ ...dim, brandPosition: Number(e.target.value) / 100 })}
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
              height: "20px",
            }}
          />
        </div>

        {/* Tolerance input */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "10px" }}>
          <span style={{ fontFamily: "var(--font-sans)", fontSize: "11px", color: "var(--ui-text-2)", flexShrink: 0 }}>
            Tolerance ±
          </span>
          <input
            type="range"
            min={0}
            max={50}
            step={1}
            value={Math.round(tol * 100)}
            onChange={(e) => onChange({ ...dim, tolerance: Number(e.target.value) / 100 })}
            style={{
              flex: 1,
              appearance: "none",
              WebkitAppearance: "none",
              background: "var(--ui-fill-3)",
              height: "3px",
              borderRadius: "2px",
              cursor: "pointer",
              padding: 0,
              margin: 0,
            }}
          />
          <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--ui-text-2)", flexShrink: 0, width: "28px", textAlign: "right" }}>
            {Math.round(tol * 100)}%
          </span>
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
      border: "0.8px solid var(--ui-border)",
      background: "var(--ui-fill-2)",
      padding: "16px",
      display: "flex",
      flexDirection: "column",
      gap: "14px",
    }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, color: "var(--ui-text-1)", textTransform: ct.channel === "general" ? "capitalize" : "none" }}>
          {ct.channel === "general" ? "General" : ct.channel}
        </span>
        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--ui-text-2)", padding: "2px", fontSize: "16px", lineHeight: 1 }}
          >
            ×
          </button>
        )}
      </div>

      <div>
        <p style={{ fontFamily: "var(--font-sans)", fontSize: "12px", fontWeight: 500, color: "var(--ui-text-2)", margin: "0 0 6px 0" }}>
          Permitted tone
        </p>
        <TagInput
          tags={ct.permittedTone}
          onChange={(tags) => onUpdate({ ...ct, permittedTone: tags })}
          placeholder="Add tone descriptor, press Enter…"
        />
      </div>

      <div>
        <p style={{ fontFamily: "var(--font-sans)", fontSize: "12px", fontWeight: 500, color: "var(--ui-text-2)", margin: "0 0 6px 0" }}>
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
          <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "18px", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>Add channel</h2>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "18px", color: "var(--ui-text-2)", lineHeight: 1, padding: "2px" }}>×</button>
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
              <button
                key={s}
                type="button"
                onClick={() => { onAdd(s); onClose(); }}
                style={{
                  padding: "5px 12px",
                  borderRadius: "40px",
                  border: "0.8px solid var(--ui-border)",
                  background: "var(--ui-fill-3)",
                  color: "var(--ui-text-2)",
                  fontFamily: "var(--font-sans)",
                  fontSize: "13px",
                  cursor: "pointer",
                }}
              >
                {s}
              </button>
            ))}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
          <button type="button" onClick={onClose} style={{ fontFamily: "var(--font-sans)", fontSize: "14px", color: "var(--ui-text-2)", background: "none", border: "none", cursor: "pointer", padding: "10px 16px" }}>
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!value.trim()}
            style={{ background: "#29292E", color: "white", borderRadius: "40px", padding: "10px 24px", fontFamily: "var(--font-sans)", fontSize: "14px", fontWeight: 500, border: "none", cursor: !value.trim() ? "not-allowed" : "pointer", opacity: !value.trim() ? 0.4 : 1 }}
          >
            Add
          </button>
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
  const [profile, setProfile] = useState<BrandProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [showSaved, setShowSaved] = useState(false);
  const [showAddChannel, setShowAddChannel] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const profileIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (projectId) fetchProfile();
  }, [projectId]);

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
        <p style={{ fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-2)" }}>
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
      `}</style>

      <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "40px", maxWidth: "800px" }}>

        {/* Auto-save indicator */}
        {showSaved && (
          <div style={{ position: "fixed", bottom: "24px", right: "24px", background: "#29292E", color: "#fff", borderRadius: "40px", padding: "8px 16px", fontFamily: "var(--font-sans)", fontSize: "13px", zIndex: 100, pointerEvents: "none" }}>
            Saved
          </div>
        )}

        {/* ── Personality dimensions ── */}
        <section style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <div>
            <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "18px", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 4px 0" }}>
              Brand personality
            </h2>
            <p style={{ fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-2)", margin: 0, lineHeight: 1.6 }}>
              Position your brand on each axis. The tolerance band defines acceptable variation Vira will allow before flagging an asset.
            </p>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "28px" }}>
            {profile.dimensions.map((dim, i) => (
              <div key={dim.axis} style={{ borderRadius: "12px", border: "0.8px solid var(--ui-border)", background: "var(--ui-fill-2)", padding: "20px" }}>
                <DimensionSlider dim={dim} onChange={(d) => updateDimension(i, d)} />
              </div>
            ))}
          </div>
        </section>

        {/* ── Visual language ── */}
        <section style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div>
            <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "18px", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 4px 0" }}>
              Visual language
            </h2>
            <p style={{ fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-2)", margin: 0, lineHeight: 1.6 }}>
              Words that should and should not describe the visual feel of your brand assets.
            </p>
          </div>

          <div style={{ borderRadius: "12px", border: "0.8px solid var(--ui-border)", background: "var(--ui-fill-2)", padding: "20px", display: "flex", flexDirection: "column", gap: "20px" }}>
            <div>
              <p style={{ fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 8px 0" }}>
                Descriptors <span style={{ fontWeight: 400, color: "var(--ui-text-2)" }}>— how your brand should feel</span>
              </p>
              <TagInput
                tags={profile.visualLanguage.descriptors}
                onChange={(tags) => updateVisualLanguage("descriptors", tags)}
                placeholder="e.g. bold, confident, approachable — press Enter to add"
              />
            </div>
            <div>
              <p style={{ fontFamily: "var(--font-sans)", fontSize: "13px", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 8px 0" }}>
                Anti-descriptors <span style={{ fontWeight: 400, color: "var(--ui-text-2)" }}>— how your brand should never feel</span>
              </p>
              <TagInput
                tags={profile.visualLanguage.antiDescriptors}
                onChange={(tags) => updateVisualLanguage("antiDescriptors", tags)}
                placeholder="e.g. chaotic, cold, corporate — press Enter to add"
              />
            </div>
          </div>
        </section>

        {/* ── Channel tones ── */}
        <section style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
            <div>
              <h2 style={{ fontFamily: "var(--font-sans)", fontSize: "18px", fontWeight: 500, color: "var(--ui-text-1)", margin: "0 0 4px 0" }}>
                Channel tones
              </h2>
              <p style={{ fontFamily: "var(--font-serif)", fontSize: "14px", color: "var(--ui-text-2)", margin: 0, lineHeight: 1.6 }}>
                Define tone-of-voice rules per distribution channel.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddChannel(true)}
              style={{
                fontFamily: "var(--font-sans)",
                fontSize: "13px",
                fontWeight: 500,
                color: "var(--ui-text-1)",
                background: "var(--ui-fill-3)",
                border: "0.8px solid var(--ui-border)",
                borderRadius: "40px",
                padding: "6px 14px",
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              + Add channel
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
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
