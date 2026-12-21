'use client';

import { useEffect, useState } from "react";
import { Link } from "../Link";
import { AdminCard } from "./ui/AdminCard";
import { AdminButton } from "./ui/AdminButton";
import type { ProjectManifestEntry } from "../../data/types";
import { FolderGit2, Plus, Trash2, Eye, EyeOff, Edit3, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { cn } from "../ui/utils";

export const AdminScopedProjectsManager = () => {
  const [entries, setEntries] = useState<ProjectManifestEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [newTitle, setNewTitle] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newCategory, setNewCategory] = useState("wordpress");
  const [newKind, setNewKind] = useState<"client" | "plugin" | "app">("client");
  const [submitting, setSubmitting] = useState(false);

  const loadManifest = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/__admin/projects", { credentials: "same-origin" });
      if (res.ok) {
        const data = await res.json();
        setEntries(data.projects ?? []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadManifest();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const slug = (newSlug || newTitle)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    if (!slug || !newTitle.trim()) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/__admin/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          en: {
            id: slug,
            title: newTitle.trim(),
            description: "Project summary (edit in detail view)",
            fullDescription: "Detailed project overview.",
            challenges: "Key engineering challenges and solutions.",
            categoryIds: [newCategory],
            kind: newKind,
            status: "draft",
            techStack: [newCategory === "wordpress" ? "WordPress" : "TypeScript"],
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to create project");
        return;
      }
      setEntries((prev) => [data.manifestEntry, ...prev]);
      setNewTitle("");
      setNewSlug("");
      toast.success(`Created ${slug} (scoped slice)`);
    } finally {
      setSubmitting(false);
    }
  };

  const toggleStatus = async (entry: ProjectManifestEntry) => {
    const nextStatus = entry.status === "draft" ? "published" : "draft";
    // Optimistic UI update
    setEntries((prev) =>
      prev.map((item) => (item.slug === entry.slug ? { ...item, status: nextStatus } : item)),
    );

    const detailRes = await fetch(
      `/api/__admin/projects/${entry.primaryCategory}/${entry.slug}`,
      { credentials: "same-origin" },
    );
    if (!detailRes.ok) {
      toast.error("Failed to load project slice");
      loadManifest();
      return;
    }
    const { record } = await detailRes.json();
    const patchRes = await fetch(
      `/api/__admin/projects/${entry.primaryCategory}/${entry.slug}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...record,
          en: { ...record.en, status: nextStatus },
        }),
      },
    );
    if (!patchRes.ok) {
      toast.error("Failed to update status");
      loadManifest();
      return;
    }
    toast.success(`${entry.slug} marked as ${nextStatus}`);
  };

  const handleDelete = async (entry: ProjectManifestEntry) => {
    if (!confirm(`Delete "${entry.titleEn}"?`)) return;
    const prev = entries;
    setEntries((cur) => cur.filter((item) => item.slug !== entry.slug));

    const res = await fetch(
      `/api/__admin/projects/${entry.primaryCategory}/${entry.slug}`,
      { method: "DELETE" },
    );
    if (!res.ok) {
      setEntries(prev);
      toast.error("Failed to delete project");
      return;
    }
    toast.success(`Deleted ${entry.slug}`);
  };

  const categories = Array.from(new Set(entries.map((e) => e.primaryCategory)));
  const visible =
    categoryFilter === "all"
      ? entries
      : entries.filter((e) => e.primaryCategory === categoryFilter);

  return (
    <AdminCard
      title="Scoped Projects Manager (Manifest + Per-Item JSON)"
      description="Reads only manifest.json (~8 KB) and writes individual project slices with slug collision & schema validation."
      icon={<FolderGit2 className="w-6 h-6 text-blue-600" />}
      headerActions={
        <AdminButton type="button" variant="outline" size="sm" onClick={loadManifest} leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
          Refresh
        </AdminButton>
      }
    >
      <form onSubmit={handleCreate} className="mb-6 grid gap-3 sm:grid-cols-5">
        <input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Project title"
          required
          className="sm:col-span-2 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 px-3 py-2 text-sm"
        />
        <input
          value={newSlug}
          onChange={(e) => setNewSlug(e.target.value)}
          placeholder="slug (auto if empty)"
          className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 px-3 py-2 text-sm"
        />
        <select
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
          className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 px-3 py-2 text-sm"
        >
          <option value="wordpress">wordpress</option>
          <option value="frontend-react">frontend-react</option>
          <option value="frontend-vanilla">frontend-vanilla</option>
          <option value="backend-node">backend-node</option>
          <option value="backend-django">backend-django</option>
          <option value="mobile-flutter">mobile-flutter</option>
          <option value="systems-cshell">systems-cshell</option>
        </select>
        <div className="flex gap-2">
          <select
            value={newKind}
            onChange={(e) => setNewKind(e.target.value as "client" | "plugin" | "app")}
            className="w-full rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 px-2 py-2 text-sm"
          >
            <option value="client">client</option>
            <option value="plugin">plugin</option>
            <option value="app">app</option>
          </select>
          <AdminButton type="submit" isLoading={submitting} size="sm" leftIcon={<Plus className="w-4 h-4" />}>
            Add
          </AdminButton>
        </div>
      </form>

      <div className="mb-4 flex flex-wrap gap-2">
        {["all", ...categories].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={cn(
              "rounded-lg px-3 py-1 text-xs font-bold uppercase tracking-wider border transition",
              categoryFilter === cat
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-gray-200 dark:border-gray-800 text-muted-foreground",
            )}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-8 text-center text-sm text-muted-foreground">Loading manifest...</div>
      ) : (
        <div className="divide-y divide-gray-100 dark:divide-gray-800 max-h-96 overflow-y-auto">
          {visible.map((entry) => (
            <div key={entry.slug} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm">{entry.titleEn}</span>
                  <span className="rounded bg-gray-100 dark:bg-gray-800 px-2 py-0.5 text-[10px] font-mono">
                    {entry.primaryCategory}/{entry.slug}
                  </span>
                  <span className="rounded bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 px-2 py-0.5 text-[10px] font-bold uppercase">
                    {entry.kind}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleStatus(entry)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold",
                    entry.status === "published"
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
                      : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400",
                  )}
                >
                  {entry.status === "published" ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  {entry.status}
                </button>
                <Link
                  to={`/projects/${entry.primaryCategory}/${entry.slug}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-gray-200 dark:border-gray-800 px-2.5 py-1 text-xs font-bold hover:border-blue-500"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </Link>
                <button
                  type="button"
                  onClick={() => handleDelete(entry)}
                  className="inline-flex items-center rounded-lg border border-red-200 dark:border-red-900/40 p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                  aria-label={`Delete ${entry.titleEn}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </AdminCard>
  );
};
