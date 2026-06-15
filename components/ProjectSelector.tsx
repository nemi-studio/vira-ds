"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useProject } from "@/lib/context/ProjectContext";
import type { Project } from "@/types/project";
import { Chip, NavIcon } from "@/components/ui";

export default function ProjectSelector() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showManage, setShowManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editName, setEditName] = useState("");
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
    setShowDropdown(false);
    router.refresh();
  }

  async function renameProject(project: Project) {
    if (!editName.trim() || editName === project.name) {
      setEditingProject(null);
      return;
    }

    try {
      const res = await fetch(`/api/projects/${project._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName.trim() }),
      });

      if (!res.ok) throw new Error("Failed to rename");

      await fetchProjects();
      setEditingProject(null);
    } catch (err) {
      alert("Failed to rename project");
    }
  }

  async function deleteProject(projectId: string) {
    if (!confirm("Delete this project? All rules and assets will be removed.")) return;

    try {
      const res = await fetch(`/api/projects?id=${projectId}`, {
        method: "DELETE",
      });

      if (!res.ok) throw new Error("Failed to delete");

      // Switch to default if current was deleted
      if (projectId === currentProjectId) {
        const defaultProject = projects.find(p => p.isDefault && p._id !== projectId);
        if (defaultProject) {
          switchProject(defaultProject._id);
        }
      }

      await fetchProjects();
    } catch (err) {
      alert("Failed to delete project");
    }
  }

  const currentProject = projects.find(p => p._id === currentProjectId);

  if (loading) {
    return <div className="h-10 w-full animate-pulse" style={{ background: "var(--ui-fill-3)", borderRadius: "var(--radius-sm)" }} />;
  }

  if (projects.length === 0 || !currentProject) {
    return null;
  }

  return (
    <div className="relative">
      <button
        onClick={() => setShowDropdown(!showDropdown)}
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

      {showDropdown && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setShowDropdown(false)} />
          <div
            className="absolute top-full left-0 w-full z-20 overflow-hidden"
            style={{
              marginTop: "var(--0-5)",
              background: "var(--ui-fill-1)",
              border: "1px solid var(--ui-border)",
              borderRadius: "var(--radius-sm)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div className="max-h-64 overflow-y-auto" style={{ padding: "var(--0-25)" }}>
              {projects.map((project) => {
                const isActive = project._id === currentProjectId;
                return (
                  <button
                    key={project._id}
                    onClick={() => switchProject(project._id)}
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

            <div style={{ borderTop: "1px solid var(--ui-border)", padding: "var(--0-25)" }}>
              <button
                onClick={() => { setShowDropdown(false); router.push("/account?section=projects"); }}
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
          </div>
        </>
      )}
    </div>
  );
}