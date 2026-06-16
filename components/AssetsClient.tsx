"use client";

import { useState, useEffect } from "react";
import { useProject } from "@/lib/context/ProjectContext";
import { Button, Chip, Spinner, Table } from "@/components/ui";
import type { Column } from "@/components/ui";
import { Icon } from "@/components/Icon";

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
  const { projectId } = useProject();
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
    if (projectId) fetchAssets();
    else { setAssets([]); setLoading(false); }
  }, [projectId]);

  async function fetchAssets() {
    try {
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

      const res = await fetch("/api/assets/upload", {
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

  function formatFileSize(bytes: number): string {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  }

  const filteredAssets = activeCategory === "All"
    ? assets
    : assets.filter(a => a.category === activeCategory);

  const columns: Column<Asset>[] = [
    {
      type: "custom", key: "preview", header: "Preview", width: "80px",
      render: (asset) => (
        <div style={{
          width: 48, height: 48, flexShrink: 0,
          borderRadius: "var(--radius-sm)",
          border: "1px solid var(--ui-border)",
          background: "var(--ui-fill-2)",
          overflow: "hidden",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <img src={asset.fileUrl} alt={asset.name}
            style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
        </div>
      ),
    },
    { type: "url",   key: "name",     header: "Name",     width: "1fr",   value: (a) => a.name },
    { type: "label", key: "category", header: "Category", width: "120px", value: (a) => a.category },
    {
      type: "custom", key: "colors", header: "Colors", width: "auto",
      render: (asset) =>
        asset.dominantColors && asset.dominantColors.length > 0 ? (
          <div style={{ display: "flex", gap: "var(--0-25)" }}>
            {asset.dominantColors.map((color, i) => (
              <div key={i} title={color} style={{
                width: 24, height: 24,
                borderRadius: "var(--radius-xs)",
                border: "1px solid var(--ui-border)",
                background: color,
              }} />
            ))}
          </div>
        ) : (
          <span style={{ color: "var(--ui-text-2)", fontSize: "var(--text-small)" }}>—</span>
        ),
    },
    {
      type: "custom", key: "size", header: "Size", width: "80px",
      render: (asset) => (
        <span style={{ color: "var(--ui-text-2)", fontSize: "var(--text-small)" }}>
          {formatFileSize(asset.fileSize)}
        </span>
      ),
    },
    {
      type: "custom", key: "actions", header: "", width: "80px", align: "right",
      render: (asset) => (
        <Button variant="text-danger" size="sm" onClick={() => handleDelete(asset._id)}>Delete</Button>
      ),
    },
  ];

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "var(--block-gap) 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--0-75)", color: "var(--ui-text-2)" }}>
          <Spinner size="sm" />
          <span style={{ fontSize: "var(--text-secondary)" }}>Loading assets…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      
      {/* Actions bar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Chip variant="filter" active={activeCategory === "All"} onClick={() => setActiveCategory("All")}>
            All ({assets.length})
          </Chip>
          {CATEGORIES.map((cat) => {
            const count = assets.filter(a => a.category === cat).length;
            if (count === 0) return null;
            return (
              <Chip key={cat} variant="filter" active={activeCategory === cat} onClick={() => setActiveCategory(cat)}>
                {cat} ({count})
              </Chip>
            );
          })}
        </div>

        <Button variant="primary" onClick={() => setShowUploadModal(true)}>Upload asset</Button>
      </div>

      {/* Bulk action bar */}
      {selectedAssets.size > 0 && (
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "var(--0-75) var(--1)",
          background: "color-mix(in srgb, var(--primary-500) 8%, transparent)",
          border: "1px solid color-mix(in srgb, var(--primary-500) 30%, transparent)",
          borderRadius: "var(--card-radius-list)",
        }}>
          <span style={{ fontSize: "var(--text-secondary)", fontWeight: 600, color: "var(--primary-500)" }}>
            {selectedAssets.size} selected
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--0-5)" }}>
            <Button variant="text" size="sm" onClick={() => setSelectedAssets(new Set())}>Clear selection</Button>
            <Button variant="destructive" size="sm" onClick={handleBulkDelete}>Delete {selectedAssets.size} asset{selectedAssets.size > 1 ? 's' : ''}</Button>
          </div>
        </div>
      )}

      {/* Assets table */}
      {filteredAssets.length === 0 && activeCategory === "All" ? (
        <div style={{
          textAlign: "center",
          padding: "var(--block-gap) var(--section-gap)",
          background: "var(--ui-fill-1)",
          border: "1px solid var(--ui-border)",
          borderRadius: "var(--card-radius-list)",
        }}>
          <p style={{ fontSize: 48, margin: "0 0 var(--0-75)", opacity: 0.1 }}>🖼️</p>
          <h3 style={{
            fontFamily: "var(--font-jakarta)", fontSize: "var(--text-section)",
            fontWeight: 600, color: "var(--ui-text-1)", margin: "0 0 var(--0-5)",
          }}>
            No assets yet
          </h3>
          <p style={{ fontSize: "var(--text-secondary)", color: "var(--ui-text-2)", margin: "0 0 var(--1-5)" }}>
            Upload your first visual asset to get started
          </p>
          <Button variant="primary" onClick={() => setShowUploadModal(true)}>Upload your first asset</Button>
        </div>
      ) : (
        <Table
          columns={columns}
          rows={filteredAssets}
          rowKey={(a) => a._id}
          showHeader
          selection={{ selectedKeys: selectedAssets, onChange: setSelectedAssets }}
          emptyState={{
            icon: <Icon name="image" size={24} style={{ color: "var(--ui-text-2)" }} />,
            headline: `No assets in ${activeCategory}`,
            subtext: "Try a different category or upload a new asset.",
          }}
        />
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
                <Button variant="text" disabled={uploading} onClick={() => setShowUploadModal(false)}>Cancel</Button>
                <Button variant="primary" loading={uploading} disabled={uploading || !uploadForm.file}>{uploading ? "Uploading..." : "Upload asset"}</Button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}