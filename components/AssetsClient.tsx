"use client";

import { useState, useEffect } from "react";

interface Asset {
  _id: string;
  name: string;
  category: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  width?: number;
  height?: number;
  dominantColors?: string[];
  usageGuidelines?: string;
  createdAt: Date;
}

const CATEGORIES = ["Logos", "Icons", "Illustrations", "Photos", "Other"];

export default function AssetsClient() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedAssets, setSelectedAssets] = useState<Set<string>>(new Set());

  const [uploadForm, setUploadForm] = useState({
    name: "",
    category: "Logos",
    usageGuidelines: "",
    file: null as File | null,
  });

  useEffect(() => {
    fetchAssets();
    window.addEventListener("projectChanged", fetchAssets);
    return () => window.removeEventListener("projectChanged", fetchAssets);
  }, []);

  async function fetchAssets() {
    try {
      const projectId = localStorage.getItem("currentProjectId");
      if (!projectId) {
        setAssets([]);
        setLoading(false);
        return;
      }

      const res = await fetch(`/api/assets?projectId=${projectId}`);
      const data = await res.json();
      setAssets(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to fetch assets:", err);
      setAssets([]);
    } finally {
      setLoading(false);
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadForm.file) return;

    const projectId = localStorage.getItem("currentProjectId");
    if (!projectId) {
      alert("No project selected");
      return;
    }

    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", uploadForm.file);
      formData.append("name", uploadForm.name);
      formData.append("category", uploadForm.category);
      formData.append("usageGuidelines", uploadForm.usageGuidelines);
      formData.append("projectId", projectId);

      const res = await fetch("/api/assets", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Upload failed");
      }

      await fetchAssets();
      setShowUploadModal(false);
      setUploadForm({
        name: "",
        category: "Logos",
        usageGuidelines: "",
        file: null,
      });
    } catch (err: any) {
      alert(err.message);
      console.error("Upload error:", err);
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this asset? This action cannot be undone.")) return;

    const projectId = localStorage.getItem("currentProjectId");
    if (!projectId) return;

    try {
      const res = await fetch(`/api/assets?ids=${id}&projectId=${projectId}`, {
        method: "DELETE",
      });

      if (!res.ok) throw new Error("Delete failed");

      await fetchAssets();
      setSelectedAssets(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    } catch (err) {
      console.error("Failed to delete asset:", err);
    }
  }

  async function handleBulkDelete() {
    if (selectedAssets.size === 0) return;
    
    if (!confirm(`Delete ${selectedAssets.size} selected assets? This action cannot be undone.`)) return;
    
    const projectId = localStorage.getItem("currentProjectId");
    if (!projectId) return;

    try {
      const res = await fetch(`/api/assets?ids=${Array.from(selectedAssets).join(",")}&projectId=${projectId}`, {
        method: "DELETE",
      });

      if (!res.ok) throw new Error("Failed to bulk delete");

      await fetchAssets();
      setSelectedAssets(new Set());
    } catch (err) {
      console.error("Failed to bulk delete:", err);
      alert("Failed to delete assets");
    }
  }

  function toggleAssetSelection(id: string) {
    setSelectedAssets(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedAssets.size === filteredAssets.length && filteredAssets.length > 0) {
      setSelectedAssets(new Set());
    } else {
      setSelectedAssets(new Set(filteredAssets.map(a => a._id)));
    }
  }

  function formatFileSize(bytes: number): string {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  }

  const filteredAssets = activeCategory === "All"
    ? assets
    : assets.filter(a => a.category === activeCategory);

  const allSelected = filteredAssets.length > 0 && selectedAssets.size === filteredAssets.length;
  const someSelected = selectedAssets.size > 0 && selectedAssets.size < filteredAssets.length;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex items-center gap-3 text-vira-neutral-400 dark:text-zinc-500">
          <div className="w-5 h-5 border-2 border-vira-primary-500/30 border-t-vira-primary-500 rounded-full animate-spin" />
          <span className="text-sm">Loading assets...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      
      {/* Actions bar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setActiveCategory("All")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeCategory === "All"
                ? "bg-vira-primary-500 text-white"
                : "bg-vira-neutral-100 dark:bg-zinc-800 text-vira-neutral-600 dark:text-zinc-400 hover:bg-vira-neutral-200 dark:hover:bg-zinc-700"
            }`}
          >
            All ({assets.length})
          </button>
          {CATEGORIES.map((cat) => {
            const count = assets.filter(a => a.category === cat).length;
            if (count === 0) return null;
            return (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeCategory === cat
                    ? "bg-vira-primary-500 text-white"
                    : "bg-vira-neutral-100 dark:bg-zinc-800 text-vira-neutral-600 dark:text-zinc-400 hover:bg-vira-neutral-200 dark:hover:bg-zinc-700"
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        <button
          onClick={() => setShowUploadModal(true)}
          className="px-4 py-2 rounded-lg text-sm font-semibold
            bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
        >
          Upload asset
        </button>
      </div>

      {/* Bulk action bar */}
      {selectedAssets.size > 0 && (
        <div className="flex items-center justify-between px-4 py-3 bg-vira-primary-50 dark:bg-vira-primary-500/10 border border-vira-primary-200 dark:border-vira-primary-500/20 rounded-xl">
          <span className="text-sm font-semibold text-vira-primary-700 dark:text-vira-primary-400">
            {selectedAssets.size} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedAssets(new Set())}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold
                text-vira-neutral-700 dark:text-zinc-300 hover:bg-white/50 dark:hover:bg-white/5 transition-colors"
            >
              Clear selection
            </button>
            <button
              onClick={handleBulkDelete}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold
                bg-red-500 text-white hover:bg-red-600 transition-colors"
            >
              Delete {selectedAssets.size} asset{selectedAssets.size > 1 ? 's' : ''}
            </button>
          </div>
        </div>
      )}

      {/* Assets table */}
      {filteredAssets.length === 0 ? (
        <div className="text-center py-20 bg-vira-neutral-50 dark:bg-zinc-900 rounded-2xl border border-vira-neutral-100 dark:border-white/5">
          <p className="text-5xl mb-4 opacity-10">🖼️</p>
          <h3 className="text-lg font-semibold text-black dark:text-white mb-2">
            No assets yet
          </h3>
          <p className="text-sm text-vira-neutral-500 dark:text-zinc-500 mb-6">
            {activeCategory === "All"
              ? "Upload your first visual asset to get started"
              : `No assets in ${activeCategory} category`}
          </p>
          <button
            onClick={() => setShowUploadModal(true)}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold
              bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors"
          >
            Upload your first asset
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-vira-neutral-200 dark:border-white/5 overflow-hidden">
          <table className="w-full">
            <thead className="bg-vira-neutral-50 dark:bg-zinc-800 border-b border-vira-neutral-200 dark:border-white/5">
              <tr>
                <th className="px-4 py-3 text-left w-12">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someSelected;
                    }}
                    onChange={toggleSelectAll}
                    className="w-4 h-4 rounded border-vira-neutral-300 dark:border-zinc-600 text-vira-primary-500 focus:ring-2 focus:ring-vira-primary-500/20"
                  />
                </th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-vira-neutral-700 dark:text-zinc-300 w-20">Preview</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-vira-neutral-700 dark:text-zinc-300">Name</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-vira-neutral-700 dark:text-zinc-300">Category</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-vira-neutral-700 dark:text-zinc-300">Colors</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-vira-neutral-700 dark:text-zinc-300">Size</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-vira-neutral-700 dark:text-zinc-300 w-20">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-vira-neutral-100 dark:divide-white/5">
              {filteredAssets.map((asset) => (
                <tr key={asset._id} className="hover:bg-vira-neutral-50 dark:hover:bg-zinc-800/50 transition-colors">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selectedAssets.has(asset._id)}
                      onChange={() => toggleAssetSelection(asset._id)}
                      className="w-4 h-4 rounded border-vira-neutral-300 dark:border-zinc-600 text-vira-primary-500 focus:ring-2 focus:ring-vira-primary-500/20"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="w-12 h-12 rounded-lg border border-vira-neutral-200 dark:border-white/10 overflow-hidden bg-vira-neutral-50 dark:bg-zinc-800 flex items-center justify-center">
                      <img
                        src={asset.fileUrl}
                        alt={asset.name}
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm font-semibold text-black dark:text-white">
                    {asset.name}
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded text-xs font-semibold bg-vira-neutral-100 dark:bg-zinc-800 text-vira-neutral-600 dark:text-zinc-400">
                      {asset.category}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      {asset.dominantColors && asset.dominantColors.length > 0 ? (
                        asset.dominantColors.map((color, i) => (
                          <div
                            key={i}
                            className="w-6 h-6 rounded border border-vira-neutral-300 dark:border-white/20"
                            style={{ backgroundColor: color }}
                            title={color}
                          />
                        ))
                      ) : (
                        <span className="text-xs text-vira-neutral-400 dark:text-zinc-600">—</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-vira-neutral-600 dark:text-zinc-400">
                    {formatFileSize(asset.fileSize)}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleDelete(asset._id)}
                      className="text-xs font-semibold text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 transition-colors"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Upload modal */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setShowUploadModal(false)}>
          <div className="bg-white dark:bg-zinc-900 rounded-2xl max-w-lg w-full p-6 border border-vira-neutral-200 dark:border-white/10" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-h2 text-black dark:text-white mb-4">Upload asset</h2>
            <form onSubmit={handleUpload} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  File
                </label>
                <input
                  type="file"
                  required
                  accept="image/png,image/jpeg,image/jpg,image/svg+xml,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setUploadForm({ 
                        ...uploadForm, 
                        file,
                        name: uploadForm.name || file.name.replace(/\.[^/.]+$/, "")
                      });
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                />
                <p className="text-xs text-vira-neutral-500 dark:text-zinc-500 mt-1">
                  PNG, JPG, SVG, or WebP. Max 10MB.
                </p>
              </div>

              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Asset name
                </label>
                <input
                  type="text"
                  required
                  value={uploadForm.name}
                  onChange={(e) => setUploadForm({ ...uploadForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                  placeholder="e.g., Company Logo"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Category
                </label>
                <select
                  value={uploadForm.category}
                  onChange={(e) => setUploadForm({ ...uploadForm, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-black dark:text-white mb-1">
                  Usage guidelines (optional)
                </label>
                <textarea
                  value={uploadForm.usageGuidelines}
                  onChange={(e) => setUploadForm({ ...uploadForm, usageGuidelines: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-vira-neutral-200 dark:border-white/10
                    bg-white dark:bg-zinc-800 text-black dark:text-white text-sm
                    focus:border-vira-primary-500/50 focus:ring-2 focus:ring-vira-primary-500/20 outline-none resize-none"
                  rows={3}
                  placeholder="e.g., Always use on white background, minimum size 40px..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  disabled={uploading}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    text-vira-neutral-700 dark:text-zinc-300 hover:bg-vira-neutral-100 dark:hover:bg-zinc-800 transition-colors
                    disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading || !uploadForm.file}
                  className="px-4 py-2 rounded-lg text-sm font-semibold
                    bg-vira-primary-500 text-white hover:bg-vira-primary-600 transition-colors
                    disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {uploading ? "Uploading..." : "Upload asset"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}