export default function MemoryLayout({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{
        display: "flex",
        flexDirection: "column",
        flex: "1 0 0",
        overflow: "auto",
      }}>
        {children}
      </div>
    </div>
  );
}
