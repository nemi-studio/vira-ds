import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { WatchDashboard } from "@/components/WatchDashboard";

export default async function WatchPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ padding: "16px 24px 12px 24px", borderBottom: "1px solid var(--ui-border)", flexShrink: 0 }}>
        <h1 style={{ fontFamily: "var(--font-jakarta)", fontSize: "var(--text-page-title)", fontWeight: 500, color: "var(--ui-text-1)", margin: 0 }}>
          Watch
        </h1>
        <p style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: "4px 0 0", fontStyle: "italic", lineHeight: "var(--line-height-prose)" }}>
          Continuous compliance monitoring for your live product.
        </p>
      </div>
      <div style={{ flex: "1 0 0", overflow: "auto", padding: "24px" }}>
        <WatchDashboard userId={userId} />
      </div>
    </div>
  );
}
