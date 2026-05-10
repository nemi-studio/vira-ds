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

          {/* Right content — pages manage their own padding */}
          <main style={{
            flex: "1 0 0",
            background: "var(--ui-fill-1)",
            overflow: "auto",
            display: "flex",
            flexDirection: "column",
          }}>
            {children}
          </main>

        </div>

        <SearchOverlay />
        <FloatingCounsel />
      </ProjectProvider>
    </SearchProvider>
  );
}
