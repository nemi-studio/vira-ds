"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useProject } from "@/lib/context/ProjectContext";
import type { Project } from "@/types/project";
import { Chip, NavIcon, MenuPopover } from "@/components/ui";

export default function ProjectSelector() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const { projectId: currentProjectId, setProjectId } = useProject();

  useEffect(() => {
    fetchProjects();
  }, []);

  async function fetchProjects() {
    try {
      const res = await fetch("/api/projects");
      const data: Project[] = await res.json();
      setProjects(data);
    } catch (err) {
      console.error("Failed to fetch projects:", err);
    } finally {
      setLoading(false);
    }
  }

  function switchProject(projectId: string) {
    setProjectId(projectId);
    router.refresh();
  }

  const currentProject = projects.find(p => p._id === currentProjectId);

  if (loading) {
    return <div className="h-10 w-full animate-pulse" style={{ background: "var(--ui-fill-3)", borderRadius: "var(--radius-sm)" }} />;
  }

  if (projects.length === 0 || !currentProject) {
    return null;
  }

  return (
    <MenuPopover
      align="left"
      minWidth="100%"
      trigger={({ open, toggle }) => (
        <button
          onClick={toggle}
          aria-haspopup="menu"
          aria-expanded={open}
          onMouseEnter={(e) => { e.currentTarget.style.background = "var(--ui-fill-3)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "var(--ui-fill-2)"; }}
          className="flex items-center justify-between w-full"
          style={{
            padding: "var(--0-5) var(--0-75)",
            background: "var(--ui-fill-2)",
            border: "1px solid var(--ui-border)",
            borderRadius: "var(--radius-sm)",
            cursor: "pointer",
            transition: "background 120ms ease",
          }}
        >
          <span className="truncate" style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", fontWeight: 500, color: "var(--ui-text-1)" }}>
            {currentProject.name}
          </span>
          <span style={{ display: "inline-flex", color: "var(--ui-text-2)", flexShrink: 0 }}>
            <NavIcon iconName="expand_more" isActive={false} size={16} />
          </span>
        </button>
      )}
    >
      {({ close }) => (
        <>
          <div className="max-h-64 overflow-y-auto">
            {projects.map((project) => {
              const isActive = project._id === currentProjectId;
              return (
                <button
                  key={project._id}
                  onClick={() => { switchProject(project._id); close(); }}
                  aria-current={isActive ? "page" : undefined}
                  onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = "var(--ui-fill-2)"; }}
                  onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = "transparent"; }}
                  className="w-full"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "var(--0-5)",
                    padding: "var(--0-375) var(--0-5)",
                    borderRadius: "var(--radius-sm)",
                    background: isActive ? "var(--ui-fill-4)" : "transparent",
                    border: "none",
                    cursor: "pointer",
                    textAlign: "left",
                    transition: "background 120ms ease",
                  }}
                >
                  <span className="truncate" style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-secondary)", fontWeight: 500, color: isActive ? "var(--ui-text-1)" : "var(--ui-text-2)" }}>
                    {project.name}
                  </span>
                  {project.isDefault && <Chip variant="badge">Default</Chip>}
                </button>
              );
            })}
          </div>

          <div style={{ borderTop: "1px solid var(--ui-border)", marginTop: "var(--0-25)", paddingTop: "var(--0-25)" }}>
            <button
              onClick={() => { router.push("/account?section=projects"); close(); }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "var(--ui-fill-2)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
              className="w-full"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "var(--0-5)",
                padding: "var(--0-375) var(--0-5)",
                borderRadius: "var(--radius-sm)",
                background: "transparent",
                border: "none",
                cursor: "pointer",
                textAlign: "left",
                color: "var(--primary-500)",
                fontFamily: "var(--font-lora)",
                fontSize: "var(--text-secondary)",
                fontWeight: 500,
                transition: "background 120ms ease",
              }}
            >
              <span className="material-symbols-rounded" style={{ fontSize: 16, lineHeight: 1 }}>add</span>
              New project
            </button>
          </div>
        </>
      )}
    </MenuPopover>
  );
}