"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useProject } from "@/lib/context/ProjectContext";

interface Project {
  _id: string;
  name: string;
  description: string;
  isDefault: boolean;
}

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

      console.log("[projects] fetched:", data.map(p => ({ id: p._id, name: p.name, isDefault: p.isDefault })));

      // Read localStorage directly — context.projectId may still be null at this point
      // because ProjectProvider's useEffect (which reads localStorage) is async and
      // may not have committed before this function runs.
      const stored = localStorage.getItem("currentProjectId");
      const storedIsValid = stored && data.find((p) => p._id === stored);
      const defaultProject = data.find((p) => p.isDefault);

      console.log("[projects] stored:", stored, "valid:", !!storedIsValid, "default:", defaultProject?._id);

      if (storedIsValid) {
        // Ensure context matches localStorage (repairs the race condition)
        setProjectId(stored);
      } else if (defaultProject) {
        setProjectId(defaultProject._id);
      }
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
    return <div className="h-10 w-full bg-vira-neutral-100 dark:bg-zinc-800 rounded-lg animate-pulse" />;
  }

  if (projects.length === 0 || !currentProject) {
    return null;
  }

  return (
    <div className="relative">
      <button
        onClick={() => setShowDropdown(!showDropdown)}
        className="flex items-center justify-between w-full px-3 py-2
          bg-vira-neutral-100 dark:bg-zinc-800
          hover:bg-vira-neutral-200 dark:hover:bg-zinc-700
          border border-vira-neutral-200 dark:border-white/10
          transition-colors"
        style={{ borderRadius: "var(--radius-sm)" }}
      >
        <span style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-body)", fontWeight: 500 }} className="truncate">
          {currentProject.name}
        </span>
        <svg className="w-4 h-4 text-vira-neutral-600 dark:text-zinc-400 shrink-0 ml-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {showDropdown && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setShowDropdown(false)} />
          <div className="absolute top-full left-0 mt-2 w-full bg-white dark:bg-zinc-900
            border border-vira-neutral-200 dark:border-white/10 z-20 overflow-hidden"
            style={{ borderRadius: "var(--radius-sm)" }}>
            <div className="p-2 space-y-1 max-h-64 overflow-y-auto">
              {projects.map((project) => (
                <button
                  key={project._id}
                  onClick={() => switchProject(project._id)}
                  className={`w-full text-left px-3 py-2 rounded-lg transition-colors ${
                    project._id === currentProjectId
                      ? "bg-vira-primary-50 dark:bg-vira-primary-500/10"
                      : "hover:bg-vira-neutral-50 dark:hover:bg-zinc-800"
                  }`}
                  style={{
                    fontSize: "var(--text-secondary)",
                    fontWeight: project._id === currentProjectId ? 600 : 400,
                    color: project._id === currentProjectId ? "var(--primary-500)" : "var(--ui-text-1)",
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span style={{ fontFamily: "var(--font-lora)", fontSize: "var(--text-body)", fontWeight: 500, color: "var(--ui-text-1)" }} className="truncate">{project.name}</span>
                    {project.isDefault && (
                      <span className="shrink-0 ml-2" style={{ fontSize: "var(--text-small)", color: "var(--ui-text-2)" }}>Default</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
            
            <div className="border-t border-vira-neutral-200 dark:border-white/10 p-2 space-y-1">
              <button
                onClick={() => {
                  setShowDropdown(false);
                  router.push("/account?section=projects");
                }}
                className="w-full text-left px-3 py-2 rounded-lg hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors"
                style={{ fontSize: "var(--text-secondary)", fontWeight: 600, color: "var(--primary-500)" }}
              >
                + New project
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}