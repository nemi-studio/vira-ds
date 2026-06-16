"use client";

import { useState, useEffect, useRef } from "react";
import { IconButton } from "@/components/ui/IconButton";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ColorRule {
  _id: string;
  name: string;
  value: string;
  properties?: { key: string; value: string }[];
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function isHex(v: string): boolean {
  return /^#[0-9A-Fa-f]{6,8}$/.test(v.trim());
}

export function hexLuminance(hex: string): number {
  const clean = hex.replace("#", "").padEnd(6, "0");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function getNamespacePrefix(name: string): string {
  const first = name.indexOf("-");
  if (first === -1) return name;
  const second = name.indexOf("-", first + 1);
  if (second === -1) return name;
  return name.slice(0, second);
}

// ── ColorCard ─────────────────────────────────────────────────────────────────

export function ColorCard({
  rule,
  selected,
  onSelect,
  onEdit,
}: {
  rule: ColorRule;
  selected?: boolean;
  onSelect?: () => void;
  onEdit?: () => void;
}) {
  const modes = (rule.properties ?? []).filter((p) => isHex(p.value));
  const isMultiMode = modes.length > 1;
  const shouldCollapse = modes.length >= 5;
  const primaryHex = isHex(rule.value) ? rule.value : modes[0]?.value ?? null;
  const primaryLum = primaryHex ? hexLuminance(primaryHex) : 0.5;

  const [copied, setCopied] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null);
  const badgeRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!popoverOpen) return;
    function onDown(e: MouseEvent) {
      if (
        popoverRef.current?.contains(e.target as Node) ||
        badgeRef.current?.contains(e.target as Node)
      ) return;
      setPopoverOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setPopoverOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [popoverOpen]);

  function togglePopover(e: React.MouseEvent) {
    e.stopPropagation();
    if (popoverOpen) { setPopoverOpen(false); return; }
    if (!badgeRef.current) return;
    const rect = badgeRef.current.getBoundingClientRect();
    setPopoverPos({ top: rect.bottom + 6, left: rect.left });
    setPopoverOpen(true);
  }

  function handleCopy(e: React.MouseEvent) {
    e.stopPropagation();
    const val = primaryHex ?? rule.value;
    if (!val) return;
    navigator.clipboard.writeText(val).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }).catch(() => {});
  }

  return (
    <div
      onClick={onSelect}
      className="group"
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "row",
        height: "56px",
        border: `0.8px solid ${selected ? "var(--primary-500)" : "var(--ui-border)"}`,
        borderRadius: "var(--card-radius-list)",
        overflow: "hidden",
        cursor: onSelect ? "pointer" : "default",
        background: "var(--ui-fill-1)",
        boxShadow: selected
          ? "0 0 0 3px color-mix(in srgb, var(--primary-500) 10%, transparent)"
          : "none",
        transition: "border-color 0.15s, box-shadow 0.15s",
      }}
    >
      {/* Swatch — 48px wide column */}
      <div style={{
        width: "48px",
        flexShrink: 0,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        position: "relative",
        overflow: "hidden",
      }}>
        {isMultiMode && !shouldCollapse ? (
          modes.map((mode) => {
            const lum = isHex(mode.value) ? hexLuminance(mode.value) : 0.5;
            return (
              <div
                key={mode.key}
                style={{
                  flex: 1,
                  background: mode.value,
                  borderRight: lum > 0.85 ? "0.8px solid var(--ui-border)" : "none",
                }}
              />
            );
          })
        ) : (
          <>
            <div style={{
              flex: 1,
              background: primaryHex ?? "var(--ui-fill-3)",
              borderRight: primaryLum > 0.85 ? "0.8px solid var(--ui-border)" : "none",
            }} />
            {modes.length > 1 && (
              <div
                ref={badgeRef}
                onClick={togglePopover}
                style={{
                  position: "absolute",
                  bottom: 0,
                  right: 0,
                  width: "20px",
                  height: "20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                }}
              >
                <div style={{
                  width: "6px",
                  height: "6px",
                  borderRadius: "var(--radius-pill)",
                  background: "var(--ui-text-2)",
                  outline: "1px solid var(--ui-border)",
                  outlineOffset: "1px",
                }} />
              </div>
            )}
          </>
        )}
      </div>

      {/* Info */}
      <div style={{
        flex: 1,
        padding: "var(--0-5) var(--0-75)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: "var(--0-25)",
        minWidth: 0,
        overflow: "hidden",
      }}>
        <p style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-secondary)",
          fontWeight: 500,
          color: "var(--ui-text-1)",
          margin: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}>
          {rule.name}
        </p>
        {isMultiMode && !shouldCollapse ? (
          <span style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-small)",
            color: "var(--ui-text-2)",
          }}>
            {modes.length} modes
          </span>
        ) : primaryHex ? (
          <span style={{
            fontFamily: "var(--font-jetbrains)",
            fontSize: "var(--text-small)",
            color: "var(--ui-text-2)",
          }}>
            {primaryHex.toUpperCase()}
          </span>
        ) : null}
      </div>

      {/* Hover actions */}
      <div
        className="opacity-0 group-hover:opacity-100 transition-opacity"
        style={{
          position: "absolute",
          bottom: "var(--0-25)",
          right: "var(--0-25)",
          display: "flex",
          gap: "var(--0-375)",
          zIndex: 5,
        }}
      >
        <IconButton
          shape="pill"
          size="sm"
          icon={copied ? "check" : "content_copy"}
          onClick={handleCopy}
          title={copied ? "Copied!" : "Copy"}
        />
        {onEdit && (
          <IconButton
            shape="pill"
            size="sm"
            icon="edit"
            onClick={(e) => { e.stopPropagation(); onEdit(); }}
            title="Edit token"
          />
        )}
      </div>

      {/* Modes popover — position:fixed escapes overflow:hidden */}
      {popoverOpen && popoverPos && (
        <div
          ref={popoverRef}
          className="vira-dropdown-enter"
          style={{
            position: "fixed",
            top: popoverPos.top,
            left: popoverPos.left,
            zIndex: 200,
            background: "var(--ui-fill-2)",
            border: "0.8px solid var(--ui-border)",
            borderRadius: "var(--card-radius-list)",
            boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
            padding: "8px",
            minWidth: "200px",
            maxHeight: "240px",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: "2px",
          }}
        >
          <div style={{
            padding: "4px",
            marginBottom: "2px",
            borderBottom: "1px solid var(--ui-border)",
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-small)",
            color: "var(--ui-text-2)",
          }}>
            {modes.length} modes
          </div>
          {modes.map((mode) => {
            const lum = hexLuminance(mode.value);
            return (
              <div key={mode.key} style={{ display: "flex", alignItems: "center", gap: "8px", padding: "4px" }}>
                <div style={{
                  width: "20px",
                  height: "20px",
                  borderRadius: "4px",
                  flexShrink: 0,
                  background: mode.value,
                  boxShadow: lum > 0.85 ? "inset 0 0 0 0.8px var(--ui-border)" : undefined,
                }} />
                <span style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", flexShrink: 0 }}>
                  {mode.key}
                </span>
                <span style={{ fontFamily: "var(--font-jetbrains)", fontSize: "var(--text-micro)", color: "var(--ui-text-2)", marginLeft: "auto", whiteSpace: "nowrap" }}>
                  {mode.value}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── ColorGroupedSection ───────────────────────────────────────────────────────

export function ColorGroupedSection({
  rules,
  selectedIds,
  onSelect,
  onEdit,
  revealId,
  revealNonce,
}: {
  rules: ColorRule[];
  selectedIds?: Set<string>;
  onSelect?: (rule: ColorRule) => void;
  onEdit?: (rule: ColorRule) => void;
  revealId?: string | null;
  revealNonce?: number;
}) {
  const groupMap = new Map<string, ColorRule[]>();
  for (const rule of rules) {
    const prefix = getNamespacePrefix(rule.name);
    if (!groupMap.has(prefix)) groupMap.set(prefix, []);
    groupMap.get(prefix)!.push(rule);
  }

  const other: ColorRule[] = groupMap.get("Other") ?? [];
  for (const [key, members] of groupMap) {
    if (key !== "Other" && members.length < 3) {
      other.push(...members);
      groupMap.delete(key);
    }
  }
  if (other.length > 0) groupMap.set("Other", other);

  const sorted = [...groupMap.entries()].sort(([a], [b]) => {
    if (a === "Other") return 1;
    if (b === "Other") return -1;
    return a.localeCompare(b);
  });

  const [toggled, setToggled] = useState<Set<string>>(new Set());

  function defaultCollapsed(size: number) { return size > 20; }
  function isCollapsed(name: string, size: number) {
    return toggled.has(name) ? !defaultCollapsed(size) : defaultCollapsed(size);
  }
  function toggle(name: string) {
    setToggled((prev) => {
      const next = new Set(prev);
      next.has(name) ? next.delete(name) : next.add(name);
      return next;
    });
  }

  // Which group actually contains the revealed token (post Other-merge)
  const revealGroup = revealId
    ? sorted.find(([, members]) => members.some((m) => m._id === revealId))?.[0] ?? null
    : null;

  // Force-expand the revealed token's group, respecting toggled = deviation-from-default
  useEffect(() => {
    if (!revealGroup) return;
    setToggled((prev) => {
      const members = groupMap.get(revealGroup);
      const size = members?.length ?? 0;
      const currentlyCollapsed = prev.has(revealGroup)
        ? !defaultCollapsed(size)
        : defaultCollapsed(size);
      if (!currentlyCollapsed) return prev; // already open — no-op
      const next = new Set(prev);
      next.has(revealGroup) ? next.delete(revealGroup) : next.add(revealGroup);
      return next;
    });
  }, [revealGroup, revealNonce]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
      {sorted.map(([groupName, groupRules]) => {
        const collapsed = isCollapsed(groupName, groupRules.length);
        return (
          <div key={groupName}>
            <button
              type="button"
              onClick={() => toggle(groupName)}
              className="color-group-row"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                width: "100%",
                padding: "var(--0-5) var(--0-75)",
                background: "none",
                border: "none",
                borderRadius: "8px",
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              <span style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-small)",
                fontWeight: 500,
                color: "var(--ui-text-2)",
                letterSpacing: "0.02em",
              }}>
                {groupName}
              </span>
              <span style={{
                fontFamily: "var(--font-jakarta)",
                fontSize: "var(--text-micro)",
                color: "var(--ui-text-2)",
                background: "var(--ui-fill-3)",
                borderRadius: "999px",
                padding: "1px 7px",
              }}>
                {groupRules.length}
              </span>
              <span
                className="material-symbols-rounded"
                style={{
                  fontSize: "16px",
                  color: "var(--ui-text-2)",
                  marginLeft: "auto",
                  transform: collapsed ? "rotate(-90deg)" : "rotate(0deg)",
                  transition: "transform 150ms ease",
                }}
              >
                expand_more
              </span>
            </button>
            {!collapsed && (
              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(var(--card-min-width), 1fr))",
                gap: "var(--card-gap)",
                alignItems: "start",
                paddingTop: "var(--0-5)",
                paddingBottom: "var(--0-75)",
              }}>
                {groupRules.map((rule) => {
                  const isRevealed = rule._id === revealId;
                  return (
                    <div
                      key={isRevealed ? `${rule._id}-${revealNonce}` : rule._id}
                      data-token-id={rule._id}
                      className={isRevealed ? "token-revealed" : undefined}
                    >
                      <ColorCard
                        rule={rule}
                        selected={selectedIds?.has(rule._id)}
                        onSelect={onSelect ? () => onSelect(rule) : undefined}
                        onEdit={onEdit ? () => onEdit(rule) : undefined}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
