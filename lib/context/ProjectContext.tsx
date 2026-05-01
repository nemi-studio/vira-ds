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
    setProjectIdState(localStorage.getItem("currentProjectId"));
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
