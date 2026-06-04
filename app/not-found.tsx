import Link from "next/link";

export const dynamic = "force-dynamic";

export default function NotFound() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "var(--1)",
        background: "var(--ui-fill-1)",
      }}
    >
      <div
        style={{
          maxWidth: 480,
          width: "100%",
          padding: "var(--1-25)",
          background: "var(--ui-fill-2)",
          border: "1px solid var(--ui-border)",
          borderRadius: "var(--radius-lg)",
          display: "flex",
          flexDirection: "column",
          gap: "var(--0-75)",
        }}
      >
        <h1
          style={{
            margin: 0,
            fontFamily: "var(--font-jakarta)",
            fontSize: "var(--text-section-title)",
            color: "var(--ui-text-1)",
            fontWeight: 600,
          }}
        >
          Page not found
        </h1>
        <p
          style={{
            margin: 0,
            fontFamily: "var(--font-lora)",
            fontSize: "var(--text-body)",
            color: "var(--ui-text-2)",
            lineHeight: 1.5,
          }}
        >
          We couldn't find that page. Head back to Pulse to pick up
          where you left off.
        </p>
        <div style={{ marginTop: "var(--0-5)" }}>
          <Link
            href="/pulse"
            style={{
              padding: "var(--0-5) var(--1)",
              background: "var(--primary-500)",
              color: "var(--ui-fill-1)",
              border: "none",
              borderRadius: "var(--radius-pill)",
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-small)",
              textDecoration: "none",
              display: "inline-block",
            }}
          >
            Go to Pulse
          </Link>
        </div>
      </div>
    </div>
  );
}
