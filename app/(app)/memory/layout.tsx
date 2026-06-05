export default function MemoryLayout({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>

      {/* Page title */}
      <div style={{
        display: "flex",
        padding: "16px 24px 12px 24px",
        alignItems: "center",
        borderBottom: "1px solid var(--ui-border)",
        flexShrink: 0,
      }}>
        <h1 style={{
          fontFamily: "var(--font-jakarta)",
          fontSize: "var(--text-page-title)",
          fontWeight: 500,
          color: "var(--ui-text-1)",
          margin: 0,
        }}>
          Memory
        </h1>
      </div>

      {/* Content */}
      <div style={{
        display: "flex",
        flexDirection: "column",
        flex: "1 0 0",
        overflow: "auto",
        borderTop: "1px solid var(--ui-border)",
      }}>
        {children}
      </div>

    </div>
  );
}
