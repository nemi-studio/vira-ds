"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";

interface ProjectContextValue {
  projectId: string | null;
  setProjectId: (id: string) => void;
}

const ProjectContext = createContext<ProjectContextValue>({
  projectId: null,
  setProjectId: () => {},
});

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [projectId, setProjectIdState] = useState<string | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem("currentProjectId");
    fetch("/api/projects", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : []))
      .then((projects: { _id: string; isDefault?: boolean }[]) => {
        const valid = stored && projects.find((p) => p._id === stored);
        if (valid) {
          setProjectIdState(stored);
        } else {
          const def = projects.find((p) => p.isDefault);
          const fallback = def?._id ?? projects[0]?._id ?? null;
          if (fallback) localStorage.setItem("currentProjectId", fallback);
          else localStorage.removeItem("currentProjectId");
          setProjectIdState(fallback ?? null);
        }
      })
      .catch(() => {
        setProjectIdState(stored);
      });
  }, []);

  function setProjectId(id: string) {
    setProjectIdState(id);
    localStorage.setItem("currentProjectId", id);
    window.dispatchEvent(new CustomEvent("projectChanged", { detail: { projectId: id } }));
  }

  return (
    <ProjectContext.Provider value={{ projectId, setProjectId }}>
      {children}
    </ProjectContext.Provider>
  );
}

export function useProject() {
  return useContext(ProjectContext);
}
