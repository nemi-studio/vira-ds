"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

interface Project {
  _id: string;
  name: string;
  description: string;
  isDefault: boolean;
}

export default function ProjectSelector() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showManage, setShowManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editName, setEditName] = useState("");
  const router = useRouter();

  useEffect(() => {
    fetchProjects();
  }, []);

  async function fetchProjects() {
    try {
      const res = await fetch("/api/projects");
      const data = await res.json();
      setProjects(data);
      
      const savedProjectId = localStorage.getItem("currentProjectId");
      const defaultProject = data.find((p: Project) => p.isDefault);
      
      if (savedProjectId && data.find((p: Project) => p._id === savedProjectId)) {
        setCurrentProjectId(savedProjectId);
      } else if (defaultProject) {
        setCurrentProjectId(defaultProject._id);
        localStorage.setItem("currentProjectId", defaultProject._id);
      }
    } catch (err) {
      console.error("Failed to fetch projects:", err);
    } finally {
      setLoading(false);
    }
  }

  function switchProject(projectId: string) {
    setCurrentProjectId(projectId);
    localStorage.setItem("currentProjectId", projectId);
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
        className="flex items-center justify-between w-full px-3 py-2 rounded-lg
          bg-vira-neutral-100 dark:bg-zinc-800 
          hover:bg-vira-neutral-200 dark:hover:bg-zinc-700
          border border-vira-neutral-200 dark:border-white/10
          transition-colors"
      >
        <span className="text-sm font-semibold text-black dark:text-white truncate">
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
            border border-vira-neutral-200 dark:border-white/10 rounded-xl shadow-lg z-20 overflow-hidden">
            <div className="p-2 space-y-1 max-h-64 overflow-y-auto">
              {projects.map((project) => (
                <button
                  key={project._id}
                  onClick={() => switchProject(project._id)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                    project._id === currentProjectId
                      ? "bg-vira-primary-50 dark:bg-vira-primary-500/10 text-vira-primary-600 dark:text-vira-primary-400 font-semibold"
                      : "hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 text-black dark:text-white"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="truncate">{project.name}</span>
                    {project.isDefault && (
                      <span className="text-xs text-vira-neutral-500 dark:text-zinc-500 shrink-0 ml-2">Default</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
            
            <div className="border-t border-vira-neutral-200 dark:border-white/10 p-2 space-y-1">
              <button
                onClick={() => {
                  setShowDropdown(false);
                  setShowManage(true);
                }}
                className="w-full text-left px-3 py-2 rounded-lg text-sm
                  text-vira-neutral-700 dark:text-zinc-300 font-semibold
                  hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors"
              >
                Manage projects
              </button>
              <button
                onClick={() => {
                  setShowDropdown(false);
                  router.push("/account");
                }}
                className="w-full text-left px-3 py-2 rounded-lg text-sm
                  text-vira-primary-600 dark:text-vira-primary-400 font-semibold
                  hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 transition-colors"
              >
                + New project
              </button>
            </div>
          </div>
        </>
      )}

      {/* Manage Projects Modal */}
      {showManage && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowManage(false)}>
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-lg w-full p-6 border border-vira-neutral-200 dark:border-white/10" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold text-black dark:text-white mb-4">
              Manage Projects
            </h2>
            <div className="space-y-2">
              {projects.map((project) => (
                <div
                  key={project._id}
                  className="flex items-center gap-2 p-3 rounded-lg border border-vira-neutral-200 dark:border-white/10"
                >
                  {editingProject?._id === project._id ? (
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onBlur={() => renameProject(project)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") renameProject(project);
                        if (e.key === "Escape") setEditingProject(null);
                      }}
                      autoFocus
                      className="flex-1 px-2 py-1 text-sm border border-vira-primary-500 rounded
                        bg-white dark:bg-zinc-800 text-black dark:text-white outline-none"
                    />
                  ) : (
                    <span className="flex-1 text-sm font-semibold text-black dark:text-white">
                      {project.name}
                    </span>
                  )}
                  
                  <button
                    onClick={() => {
                      setEditingProject(project);
                      setEditName(project.name);
                    }}
                    className="text-xs text-vira-neutral-600 dark:text-zinc-400 hover:text-black dark:hover:text-white font-semibold"
                  >
                    Rename
                  </button>
                  
                  {!project.isDefault && (
                    <button
                      onClick={() => deleteProject(project._id)}
                      className="text-xs text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 font-semibold"
                    >
                      Delete
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}