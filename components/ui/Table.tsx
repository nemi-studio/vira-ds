"use client";

import { useState } from "react";
import Link from "next/link";
import type { ReactNode } from "react";
import { MetaChip } from "./MetaChip";
import type { Severity, Tone } from "./MetaChip";
import ProvenanceBadge from "@/components/ProvenanceBadge";
import { formatTimestamp, formatRelativeTime, formatScore, formatCount } from "@/lib/format";

// ── Types ─────────────────────────────────────────────────────────────────────

export type Column<T> =
  | { type: "url";        key: string; header?: string; width?: string; mono?: boolean;                    value: (row: T) => string }
  | { type: "timestamp";  key: string; header?: string; width?: string; format: "absolute" | "relative";  value: (row: T) => Date | string | number }
  | { type: "score";      key: string; header?: string; width?: string;                                    value: (row: T) => number }
  | { type: "count";      key: string; header?: string; width?: string; singular: string; plural?: string; value: (row: T) => number }
  | { type: "provenance"; key: string; header?: string; width?: string;                                    value: (row: T) => "watch" | "counsel" | "manual" | "unknown" }
  | { type: "severity";   key: string; header?: string; width?: string;                                    value: (row: T) => { severity: Severity; label?: string } }
  | { type: "tone";       key: string; header?: string; width?: string;                                    value: (row: T) => { tone: Tone; label?: string } }
  | { type: "label";      key: string; header?: string; width?: string; accent?: boolean;                  value: (row: T) => string }
  | { type: "code";       key: string; header?: string; width?: string;                                    value: (row: T) => string }
  | { type: "custom";     key: string; header?: string; width?: string; align?: "left" | "right" | "center"; render: (row: T) => ReactNode };

export type TableProps<T> = {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  showHeader?: boolean;
  density?: "comfortable" | "compact";
  variant?: "default" | "minimal";
  groupBy?: {
    value: (row: T) => string;
    label?: (groupKey: string) => string;
    order?: (a: string, b: string) => number;
  };
  rowHref?: (row: T) => string;
  onRowClick?: (row: T) => void;
  selection?: {
    selectedKeys: Set<string>;
    onChange: (newSelectedKeys: Set<string>) => void;
  };
  expandable?: {
    renderExpanded: (row: T) => ReactNode;
    canExpand?: (row: T) => boolean;
  };
  emptyState: {
    icon?: ReactNode;
    headline: string;
    subtext?: string;
  };
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const SELECT_CHECKBOX_STYLE = {
  width: 16,
  height: 16,
  margin: 0,
  cursor: "pointer",
  accentColor: "var(--primary-500)",
} as const;

function cellAlign<T,>(col: Column<T>): "left" | "right" | "center" {
  if (col.type === "custom") return col.align ?? "left";
  if (col.type === "score" || col.type === "count") return "right";
  return "left";
}

function resolveIso(val: Date | string | number): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "number") return new Date(val).toISOString();
  return val;
}

function renderCell<T,>(col: Column<T>, row: T, textSize: string): ReactNode {
  switch (col.type) {
    case "url":
      return (
        <span style={{
          fontFamily: col.mono ? "var(--font-jetbrains)" : "var(--font-jakarta)",
          fontSize: textSize,
          fontWeight: 500,
          color: "var(--ui-text-1)",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          display: "block",
          width: "100%",
        }}>
          {col.value(row)}
        </span>
      );

    case "timestamp":
      return (
        <span style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: textSize,
          fontWeight: 400,
          color: "var(--ui-text-2)",
          whiteSpace: "nowrap",
        }}>
          {col.format === "absolute"
            ? formatTimestamp(resolveIso(col.value(row)))
            : formatRelativeTime(col.value(row))}
        </span>
      );

    case "score": {
      const { display, color } = formatScore(col.value(row));
      return (
        <span style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: textSize,
          fontWeight: 600,
          color,
          whiteSpace: "nowrap",
        }}>
          {display}
        </span>
      );
    }

    case "count":
      return (
        <span style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: textSize,
          fontWeight: 400,
          color: "var(--ui-text-2)",
          whiteSpace: "nowrap",
        }}>
          {formatCount(col.value(row), col.singular, col.plural)}
        </span>
      );

    case "provenance":
      return <ProvenanceBadge source={col.value(row)} />;

    case "severity": {
      const { severity, label } = col.value(row);
      return (
        <MetaChip
          variant="severity"
          severity={severity}
          label={label ?? capitalize(severity)}
        />
      );
    }

    case "tone": {
      const { tone, label } = col.value(row);
      return (
        <MetaChip
          variant="tone"
          tone={tone}
          label={label ?? capitalize(tone)}
        />
      );
    }

    case "label":
      return <MetaChip label={col.value(row)} accent={col.accent} />;

    case "code":
      return (
        <span style={{
          fontFamily: "var(--font-jetbrains)",
          fontSize: textSize,
          fontWeight: 400,
          color: "var(--ui-text-1)",
          background: "var(--ui-fill-3)",
          padding: "var(--0-25) var(--0-5)",
          borderRadius: "var(--radius-s)",
          whiteSpace: "nowrap",
          display: "inline-block",
        }}>
          {col.value(row)}
        </span>
      );

    case "custom":
      return col.render(row);
  }
}

// ── TableRow (internal) ───────────────────────────────────────────────────────

function TableRow<T,>({
  row,
  columns,
  gridTemplate,
  density,
  variant,
  showDivider,
  isExpanded,
  hasExpandColumn,
  hasSelection,
  selected,
  onToggleSelect,
  rowHref,
  onRowClick,
  onExpandToggle,
  renderExpanded,
}: {
  row: T;
  columns: Column<T>[];
  gridTemplate: string;
  density: "comfortable" | "compact";
  variant: "default" | "minimal";
  showDivider: boolean;
  isExpanded: boolean;
  hasExpandColumn: boolean;
  hasSelection: boolean;
  selected: boolean;
  onToggleSelect?: () => void;
  rowHref?: string;
  onRowClick?: () => void;
  onExpandToggle?: () => void;
  renderExpanded?: () => ReactNode;
}) {
  const [hovered, setHovered] = useState(false);
  const isInteractive = !!(rowHref || onRowClick || onExpandToggle);
  const clickHandler = onRowClick ?? onExpandToggle;
  const textSize = density === "compact" ? "var(--text-small)" : "var(--text-secondary)";
  const padX = variant === "minimal" ? "var(--section-gap)" : "var(--1)";
  const padY = density === "compact" ? "var(--0-625)" : "var(--0-75)";
  const padding = `${padY} ${padX}`;

  const rowStyle: React.CSSProperties = {
    display: "grid",
    gridTemplateColumns: gridTemplate,
    alignItems: "center",
    gap: "var(--0-75)",
    padding,
    borderBottom: (!isExpanded && showDivider) ? "1px solid var(--ui-border)" : "none",
    background: isInteractive && hovered ? "var(--ui-fill-2)" : "transparent",
    transition: isInteractive ? "background 150ms ease" : undefined,
    cursor: isInteractive ? "pointer" : undefined,
    textDecoration: "none",
    color: "inherit",
    minWidth: 0,
  };

  const hoverHandlers = {
    onMouseEnter: isInteractive ? () => setHovered(true) : undefined,
    onMouseLeave: isInteractive ? () => setHovered(false) : undefined,
  };

  const cells = (
    <>
      {hasSelection && (
        <div
          style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
          onClick={(e) => e.stopPropagation()}
        >
          <input
            type="checkbox"
            checked={selected}
            onChange={onToggleSelect}
            onClick={(e) => e.stopPropagation()}
            aria-label="Select row"
            style={SELECT_CHECKBOX_STYLE}
          />
        </div>
      )}
      {columns.map((col) => (
        <div
          key={col.key}
          style={{
            overflow: "hidden",
            minWidth: 0,
            display: "flex",
            alignItems: "center",
            justifyContent:
              cellAlign(col) === "right"  ? "flex-end" :
              cellAlign(col) === "center" ? "center" :
              "flex-start",
          }}
        >
          {renderCell(col, row, textSize)}
        </div>
      ))}
      {hasExpandColumn && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
          {onExpandToggle !== undefined && (
            <span
              className="material-symbols-rounded"
              style={{
                fontSize: 18,
                color: "var(--ui-text-2)",
                transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 150ms ease",
                userSelect: "none",
                lineHeight: 1,
              }}
            >
              expand_more
            </span>
          )}
        </div>
      )}
    </>
  );

  const rowNode = rowHref ? (
    <Link href={rowHref} style={rowStyle} {...hoverHandlers}>
      {cells}
    </Link>
  ) : (
    <div
      role={clickHandler ? "button" : undefined}
      tabIndex={clickHandler ? 0 : undefined}
      onClick={clickHandler}
      onKeyDown={clickHandler ? (e) => { if (e.key === "Enter" || e.key === " ") clickHandler(); } : undefined}
      style={rowStyle}
      {...hoverHandlers}
    >
      {cells}
    </div>
  );

  return (
    <>
      {rowNode}
      {isExpanded && renderExpanded && (
        <div style={{
          borderBottom: showDivider ? "1px solid var(--ui-border)" : "none",
        }}>
          {renderExpanded()}
        </div>
      )}
    </>
  );
}

// ── Table ─────────────────────────────────────────────────────────────────────

export function Table<T,>({
  columns,
  rows,
  rowKey,
  showHeader,
  density = "compact",
  variant = "default",
  groupBy,
  rowHref,
  onRowClick,
  selection,
  expandable,
  emptyState,
}: TableProps<T>) {
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  const isMinimal = variant === "minimal";
  const headerShown = showHeader ?? (isMinimal ? false : true);

  const hasSelection = !!selection;
  const selectedCount = selection?.selectedKeys.size ?? 0;
  const allSelected = hasSelection && rows.length > 0 && selectedCount === rows.length;
  const isPartial = hasSelection && selectedCount > 0 && selectedCount < rows.length;

  const handleToggleAll = () => {
    if (!selection) return;
    selection.onChange(allSelected ? new Set() : new Set(rows.map((r) => rowKey(r))));
  };
  const handleToggleRow = (key: string) => {
    if (!selection) return;
    const next = new Set(selection.selectedKeys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    selection.onChange(next);
  };

  const hasExpandColumn = !!expandable;
  const gridTemplate = [
    ...(hasSelection ? ["40px"] : []),
    ...columns.map((c) => c.width ?? "auto"),
    ...(hasExpandColumn ? ["24px"] : []),
  ].join(" ");

  const groups: Array<{ key: string; rows: T[] }> = (() => {
    if (!groupBy) return [{ key: "__flat__", rows }];
    const map = new Map<string, T[]>();
    for (const row of rows) {
      const k = groupBy.value(row);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(row);
    }
    const keys = [...map.keys()];
    if (groupBy.order) keys.sort(groupBy.order);
    return keys.map((k) => ({ key: k, rows: map.get(k)! }));
  })();

  return (
    <div style={{
      border: isMinimal ? "none" : "1px solid var(--ui-border)",
      borderRadius: isMinimal ? 0 : "var(--card-radius-list)",
      overflow: isMinimal ? "visible" : "hidden",
      background: isMinimal ? "transparent" : "var(--ui-fill-1)",
    }}>
      {rows.length === 0 ? (
        isMinimal ? (
          <div style={{ padding: "var(--section-gap)" }}>
            <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: 0 }}>
              {emptyState.headline}
            </p>
            {emptyState.subtext && (
              <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-small)", color: "var(--ui-text-2)", margin: "var(--0-25) 0 0" }}>
                {emptyState.subtext}
              </p>
            )}
          </div>
        ) : (
        <div style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "var(--0-75)",
          padding: "var(--3)",
          textAlign: "center",
        }}>
          {emptyState.icon}
          <p style={{
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-secondary)",
            fontWeight: 500,
            color: "var(--ui-text-1)",
            margin: 0,
          }}>
            {emptyState.headline}
          </p>
          {emptyState.subtext && (
            <p style={{
              fontFamily: "var(--font-lora)",
              fontSize: "var(--text-small)",
              color: "var(--ui-text-2)",
              maxWidth: "280px",
              margin: 0,
            }}>
              {emptyState.subtext}
            </p>
          )}
        </div>
        )
      ) : (
        <>
          {headerShown && (
            <div style={{
              display: "grid",
              gridTemplateColumns: gridTemplate,
              gap: "var(--0-75)",
              padding: isMinimal ? "var(--0-5) var(--section-gap)" : "var(--0-5) var(--1)",
              background: isMinimal ? "transparent" : "var(--ui-fill-3)",
              borderBottom: "1px solid var(--ui-border)",
              alignItems: "center",
            }}>
              {hasSelection && (
                <span style={{ display: "flex", alignItems: "center" }}>
                  <input
                    type="checkbox"
                    checked={allSelected}
                    ref={(el) => { if (el) el.indeterminate = isPartial; }}
                    onChange={handleToggleAll}
                    aria-label="Select all rows"
                    style={SELECT_CHECKBOX_STYLE}
                  />
                </span>
              )}
              {columns.map((col) => (
                <span
                  key={col.key}
                  style={{
                    fontFamily: "var(--font-jakarta)",
                    fontSize: "var(--text-small)",
                    fontWeight: 500,
                    color: "var(--ui-text-2)",
                    textAlign: cellAlign(col),
                  }}
                >
                  {col.header ?? ""}
                </span>
              ))}
              {hasExpandColumn && <span />}
            </div>
          )}

          {groups.map((group, groupIndex) => {
            const isLastGroup = groupIndex === groups.length - 1;
            return (
              <div key={group.key} style={{ marginTop: groupIndex > 0 ? "var(--0-75)" : 0 }}>
                {groupBy && (
                  <div style={{
                    display: "grid",
                    gridTemplateColumns: gridTemplate,
                    padding: "var(--0-5) var(--1)",
                    alignItems: "center",
                  }}>
                    <span style={{
                      gridColumn: "1 / -1",
                      fontFamily: "var(--font-jakarta)",
                      fontWeight: 500,
                      fontSize: "var(--text-small)",
                      color: "color-mix(in srgb, var(--ui-text-2) 70%, transparent)",
                      textTransform: "uppercase",
                      letterSpacing: "0.04em",
                    }}>
                      {groupBy.label?.(group.key) ?? group.key}
                    </span>
                  </div>
                )}
                {group.rows.map((row, rowIndex) => {
                  const key = rowKey(row);
                  const isLastRowInGroup = rowIndex === group.rows.length - 1;
                  const isLastRowInTable = isLastGroup && isLastRowInGroup;
                  const showDivider = !isLastRowInTable;
                  const isExpanded = expandedKeys.has(key);
                  const canExpand = expandable ? expandable.canExpand?.(row) !== false : false;

                  return (
                    <TableRow
                      key={key}
                      row={row}
                      columns={columns}
                      gridTemplate={gridTemplate}
                      density={density}
                      variant={variant}
                      showDivider={showDivider}
                      isExpanded={isExpanded}
                      hasExpandColumn={hasExpandColumn}
                      hasSelection={hasSelection}
                      selected={selection ? selection.selectedKeys.has(key) : false}
                      onToggleSelect={selection ? () => handleToggleRow(key) : undefined}
                      rowHref={rowHref?.(row)}
                      onRowClick={onRowClick ? () => onRowClick(row) : undefined}
                      onExpandToggle={canExpand ? () => {
                        setExpandedKeys((prev) => {
                          const next = new Set(prev);
                          if (next.has(key)) next.delete(key);
                          else next.add(key);
                          return next;
                        });
                      } : undefined}
                      renderExpanded={expandable ? () => expandable.renderExpanded(row) : undefined}
                    />
                  );
                })}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
