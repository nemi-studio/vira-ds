"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("App-level render error:", error);
  }, [error]);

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
          Something went wrong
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
          Vira hit an unexpected error. You can try again, or head back
          to the dashboard.
        </p>
        <div
          style={{
            display: "flex",
            gap: "var(--0-5)",
            marginTop: "var(--0-5)",
          }}
        >
          <button
            onClick={() => reset()}
            style={{
              padding: "var(--0-5) var(--1)",
              background: "var(--primary-500)",
              color: "var(--ui-fill-1)",
              border: "none",
              borderRadius: "var(--radius-pill)",
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-small)",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
          <Link
            href="/pulse"
            style={{
              padding: "var(--0-5) var(--1)",
              background: "transparent",
              color: "var(--ui-text-1)",
              border: "1px solid var(--ui-border)",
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
        {error.digest && (
          <p
            style={{
              margin: 0,
              marginTop: "var(--0-5)",
              fontFamily: "var(--font-jakarta)",
              fontSize: "var(--text-small)",
              color: "var(--ui-text-2)",
              opacity: 0.6,
            }}
          >
            Error ID: {error.digest}
          </p>
        )}
      </div>
    </div>
  );
}
