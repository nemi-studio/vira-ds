"use client";

import { useRef, useEffect, useState } from "react";

export type SessionListItem = {
  _id: string;
  title: string | null;
  titleManuallySet: boolean;
  createdAt: string;
  updatedAt: string;
};

function formatRelativeTime(date: Date): string {
  const now = Date.now();
  const diff = now - date.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}

const menuItemStyle: React.CSSProperties = {
  padding: "var(--0-5) var(--0-75)",
  background: "transparent",
  border: "none",
  borderRadius: "var(--radius-sm)",
  cursor: "pointer",
  fontFamily: "var(--font-jakarta)",
  fontSize: "var(--text-secondary)",
  color: "var(--ui-text-1)",
  textAlign: "left",
  width: "100%",
};

function SessionRowMenu({ onRename, onDelete }: { onRename: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div ref={ref} style={{ position: "relative", flexShrink: 0 }}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-label="More options"
        style={{
          background: "transparent",
          border: "none",
          cursor: "pointer",
          color: "var(--ui-text-2)",
          padding: "var(--0-25)",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "var(--radius-sm)",
        }}
        onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "var(--ui-fill-3)"; }}
        onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = "transparent"; }}
      >
        <span
          className="material-symbols-rounded"
          style={{ fontVariationSettings: "'FILL' 0", fontSize: "var(--text-body)" }}
        >
          more_horiz
        </span>
      </button>
      {open && (
        <div
          style={{
            position: "absolute",
            top: "100%",
            right: 0,
            marginTop: "var(--0-25)",
            background: "var(--ui-fill-1)",
            border: "1px solid var(--ui-border)",
            borderRadius: "var(--radius-md)",
            padding: "var(--0-25)",
            minWidth: 120,
            zIndex: 20,
            boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
              onRename();
            }}
            style={menuItemStyle}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "var(--ui-fill-3)"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = "transparent"; }}
          >
            Rename
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
              onDelete();
            }}
            style={{ ...menuItemStyle, color: "var(--color-destructive)" }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "var(--ui-fill-3)"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = "transparent"; }}
          >
            Delete
          </button>
        </div>
      )}
    </div>
  );
}

export function SessionListRow({
  session,
  isActive,
  isRenaming,
  renameValue,
  onSelect,
  onStartRename,
  onCancelRename,
  onSaveRename,
  onChangeRename,
  onDelete,
}: {
  session: SessionListItem;
  isActive: boolean;
  isRenaming: boolean;
  renameValue: string;
  onSelect: () => void;
  onStartRename: () => void;
  onCancelRename: () => void;
  onSaveRename: () => void;
  onChangeRename: (v: string) => void;
  onDelete: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isRenaming && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isRenaming]);

  const displayTitle = session.title || "New chat";
  const timestamp = new Date(session.updatedAt);
  const timeLabel = formatRelativeTime(timestamp);

  return (
    <div
      onClick={isRenaming ? undefined : onSelect}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--0-25)",
        padding: "var(--0-5) var(--0-75)",
        background: isActive ? "var(--ui-fill-3)" : "transparent",
        borderRadius: "var(--radius-sm)",
        cursor: isRenaming ? "default" : "pointer",
        position: "relative",
      }}
      onMouseEnter={(e) => {
        if (!isActive && !isRenaming) (e.currentTarget as HTMLElement).style.background = "var(--ui-fill-2)";
      }}
      onMouseLeave={(e) => {
        if (!isActive) (e.currentTarget as HTMLElement).style.background = "transparent";
      }}
    >
      {isRenaming ? (
        <input
          ref={inputRef}
          type="text"
          value={renameValue}
          onChange={(e) => onChangeRename(e.target.value)}
          onBlur={() => {
            if (renameValue.trim() && renameValue.trim() !== session.title) {
              onSaveRename();
            } else {
              onCancelRename();
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (renameValue.trim()) onSaveRename();
              else onCancelRename();
            } else if (e.key === "Escape") {
              e.preventDefault();
              onCancelRename();
            }
          }}
          maxLength={100}
          style={{
            background: "var(--ui-fill-2)",
            border: "1px solid var(--ui-border)",
            borderRadius: "var(--radius-sm)",
            padding: "var(--0-25) var(--0-5)",
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-secondary)",
            color: "var(--ui-text-1)",
            outline: "none",
            width: "100%",
          }}
        />
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: "var(--0-5)" }}>
          <span
            onDoubleClick={(e) => {
              e.stopPropagation();
              onStartRename();
            }}
            style={{
              flex: 1,
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-secondary)",
              color: "var(--ui-text-1)",
              fontWeight: isActive ? 500 : 400,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {displayTitle}
          </span>
          <SessionRowMenu onRename={onStartRename} onDelete={onDelete} />
        </div>
      )}
      <span
        style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-small)",
          color: "var(--ui-text-2)",
        }}
      >
        {timeLabel}
      </span>
    </div>
  );
}
