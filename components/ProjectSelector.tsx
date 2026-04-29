"use client";

import { useState, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";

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
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    fetchProjects();
  }, []);

  async function fetchProjects() {
    try {
      const res = await fetch("/api/projects");
      const data = await res.json();
      setProjects(data);

      // Get current project from localStorage or use default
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

    // Refresh the page to reload data for new project
    router.refresh();
  }

  const currentProject = projects.find(p => p._id === currentProjectId);

  if (loading) {
    return (
      <div className="h-10 w-full bg-vira-neutral-100 dark:bg-zinc-800 rounded-lg animate-pulse" />
    );
  }

  if (projects.length === 0 || !currentProject) {
    return null; // Hide selector if no projects
  }

  return (
    <div className="relative">
      <button
        onClick={() => setShowDropdown(!showDropdown)}
        className="flex items-center gap-2 px-3 py-2 rounded-lg
          bg-vira-neutral-100 dark:bg-zinc-800 
          hover:bg-vira-neutral-200 dark:hover:bg-zinc-700
          border border-vira-neutral-200 dark:border-white/10
          transition-colors"
      >
        <span className="text-sm font-semibold text-black dark:text-white">
          {currentProject.name}
        </span>
        <svg className="w-4 h-4 text-vira-neutral-600 dark:text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {showDropdown && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setShowDropdown(false)}
          />
          <div className="absolute top-full left-0 mt-2 w-64 bg-white dark:bg-zinc-900 
            border border-vira-neutral-200 dark:border-white/10 rounded-xl shadow-lg z-20 overflow-hidden">
            <div className="p-2 space-y-1">
              {projects.map((project) => (
                <button
                  key={project._id}
                  onClick={() => switchProject(project._id)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${project._id === currentProjectId
                      ? "bg-vira-primary-50 dark:bg-vira-primary-500/10 text-vira-primary-600 dark:text-vira-primary-400 font-semibold"
                      : "hover:bg-vira-neutral-50 dark:hover:bg-zinc-800 text-black dark:text-white"
                    }`}
                >
                  <div className="flex items-center justify-between">
                    <span>{project.name}</span>
                    {project.isDefault && (
                      <span className="text-xs text-vira-neutral-500 dark:text-zinc-500">Default</span>
                    )}
                  </div>
                  {project.description && (
                    <p className="text-xs text-vira-neutral-500 dark:text-zinc-500 mt-0.5">
                      {project.description}
                    </p>
                  )}
                </button>
              ))}
            </div>

            <div className="border-t border-vira-neutral-200 dark:border-white/10 p-2">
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
    </div>
  );
}