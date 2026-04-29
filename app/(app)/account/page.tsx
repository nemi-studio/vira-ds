// ... existing imports ...
import { useState, useEffect } from "react";

export default function AccountPage() {
  // ... existing state ...
  const [projects, setProjects] = useState<any[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [subscription, setSubscription] = useState<any>(null);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDescription, setNewProjectDescription] = useState("");

  useEffect(() => {
    // ... existing useEffect ...
    fetchProjects();
    fetchSubscription();
  }, [searchParams]);

  async function fetchProjects() {
    try {
      const res = await fetch("/api/projects");
      const data = await res.json();
      setProjects(data);
    } catch (err) {
      console.error("Failed to fetch projects:", err);
    } finally {
      setLoadingProjects(false);
    }
  }

  async function fetchSubscription() {
    try {
      const res = await fetch("/api/subscription");
      if (res.ok) {
        const data = await res.json();
        setSubscription(data);
      }
    } catch (err) {
      console.error("Failed to fetch subscription:", err);
    }
  }

  async function createProject() {
    if (!newProjectName.trim()) return;

    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newProjectName.trim(),
          description: newProjectDescription.trim(),
        }),
      });

      if (!res.ok) {
        const error = await res.json();
        if (error.upgrade) {
          alert("You've reached your project limit. Upgrade to Pro for unlimited projects!");
          // Show upgrade modal
          return;
        }
        throw new Error(error.error || "Failed to create project");
      }

      await fetchProjects();
      setShowNewProjectModal(false);
      setNewProjectName("");
      setNewProjectDescription("");
    } catch (err: any) {
      alert(err.message);
    }
  }

  async function deleteProject(projectId: string) {
    if (!confirm("Delete this project? All rules and assets will be removed.")) return;

    try {
      const res = await fetch(`/api/projects?id=${projectId}`, {
        method: "DELETE",
      });

      if (!res.ok) throw new Error("Failed to delete project");

      await fetchProjects();
    } catch (err) {
      console.error("Failed to delete project:", err);
    }
  }

  async function upgradeToP() {
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "pro" }),
      });

      const { url } = await res.json();
      window.location.href = url;
    } catch (err) {
      console.error("Checkout error:", err);
    }
  }

  return (
    <div className="p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        {/* ... existing header ... */}

        {/* Projects Section */}
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-vira-neutral-200 dark:border-white/5 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-black dark:text-white mb-1">
                Projects
              </h2>
              <p className="text-sm text-vira-neutral-500 dark:text-zinc-500">
                {subscription?.plan === "pro" ? "Unlimited projects" : `${projects.length}/1 projects used`}
              </p>
            </div>
            <button
              onClick={() => setShowNewProjectModal(true)}
              className="px-4 py-2 rounded-lg text-sm font-semibold
                bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
            >
              New project
            </button>
          </div>

          {loadingProjects ? (
            <div className="text-sm text-vira-neutral-500 dark:text-zinc-500">Loading...</div>
          ) : (
            <div className="space-y-2">
              {projects.map((project) => (
                <div
                  key={project._id}
                  className="flex items-center justify-between p-3 rounded-lg
                    bg-vira-neutral-50 dark:bg-zinc-800 border border-vira-neutral-200 dark:border-white/10"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-black dark:text-white">
                        {project.name}
                      </span>
                      {project.isDefault && (
                        <span className="px-2 py-0.5 rounded text-xs font-semibold
                          bg-vira-neutral-200 dark:bg-zinc-700 text-vira-neutral-600 dark:text-zinc-400">
                          Default
                        </span>
                      )}
                    </div>
                    {project.description && (
                      <p className="text-xs text-vira-neutral-500 dark:text-zinc-500 mt-0.5">
                        {project.description}
                      </p>
                    )}
                  </div>
                  {!project.isDefault && (
                    <button
                      onClick={() => deleteProject(project._id)}
                      className="text-xs font-semibold text-red-600 dark:text-red-400
                        hover:text-red-700 dark:hover:text-red-300 transition-colors"
                    >
                      Delete
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upgrade CTA (if on free plan) */}
        {subscription?.plan !== "pro" && (
          <div className="bg-gradient-to-r from-vira-primary-500 to-vira-primary-600 rounded-xl p-6 text-white">
            <h3 className="text-lg font-semibold mb-2">Upgrade to Pro</h3>
            <p className="text-sm opacity-90 mb-4">
              Unlock unlimited projects, GitHub integration, and premium features
            </p>
            <button
              onClick={upgradeToP}
              className="px-5 py-2.5 rounded-lg text-sm font-semibold
                bg-white text-vira-primary-600 hover:bg-vira-neutral-100 transition-colors"
            >
              Upgrade for $29/month
            </button>
          </div>
        )}

        {/* ... existing Figma section ... */}
      </div>

      {/* New Project Modal */}
      {showNewProjectModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowNewProjectModal(false)}>
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-lg w-full p-6 border border-vira-neutral-200 dark:border-white/10" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-h2 text-black dark:text-white mb-4">Create new project</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Project name
                </label>
                <input
                  type="text"
                  autoFocus
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  placeholder="e.g., Marketing Website"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Description (optional)
                </label>
                <textarea
                  value={newProjectDescription}
                  onChange={(e) => setNewProjectDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none resize-none"
                  rows={3}
                  placeholder="What is this project for?"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewProjectModal(false)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={createProject}
                  disabled={!newProjectName.trim()}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors
                    disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Create project
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}