import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import SearchOverlay from "@/components/SearchOverlay";
import { FloatingCounsel } from "@/components/FloatingCounsel";
import { ProjectProvider } from "@/lib/context/ProjectContext";
import { SearchProvider } from "@/lib/context/SearchContext";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  return (
    <SearchProvider>
      <ProjectProvider>
        <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>

          {/* Left sidebar */}
          <aside style={{
            width: "264px",
            minWidth: "264px",
            background: "var(--ui-fill-2)",
            display: "flex",
            flexDirection: "column",
            height: "100vh",
            overflow: "hidden",
          }}>
            <Sidebar />
          </aside>

          {/* Right content — warm shell + rounded white card */}
          <main style={{
            flex: "1 0 0",
            background: "var(--ui-fill-3)",
            overflow: "auto",
            display: "flex",
            flexDirection: "column",
            padding: "16px",
            minHeight: 0,
          }}>
            <div style={{
              background: "var(--ui-fill-1)",
              borderRadius: "16px",
              border: "0.8px solid var(--ui-border)",
              flex: "1 0 0",
              overflow: "auto",
              display: "flex",
              flexDirection: "column",
              minHeight: 0,
            }}>
              {children}
            </div>
          </main>

        </div>

        <SearchOverlay />
        <FloatingCounsel />
      </ProjectProvider>
    </SearchProvider>
  );
}
