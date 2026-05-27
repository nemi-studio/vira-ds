import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import SearchOverlay from "@/components/SearchOverlay";
import { SuggestionBanner } from "@/components/SuggestionBanner";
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
            width: "var(--sidebar-width)",
            minWidth: "var(--sidebar-width)",
            background: "var(--ui-fill-3)",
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
            padding: "var(--content-padding)",
            minHeight: 0,
          }}>
            <SuggestionBanner />
            <div style={{
              background: "var(--ui-fill-1)",
              borderRadius: "var(--card-radius-metric)",
              border: "1px solid var(--ui-border)",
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
      </ProjectProvider>
    </SearchProvider>
  );
}
