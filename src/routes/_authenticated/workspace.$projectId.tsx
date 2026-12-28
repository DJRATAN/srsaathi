import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import JSZip from "jszip";
import {
  Category,
  CATEGORY_META,
  CATEGORY_VALUES,
  deleteMediaItems,
  deleteProjectAndMedia,
  FOLDER_COLORS,
  type FolderColor,
  getSignedUrls,
  type ProjectFolder,
} from "@/lib/media";
import {
  ChevronLeft,
  ChevronRight,
  Share2,
  Sparkles,
  Star,
  Flame,
  Heart,
  X,
  Film,
  BookImage,
  Images,
  ArrowLeft,
  History,
  Download,
  LayoutGrid,
  Maximize2,
  RotateCcw,
  Check,
  Search,
  Trash2,
  Plus,
  Pencil,
  FolderPlus,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { HistoryPanel } from "@/components/workspace/HistoryPanel";
import { ShareDialog } from "@/components/workspace/ShareDialog";


export const Route = createFileRoute("/_authenticated/workspace/$projectId")({
  head: () => ({
    meta: [
      { title: "Selection — SRsaathi" },
      { name: "description", content: "Cull and categorize uploaded wedding photos with keyboard-fast precision." },
    ],
  }),
  component: Workspace,
});

type Asset = {
  id: string;
  file_name: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  category: Category | null;
  folder_id?: string | null;
  created_at: string;
};

type AssetWithUrl = Asset & { url: string | null };

const ICONS: Record<Category, React.ComponentType<{ className?: string }>> = {
  final: Star,
  must_edit: Flame,
  shortlist: Heart,
  reject: X,
  reel: Film,
  album: BookImage,
};

function Workspace() {
  const { projectId } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { role } = useAuth();
  const canManage = role === "super_admin" || role === "company_admin" || role === "staff";

  const [index, setIndex] = useState(0);
  const [filter, setFilter] = useState<string>("all");
  const [mediaTypeFilter, setMediaTypeFilter] = useState<"all" | "image" | "video">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"single" | "grid">("single");
  const [gridLimit, setGridLimit] = useState(36);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showShare, setShowShare] = useState(false);

  // Admin folder management state
  const [showNewFolderForm, setShowNewFolderForm] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderColor, setNewFolderColor] = useState<FolderColor>("sky");
  const [savingFolder, setSavingFolder] = useState(false);
  const [renamingKey, setRenamingKey] = useState<string | null>(null); // "cat:<cat>" or "folder:<id>"
  const [renameValue, setRenameValue] = useState("");


  const projectQuery = useQuery({
    queryKey: ["project", projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .select("id,name,client_name,shoot_date,target_photos_no,company_id")
        .eq("id", projectId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const folderLabelsQuery = useQuery({
    queryKey: ["project-folder-labels", projectId],
    queryFn: async (): Promise<Partial<Record<Category, string>>> => {
      const { data, error } = await (supabase as any)
        .from("projects")
        .select("folder_labels")
        .eq("id", projectId)
        .single();
      if (error || !data?.folder_labels) return {};
      return data.folder_labels as Partial<Record<Category, string>>;
    },
  });

  const customFoldersQuery = useQuery({
    queryKey: ["project-folders", projectId],
    queryFn: async (): Promise<ProjectFolder[]> => {
      const { data, error } = await (supabase as any)
        .from("project_folders")
        .select("id,project_id,name,color,sort_order")
        .eq("project_id", projectId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) return [];
      return (data ?? []) as ProjectFolder[];
    },
  });

  const folderAssignmentsQuery = useQuery({
    queryKey: ["media-folders-map", projectId],
    queryFn: async (): Promise<Record<string, string | null>> => {
      const map: Record<string, string | null> = {};
      const pageSize = 1000;
      let offset = 0;
      while (true) {
        const { data, error } = await (supabase as any)
          .from("media_assets")
          .select("id,folder_id")
          .eq("project_id", projectId)
          .range(offset, offset + pageSize - 1);
        if (error) return map;
        const rows = (data ?? []) as { id: string; folder_id: string | null }[];
        rows.forEach((r) => {
          map[r.id] = r.folder_id ?? null;
        });
        if (rows.length < pageSize) break;
        offset += pageSize;
      }
      return map;
    },
  });

  const mediaQuery = useQuery({
    queryKey: ["media", projectId],
    queryFn: async () => {
      const allAssets: Asset[] = [];
      const pageSize = 1000;
      let offset = 0;

      // Paginate past PostgREST's 1,000-row cap so 3,000+ image/video shoots load completely
      while (true) {
        const { data, error } = await supabase
          .from("media_assets")
          .select("id,file_name,storage_path,mime_type,size_bytes,category,created_at")
          .eq("project_id", projectId)
          .order("created_at", { ascending: true })
          .range(offset, offset + pageSize - 1);
        if (error) throw error;
        const batch = (data ?? []) as Asset[];
        allAssets.push(...batch);
        if (batch.length < pageSize) break;
        offset += pageSize;
      }

      const paths = allAssets.map((a) => a.storage_path);
      let signed = new Map<string, string>();
      let signError: string | null = null;
      if (paths.length > 0) {
        try {
          signed = await getSignedUrls(paths);
        } catch (err) {
          signError = err instanceof Error ? err.message : "Unable to load media files";
          console.error("Failed to sign media URLs:", err);
        }
      }
      if (signError && allAssets.length > 0 && signed.size === 0) {
        toast.error(`Media access error: ${signError}`);
      }
      return allAssets.map((a) => ({ ...a, url: signed.get(a.storage_path) ?? null }));
    },
  });

  const folderLabels = folderLabelsQuery.data ?? {};
  const customFolders = customFoldersQuery.data ?? [];
  const folderMap = folderAssignmentsQuery.data ?? {};

  const getCategoryLabel = (c: Category) => folderLabels[c]?.trim() || CATEGORY_META[c].label;

  const assets = useMemo<AssetWithUrl[]>(() => {
    const raw = (mediaQuery.data ?? []) as AssetWithUrl[];
    return raw.map((a) => ({
      ...a,
      folder_id: folderMap[a.id] ?? null,
    }));
  }, [mediaQuery.data, folderMap]);
  
  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assets.filter((a) => {
      if (filter === "unsorted" && (a.category || a.folder_id)) return false;
      if (filter === "sorted" && !a.category && !a.folder_id) return false;
      if (filter.startsWith("folder:")) {
        if (a.folder_id !== filter.slice(7)) return false;
      } else if (filter !== "all" && filter !== "unsorted" && filter !== "sorted" && a.category !== filter) {
        return false;
      }
      if (mediaTypeFilter === "video" && !a.mime_type?.startsWith("video/")) return false;
      if (mediaTypeFilter === "image" && a.mime_type?.startsWith("video/")) return false;
      if (q && !a.file_name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [assets, filter, mediaTypeFilter, searchQuery]);

  const current = filteredAssets[index];

  const counts = useMemo(() => {
    const c: Record<Category, number> = { final: 0, must_edit: 0, shortlist: 0, reject: 0, reel: 0, album: 0 };
    assets.forEach((a) => { if (a.category) c[a.category]++; });
    return c;
  }, [assets]);

  const customFolderCounts = useMemo(() => {
    const m: Record<string, number> = {};
    assets.forEach((a) => {
      if (a.folder_id) m[a.folder_id] = (m[a.folder_id] ?? 0) + 1;
    });
    return m;
  }, [assets]);

  const labeled = assets.filter((a) => a.category || a.folder_id).length;
  const progress = assets.length ? Math.round((labeled / assets.length) * 100) : 0;

  const setCategory = async (cat: Category | null) => {
    if (!current) return;
    const previousCat = current.category;
    const previousFolder = current.folder_id ?? null;
    qc.setQueryData<AssetWithUrl[]>(["media", projectId], (prev) =>
      (prev ?? []).map((a) => (a.id === current.id ? { ...a, category: cat } : a)),
    );
    if (cat === null) {
      qc.setQueryData<Record<string, string | null>>(["media-folders-map", projectId], (prev) => ({
        ...(prev ?? {}),
        [current.id]: null,
      }));
    }
    setIndex((i) => Math.min(i + 1, Math.max(filteredAssets.length - 1, 0)));

    const patch: Record<string, any> = { category: cat };
    if (cat === null) patch.folder_id = null;

    const { error } = await (supabase as any)
      .from("media_assets")
      .update(patch)
      .eq("id", current.id);
    if (error) {
      // Fallback if folder_id column isn't migrated yet
      if (cat === null && error.message?.includes("folder_id")) {
        const retry = await supabase.from("media_assets").update({ category: null }).eq("id", current.id);
        if (!retry.error) return;
      }
      qc.setQueryData<AssetWithUrl[]>(["media", projectId], (prev) =>
        (prev ?? []).map((a) => (a.id === current.id ? { ...a, category: previousCat } : a)),
      );
      if (cat === null) {
        qc.setQueryData<Record<string, string | null>>(["media-folders-map", projectId], (prev) => ({
          ...(prev ?? {}),
          [current.id]: previousFolder,
        }));
      }
      toast.error(error.message);
    }
  };

  const moveItemToFolder = async (folderId: string | null) => {
    if (!current) return;
    const prevFolder = current.folder_id ?? null;
    const nextFolder = prevFolder === folderId ? null : folderId;
    qc.setQueryData<Record<string, string | null>>(["media-folders-map", projectId], (prev) => ({
      ...(prev ?? {}),
      [current.id]: nextFolder,
    }));
    if (nextFolder) {
      setIndex((i) => Math.min(i + 1, Math.max(filteredAssets.length - 1, 0)));
    }

    const { error } = await (supabase as any)
      .from("media_assets")
      .update({ folder_id: nextFolder })
      .eq("id", current.id);
    if (error) {
      qc.setQueryData<Record<string, string | null>>(["media-folders-map", projectId], (prev) => ({
        ...(prev ?? {}),
        [current.id]: prevFolder,
      }));
      toast.error(error.message);
    }
  };

  const bulkSetCategory = async (cat: Category | null) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0 || bulkBusy) return;
    setBulkBusy(true);
    const snapshot = mediaQuery.data;
    const folderSnapshot = folderMap;
    qc.setQueryData<AssetWithUrl[]>(["media", projectId], (prev) =>
      (prev ?? []).map((a) => (selectedIds.has(a.id) ? { ...a, category: cat } : a)),
    );
    if (cat === null) {
      qc.setQueryData<Record<string, string | null>>(["media-folders-map", projectId], (prev) => {
        const nextMap = { ...(prev ?? {}) };
        ids.forEach((id) => { nextMap[id] = null; });
        return nextMap;
      });
    }
    try {
      const chunkSize = 200;
      const patch: Record<string, any> = { category: cat };
      if (cat === null) patch.folder_id = null;
      for (let i = 0; i < ids.length; i += chunkSize) {
        const chunk = ids.slice(i, i + chunkSize);
        const { error } = await (supabase as any)
          .from("media_assets")
          .update(patch)
          .in("id", chunk);
        if (error) {
          if (cat === null && error.message?.includes("folder_id")) {
            const retry = await supabase.from("media_assets").update({ category: null }).in("id", chunk);
            if (!retry.error) continue;
          }
          throw error;
        }
      }
      toast.success(
        cat
          ? `Moved ${ids.length} item${ids.length !== 1 ? "s" : ""} to ${getCategoryLabel(cat)}`
          : `Moved ${ids.length} item${ids.length !== 1 ? "s" : ""} back to Unsorted`,
      );
      setSelectedIds(new Set());
    } catch (err: unknown) {
      qc.setQueryData(["media", projectId], snapshot);
      qc.setQueryData(["media-folders-map", projectId], folderSnapshot);
      toast.error(err instanceof Error ? err.message : "Bulk update failed");
    } finally {
      setBulkBusy(false);
    }
  };

  const bulkMoveToFolder = async (folderId: string) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0 || bulkBusy) return;
    const folderObj = customFolders.find((f) => f.id === folderId);
    setBulkBusy(true);
    const snapshot = folderMap;
    qc.setQueryData<Record<string, string | null>>(["media-folders-map", projectId], (prev) => {
      const nextMap = { ...(prev ?? {}) };
      ids.forEach((id) => { nextMap[id] = folderId; });
      return nextMap;
    });
    try {
      const chunkSize = 200;
      for (let i = 0; i < ids.length; i += chunkSize) {
        const chunk = ids.slice(i, i + chunkSize);
        const { error } = await (supabase as any)
          .from("media_assets")
          .update({ folder_id: folderId })
          .in("id", chunk);
        if (error) throw error;
      }
      toast.success(`Moved ${ids.length} item${ids.length !== 1 ? "s" : ""} to ${folderObj?.name ?? "folder"}`);
      setSelectedIds(new Set());
    } catch (err: unknown) {
      qc.setQueryData(["media-folders-map", projectId], snapshot);
      toast.error(err instanceof Error ? err.message : "Bulk folder move failed");
    } finally {
      setBulkBusy(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !newFolderName.trim() || savingFolder) return;
    setSavingFolder(true);
    try {
      const { error } = await (supabase as any).from("project_folders").insert({
        project_id: projectId,
        company_id: projectQuery.data?.company_id ?? null,
        name: newFolderName.trim(),
        color: newFolderColor,
        sort_order: customFolders.length,
      });
      if (error) throw error;
      toast.success(`Folder "${newFolderName.trim()}" created`);
      setNewFolderName("");
      setShowNewFolderForm(false);
      qc.invalidateQueries({ queryKey: ["project-folders", projectId] });
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Failed to create folder (run the custom folders SQL migration in Supabase if not applied yet)."
      );
    } finally {
      setSavingFolder(false);
    }
  };

  const handleSaveRename = async () => {
    if (!canManage || !renamingKey || savingFolder) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenamingKey(null);
      return;
    }
    setSavingFolder(true);
    try {
      if (renamingKey.startsWith("cat:")) {
        const cat = renamingKey.slice(4) as Category;
        const nextLabels = { ...folderLabels, [cat]: trimmed };
        const { error } = await (supabase as any)
          .from("projects")
          .update({ folder_labels: nextLabels })
          .eq("id", projectId);
        if (error) throw error;
        qc.setQueryData(["project-folder-labels", projectId], nextLabels);
        toast.success(`Folder renamed to "${trimmed}"`);
      } else if (renamingKey.startsWith("folder:")) {
        const fid = renamingKey.slice(7);
        const { error } = await (supabase as any)
          .from("project_folders")
          .update({ name: trimmed })
          .eq("id", fid);
        if (error) throw error;
        qc.invalidateQueries({ queryKey: ["project-folders", projectId] });
        toast.success(`Folder renamed to "${trimmed}"`);
      }
      setRenamingKey(null);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to rename folder");
    } finally {
      setSavingFolder(false);
    }
  };

  const handleDeleteCustomFolder = async (folder: ProjectFolder) => {
    if (!canManage || savingFolder) return;
    if (!window.confirm(`Remove folder "${folder.name}"? Photos inside will stay in the project.`)) {
      return;
    }
    setSavingFolder(true);
    try {
      const { error } = await (supabase as any)
        .from("project_folders")
        .delete()
        .eq("id", folder.id);
      if (error) throw error;
      if (filter === `folder:${folder.id}`) setFilter("all");
      qc.invalidateQueries({ queryKey: ["project-folders", projectId] });
      qc.invalidateQueries({ queryKey: ["media-folders-map", projectId] });
      toast.success(`Folder "${folder.name}" removed`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete folder");
    } finally {
      setSavingFolder(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const nextSet = new Set(prev);
      if (nextSet.has(id)) nextSet.delete(id);
      else nextSet.add(id);
      return nextSet;
    });
  };

  const removeMediaList = async (itemsToDelete: Asset[], label: string) => {
    if (itemsToDelete.length === 0 || bulkBusy) return;
    if (!window.confirm(`Permanently remove ${itemsToDelete.length} ${label}? This cannot be undone.`)) {
      return;
    }
    setBulkBusy(true);
    const deleteIdSet = new Set(itemsToDelete.map((i) => i.id));
    const snapshot = assets;
    qc.setQueryData<Asset[]>(["media", projectId], (prev) =>
      (prev ?? []).filter((a) => !deleteIdSet.has(a.id)),
    );
    try {
      await deleteMediaItems(itemsToDelete);
      setSelectedIds((prev) => {
        const nextSet = new Set(prev);
        deleteIdSet.forEach((id) => nextSet.delete(id));
        return nextSet;
      });
      toast.success(`Removed ${itemsToDelete.length} item${itemsToDelete.length !== 1 ? "s" : ""}`);
      qc.invalidateQueries({ queryKey: ["projects-dashboard"] });
    } catch (err: unknown) {
      qc.setQueryData(["media", projectId], snapshot);
      toast.error(err instanceof Error ? err.message : "Failed to remove items");
    } finally {
      setBulkBusy(false);
    }
  };

  const removeProjectFolder = async () => {
    if (bulkBusy) return;
    if (!window.confirm(`Permanently delete project "${projectQuery.data?.name ?? ""}" and ALL ${assets.length} photos/videos?`)) {
      return;
    }
    setBulkBusy(true);
    try {
      await deleteProjectAndMedia(projectId);
      toast.success("Project / folder removed");
      qc.invalidateQueries({ queryKey: ["projects-dashboard"] });
      qc.invalidateQueries({ queryKey: ["projects"] });
      navigate({ to: "/projects" });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to remove project");
      setBulkBusy(false);
    }
  };

  const next = () => setIndex((i) => Math.min(i + 1, Math.max(filteredAssets.length - 1, 0)));
  const prev = () => setIndex((i) => Math.max(i - 1, 0));

  const handleDownloadAll = async () => {
    if (assets.length === 0 || isDownloading) return;
    
    setIsDownloading(true);
    const toastId = toast.loading("Preparing your download...");
    
    try {
      const zip = new JSZip();
      
      // We'll download in small batches to avoid overwhelming the browser
      const batchSize = 5;
      for (let i = 0; i < assets.length; i += batchSize) {
        const batch = assets.slice(i, i + batchSize);
        toast.loading(`Downloading files (${i + 1} to ${Math.min(i + batchSize, assets.length)} of ${assets.length})...`, { id: toastId });
        
        await Promise.all(batch.map(async (asset) => {
          try {
            const { data, error } = await supabase.storage
              .from("media")
              .download(asset.storage_path);
            
            if (error) throw error;
            if (!data) return;

            const customName = asset.folder_id
              ? customFolders.find((f) => f.id === asset.folder_id)?.name
              : null;
            const folderName = customName || (asset.category ? getCategoryLabel(asset.category) : "Unsorted");
            zip.file(`${folderName}/${asset.file_name}`, data);
          } catch (err) {
            console.error(`Failed to download ${asset.file_name}:`, err);
            toast.error(`Failed to download ${asset.file_name}`, { id: toastId });
          }
        }));
      }

      toast.loading("Generating ZIP file (this may take a moment)...", { id: toastId });
      const content = await zip.generateAsync({ type: "blob" }, (metadata) => {
        if (metadata.percent) {
          toast.loading(`Compressing: ${Math.round(metadata.percent)}%`, { id: toastId });
        }
      });

      const url = window.URL.createObjectURL(content);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${projectQuery.data?.name || "project"}-selection.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      
      toast.success("Download complete!", { id: toastId });
    } catch (error: any) {
      console.error("Download failed:", error);
      toast.error(`Download failed: ${error.message}`, { id: toastId });
    } finally {
      setIsDownloading(false);
    }
  };

  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (viewMode !== "single") return;
    if (e.key === "ArrowRight") { e.preventDefault(); next(); return; }
    if (e.key === "ArrowLeft") { e.preventDefault(); prev(); return; }
    if (e.key === "0") { e.preventDefault(); setCategory(null); return; }
    const cat = CATEGORY_VALUES.find((c) => CATEGORY_META[c].shortKey === e.key);
    if (cat) { e.preventDefault(); setCategory(cat); }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Prefetch next 3 and previous 1 photos in Single view for instant zero-lag culling
  useEffect(() => {
    if (viewMode !== "single" || filteredAssets.length === 0) return;
    const targets = [index + 1, index + 2, index + 3, index - 1]
      .filter((i) => i >= 0 && i < filteredAssets.length)
      .map((i) => filteredAssets[i])
      .filter((a) => a && a.url && !a.mime_type?.startsWith("video/"));

    targets.forEach((a) => {
      const img = new Image();
      img.decoding = "async";
      img.src = a.url!;
    });
  }, [viewMode, index, filteredAssets]);

  // Clamp index and reset grid pagination when filter changes
  useEffect(() => {
    if (index >= filteredAssets.length) {
      setIndex(Math.max(filteredAssets.length - 1, 0));
    }
  }, [filteredAssets.length, index]);

  useEffect(() => {
    setGridLimit(36);
    setSelectedIds(new Set());
  }, [filter, mediaTypeFilter, searchQuery]);

  if (projectQuery.isLoading || mediaQuery.isLoading) {
    return (
      <div className="h-full flex items-center justify-center text-muted-foreground">
        <Sparkles className="size-5 animate-pulse text-accent" />
      </div>
    );
  }

  if (!projectQuery.data) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-4 text-center px-6">
        <p className="text-muted-foreground">
          {projectQuery.isError
            ? (projectQuery.error as Error)?.message || "Unable to open this project."
            : "Project not found."}
        </p>
        <Link to="/projects" className="text-accent text-sm font-medium hover:underline">
          Back to Projects
        </Link>
      </div>
    );
  }

  if (mediaQuery.isError) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-4 text-center px-6">
        <p className="text-destructive text-sm">
          {(mediaQuery.error as Error)?.message || "Failed to load project media."}
        </p>
        <button
          type="button"
          onClick={() => mediaQuery.refetch()}
          className="px-4 py-2 rounded-lg bg-accent text-accent-foreground text-xs font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }

  const project = projectQuery.data;
  const filmStart = Math.max(0, index - 8);
  const filmEnd = Math.min(filteredAssets.length, index + 9);
  const visibleFilmstrip = filteredAssets.slice(filmStart, filmEnd);
  const visibleGridAssets = filteredAssets.slice(0, gridLimit);

  return (
    <div className="darkroom flex h-full bg-[#160A12] text-[#FAF7F5]">
      <ShareDialog projectId={projectId} open={showShare} onClose={() => setShowShare(false)} />

      {/* Secondary Folder Rail */}
      <aside className="w-36 sm:w-56 shrink-0 border-r border-[#4B2639] bg-[#250A19] flex flex-col text-[#FAF7F5]">
        <div className="p-4 border-b border-border">
          <button
            onClick={() => navigate({ to: "/projects" })}
            className="text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground inline-flex items-center gap-1 mb-2.5 font-semibold transition-colors"
          >
            <ArrowLeft className="size-3" /> All projects
          </button>
          <h2 className="font-serif italic text-xl text-foreground leading-tight truncate">{project.name}</h2>
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground mt-1 font-medium truncate">
            {project.client_name ?? "Wedding selection"}
            {project.shoot_date && ` · ${new Date(project.shoot_date.replace(/-/g, "/")).toLocaleDateString()}`}
          </p>
          {project.target_photos_no && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-accent/15 border border-accent/30 text-rose-200 text-[10px] font-bold uppercase tracking-wider">
              Target: {project.target_photos_no} Photos
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-5">
          <div>
            <div className="flex items-center justify-between px-2 mb-2">
              <h3 className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                Folders
              </h3>
              {canManage && (
                <button
                  type="button"
                  onClick={() => setShowNewFolderForm((v) => !v)}
                  className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-accent hover:text-rose-300 transition"
                  title="Create a custom folder"
                >
                  <Plus className="size-3" /> New
                </button>
              )}
            </div>

            {canManage && showNewFolderForm && (
              <form
                onSubmit={handleCreateFolder}
                className="mb-2.5 p-2.5 rounded-xl bg-background/80 border border-border space-y-2"
              >
                <input
                  type="text"
                  autoFocus
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Folder name (e.g. Haldi)..."
                  className="w-full bg-panel border border-border rounded-lg px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-accent"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {(Object.keys(FOLDER_COLORS) as FolderColor[]).map((ck) => (
                      <button
                        key={ck}
                        type="button"
                        onClick={() => setNewFolderColor(ck)}
                        className={`size-3.5 rounded-full ${FOLDER_COLORS[ck].dot} transition ${
                          newFolderColor === ck ? "ring-2 ring-white ring-offset-1 ring-offset-background scale-110" : "opacity-60 hover:opacity-100"
                        }`}
                        title={FOLDER_COLORS[ck].label}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowNewFolderForm(false)}
                      className="px-2 py-1 rounded text-[10px] text-muted-foreground hover:text-foreground"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingFolder || !newFolderName.trim()}
                      className="px-2.5 py-1 rounded bg-accent text-accent-foreground text-[10px] font-bold disabled:opacity-50"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="space-y-0.5">
              <Folder 
                name="All" 
                count={assets.length} 
                active={filter === "all"} 
                onClick={() => setFilter("all")}
              />
              <PermissionGuard allowedRoles={["super_admin", "company_admin", "staff", "client"]}>
                <Folder 
                  name="Unsorted" 
                  count={assets.length - labeled} 
                  active={filter === "unsorted"}
                  onClick={() => setFilter("unsorted")}
                  muted 
                />
                <Folder 
                  name="Sorted" 
                  count={labeled} 
                  active={filter === "sorted"}
                  onClick={() => setFilter("sorted")}
                  dot="bg-emerald-400"
                  accent="text-emerald-300"
                />
              </PermissionGuard>
              {CATEGORY_VALUES.map((c) => {
                const key = `cat:${c}`;
                const displayName = getCategoryLabel(c);
                const folderNode = renamingKey === key ? (
                  <div key={c} className="flex items-center gap-1 px-1.5 py-1 bg-background border border-accent rounded-lg">
                    <input
                      type="text"
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveRename();
                        if (e.key === "Escape") setRenamingKey(null);
                      }}
                      className="flex-1 min-w-0 bg-transparent text-xs text-foreground outline-none px-1"
                    />
                    <button type="button" onClick={handleSaveRename} className="p-1 text-emerald-400 hover:bg-emerald-500/10 rounded">
                      <Check className="size-3" />
                    </button>
                    <button type="button" onClick={() => setRenamingKey(null)} className="p-1 text-muted-foreground hover:text-foreground rounded">
                      <X className="size-3" />
                    </button>
                  </div>
                ) : (
                  <Folder 
                    key={c} 
                    name={displayName} 
                    count={counts[c]} 
                    active={filter === c}
                    onClick={() => setFilter(c)}
                    dot={CATEGORY_META[c].dot}
                    accent={CATEGORY_META[c].cls.split(" ").find((s) => s.startsWith("text-"))}
                    onRename={canManage ? () => {
                      setRenamingKey(key);
                      setRenameValue(displayName);
                    } : undefined}
                  />
                );
                
                if (c === "reject") {
                  return (
                    <PermissionGuard key={c} allowedRoles={["super_admin", "company_admin", "staff", "client"]}>
                      {folderNode}
                    </PermissionGuard>
                  );
                }
                return folderNode;
              })}

              {customFolders.length > 0 && (
                <div className="pt-2 mt-2 border-t border-border/60 space-y-0.5">
                  <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground/70 px-2 pb-1">
                    Custom Folders
                  </p>
                  {customFolders.map((f) => {
                    const colorMeta = FOLDER_COLORS[f.color as FolderColor] ?? FOLDER_COLORS.sky;
                    const key = `folder:${f.id}`;
                    if (renamingKey === key) {
                      return (
                        <div key={f.id} className="flex items-center gap-1 px-1.5 py-1 bg-background border border-accent rounded-lg">
                          <input
                            type="text"
                            autoFocus
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleSaveRename();
                              if (e.key === "Escape") setRenamingKey(null);
                            }}
                            className="flex-1 min-w-0 bg-transparent text-xs text-foreground outline-none px-1"
                          />
                          <button type="button" onClick={handleSaveRename} className="p-1 text-emerald-400 hover:bg-emerald-500/10 rounded">
                            <Check className="size-3" />
                          </button>
                          <button type="button" onClick={() => setRenamingKey(null)} className="p-1 text-muted-foreground hover:text-foreground rounded">
                            <X className="size-3" />
                          </button>
                        </div>
                      );
                    }
                    return (
                      <Folder
                        key={f.id}
                        name={f.name}
                        count={customFolderCounts[f.id] ?? 0}
                        active={filter === key}
                        onClick={() => setFilter(key)}
                        dot={colorMeta.dot}
                        accent={colorMeta.text}
                        onRename={canManage ? () => {
                          setRenamingKey(key);
                          setRenameValue(f.name);
                        } : undefined}
                        onDelete={canManage ? () => handleDeleteCustomFolder(f) : undefined}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest px-2 mb-2">
              Media Type
            </h3>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-background/60 border border-border">
              {([
                { id: "all", label: "All" },
                { id: "image", label: "Photos" },
                { id: "video", label: "Videos" },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setMediaTypeFilter(t.id)}
                  className={`py-1 rounded-md text-[11px] font-semibold transition ${
                    mediaTypeFilter === t.id
                      ? "bg-accent text-accent-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

          <div className="p-3 space-y-2 border-t border-border bg-background/40">
            <PermissionGuard allowedRoles={["super_admin", "company_admin", "staff"]}>
              <button
                onClick={handleDownloadAll}
                disabled={isDownloading || assets.length === 0}
                className="w-full flex items-center justify-center gap-2 bg-panel-elevated border border-border text-foreground py-2 rounded-lg text-xs font-semibold hover:bg-white/10 transition disabled:opacity-50"
              >
                <Sparkles className={`size-3.5 text-gold ${isDownloading ? "animate-spin" : ""}`} />
                {isDownloading ? "Zipping..." : "Download as ZIP All"}
              </button>
              <Link
                to="/upload"
                search={{ projectId } as any}
                className="block w-full text-center bg-accent text-accent-foreground py-2 rounded-lg text-xs font-semibold hover:opacity-90 transition"
              >
                Add more files
              </Link>
            </PermissionGuard>
          </div>
      </aside>

      {/* Darkroom Plum Stage */}
      <section className="flex-1 min-w-0 flex flex-col bg-[#160A12] relative">
        <header className="min-h-12 border-b border-[#4B2639] flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 bg-[#250A19]/90 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="inline-flex p-0.5 rounded-lg border border-border bg-background/70 shrink-0">
              <button
                onClick={() => setViewMode("single")}
                title="Single photo/video view"
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition ${
                  viewMode === "single" ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Maximize2 className="size-3" /> Single
              </button>
              <button
                onClick={() => setViewMode("grid")}
                title="Grid / Contact sheet view for fast bulk sorting"
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition ${
                  viewMode === "grid" ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <LayoutGrid className="size-3" /> Grid
              </button>
            </div>

            <div className="relative hidden sm:block w-36 lg:w-44 shrink-0">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter filename…"
                className="w-full bg-background/70 border border-border rounded-md pl-7 pr-2 py-1 text-[11px] text-foreground placeholder:text-muted-foreground/60 outline-none focus:border-accent"
              />
            </div>

            {viewMode === "single" && (
              <div className="hidden xl:flex items-center gap-2 min-w-0">
                <span className="text-xs font-mono text-foreground/80 truncate max-w-[160px]">
                  {current?.file_name ?? "—"}
                </span>
                {current?.size_bytes && (
                  <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                    {(current.size_bytes / (1024 * 1024)).toFixed(1)} MB
                  </span>
                )}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {viewMode === "single" && current?.category && (
              <div className={`hidden md:flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] uppercase tracking-wider font-bold ${CATEGORY_META[current.category].cls}`}>
                <span className={`size-1.5 rounded-full ${CATEGORY_META[current.category].dot}`} />
                {getCategoryLabel(current.category)}
              </div>
            )}
            {viewMode === "single" && current?.folder_id && (() => {
              const f = customFolders.find((cf) => cf.id === current.folder_id);
              if (!f) return null;
              const colorMeta = FOLDER_COLORS[f.color as FolderColor] ?? FOLDER_COLORS.sky;
              return (
                <div className={`hidden md:flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] uppercase tracking-wider font-bold ${colorMeta.cls}`}>
                  <span className={`size-1.5 rounded-full ${colorMeta.dot}`} />
                  {f.name}
                </div>
              );
            })()}
            <span className="text-[11px] font-mono text-muted-foreground px-1.5">
              {viewMode === "single"
                ? `${filteredAssets.length === 0 ? 0 : index + 1}/${filteredAssets.length}`
                : `${filteredAssets.length} items`}
            </span>
            <Link
              to="/export/$projectId"
              params={{ projectId }}
              className="px-2.5 py-1 border border-border bg-background/50 rounded-md text-[11px] font-medium hover:bg-panel-elevated inline-flex items-center gap-1.5 transition"
            >
              <Download className="size-3" /> Export
            </Link>
            <button
              onClick={() => setShowHistory((v) => !v)}
              className={`px-2.5 py-1 border rounded-md text-[11px] font-medium inline-flex items-center gap-1.5 transition ${showHistory ? "border-accent text-rose-200 bg-accent/15" : "border-border bg-background/50 hover:bg-panel-elevated"}`}
            >
              <History className="size-3" /> History
            </button>
            <PermissionGuard allowedRoles={["super_admin", "company_admin", "staff"]}>
              <button
                onClick={() => setShowShare(true)}
                className="px-2.5 py-1 border border-border bg-background/50 rounded-md text-[11px] font-medium hover:bg-panel-elevated inline-flex items-center gap-1.5 transition"
              >
                <Share2 className="size-3" /> Share
              </button>
            </PermissionGuard>
            <PermissionGuard allowedRoles={["super_admin", "company_admin", "staff"]}>
              {viewMode === "single" && current && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => removeMediaList([current], "file")}
                  title="Remove current file"
                  className="px-2 py-1 border border-red-500/30 text-red-300 rounded-md text-[11px] font-medium hover:bg-red-500/15 inline-flex items-center gap-1 disabled:opacity-50 transition"
                >
                  <Trash2 className="size-3" />
                  <span className="hidden 2xl:inline">File</span>
                </button>
              )}
              {filteredAssets.length > 0 && (
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    removeMediaList(
                      filteredAssets,
                      filter === "all"
                        ? "project file(s)"
                        : filter.startsWith("folder:")
                        ? `${customFolders.find((f) => f.id === filter.slice(7))?.name ?? "Folder"} file(s)`
                        : `${filter === "unsorted" ? "Unsorted" : filter === "sorted" ? "Sorted" : getCategoryLabel(filter as Category)} file(s)`,
                    )
                  }
                  title={filter === "all" ? `Remove all ${filteredAssets.length} files` : `Empty folder (${filteredAssets.length})`}
                  className="px-2 py-1 border border-red-500/30 text-red-300 rounded-md text-[11px] font-medium hover:bg-red-500/15 inline-flex items-center gap-1 disabled:opacity-50 transition"
                >
                  <Trash2 className="size-3" />
                  {filter === "all" ? `Clear (${filteredAssets.length})` : `Empty (${filteredAssets.length})`}
                </button>
              )}
              <button
                type="button"
                disabled={bulkBusy}
                onClick={removeProjectFolder}
                title="Delete entire project folder"
                className="px-2 py-1 border border-red-500/40 bg-red-500/12 text-red-300 rounded-md text-[11px] font-semibold hover:bg-red-500/20 inline-flex items-center gap-1 disabled:opacity-50 transition"
              >
                <Trash2 className="size-3" /> Delete Shoot
              </button>
            </PermissionGuard>
          </div>
        </header>


        {/* Preview or Grid */}
        {viewMode === "grid" ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {filteredAssets.length === 0 ? (
              <div className="h-full flex items-center justify-center">
                <div className="text-center max-w-md">
                  <Images className="size-10 text-muted-foreground/40 mx-auto" />
                  <h3 className="font-serif italic text-2xl mt-4">No media matches</h3>
                  <p className="text-sm text-muted-foreground mt-2">
                    Upload raw photos and videos or clear filters to start sorting.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 bg-panel border border-border rounded-xl px-4 py-2.5">
                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-semibold text-foreground">
                      {selectedIds.size} selected
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedIds(new Set(visibleGridAssets.map((a) => a.id)))}
                      className="text-accent hover:underline font-medium"
                    >
                      Select visible ({visibleGridAssets.length})
                    </button>
                    {selectedIds.size > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedIds(new Set())}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  {selectedIds.size > 0 && (
                    <PermissionGuard allowedRoles={["super_admin", "company_admin", "staff", "client"]}>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground mr-1">
                          Move to:
                        </span>
                        {CATEGORY_VALUES.map((c) => (
                          <button
                            key={c}
                            disabled={bulkBusy}
                            onClick={() => bulkSetCategory(c)}
                            className={`px-2.5 py-1 rounded-md border text-[11px] font-bold transition ${CATEGORY_META[c].cls}`}
                          >
                            {getCategoryLabel(c)}
                          </button>
                        ))}
                        {customFolders.map((f) => {
                          const colorMeta = FOLDER_COLORS[f.color as FolderColor] ?? FOLDER_COLORS.sky;
                          return (
                            <button
                              key={f.id}
                              disabled={bulkBusy}
                              onClick={() => bulkMoveToFolder(f.id)}
                              className={`px-2.5 py-1 rounded-md border text-[11px] font-bold inline-flex items-center gap-1.5 transition ${colorMeta.cls}`}
                            >
                              <span className={`size-1.5 rounded-full ${colorMeta.dot}`} />
                              {f.name}
                            </button>
                          );
                        })}
                        <button
                          disabled={bulkBusy}
                          onClick={() => bulkSetCategory(null)}
                          className="px-2.5 py-1 rounded-md border border-border bg-background text-[11px] font-semibold text-muted-foreground hover:text-foreground"
                        >
                          Unsorted
                        </button>
                        <PermissionGuard allowedRoles={["super_admin", "company_admin", "staff"]}>
                          <button
                            type="button"
                            disabled={bulkBusy}
                            onClick={() =>
                              removeMediaList(
                                assets.filter((a) => selectedIds.has(a.id)),
                                "selected item(s)",
                              )
                            }
                            className="px-2.5 py-1 rounded-md border border-destructive/40 bg-destructive/10 text-destructive text-[11px] font-bold hover:bg-destructive/20 inline-flex items-center gap-1"
                          >
                            <Trash2 className="size-3" /> Delete ({selectedIds.size})
                          </button>
                        </PermissionGuard>
                      </div>
                    </PermissionGuard>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                  {visibleGridAssets.map((a, idx) => {
                    const url = (a as Asset & { url: string | null }).url;
                    const meta = a.category ? CATEGORY_META[a.category] : null;
                    const isChecked = selectedIds.has(a.id);
                    const isVideo = a.mime_type?.startsWith("video/");

                    return (
                      <div
                        key={a.id}
                        className={`group relative rounded-xl overflow-hidden border bg-panel transition [content-visibility:auto] [contain-intrinsic-size:200px_190px] ${
                          isChecked ? "border-accent ring-2 ring-accent/40" : "border-border hover:border-accent/40"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSelect(a.id)}
                          aria-label={`Select ${a.file_name}`}
                          className={`absolute top-2 left-2 z-10 size-6 rounded-md border flex items-center justify-center transition ${
                            isChecked
                              ? "bg-accent border-accent text-accent-foreground"
                              : "bg-black/50 border-white/30 text-transparent group-hover:text-white/70"
                          }`}
                        >
                          <Check className="size-3.5" />
                        </button>
                        <PermissionGuard allowedRoles={["super_admin", "company_admin", "staff"]}>
                          <button
                            type="button"
                            disabled={bulkBusy}
                            onClick={(e) => {
                              e.stopPropagation();
                              removeMediaList([a], "file");
                            }}
                            title={`Remove ${a.file_name}`}
                            className="absolute top-2 right-2 z-10 size-6 rounded-md bg-black/60 text-white/80 hover:bg-red-500 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </PermissionGuard>

                        <button
                          type="button"
                          onClick={() => {
                            setIndex(idx);
                            setViewMode("single");
                          }}
                          className="block w-full aspect-[4/3] bg-panel-elevated overflow-hidden"
                        >
                          {isVideo ? (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-muted-foreground">
                              <Film className="size-6" />
                              <span className="text-[10px] uppercase tracking-widest">Video</span>
                            </div>
                          ) : url ? (
                            <img
                              src={url}
                              alt={a.file_name}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                              <Sparkles className="size-4 animate-pulse" />
                            </div>
                          )}
                        </button>

                        <div className="px-2.5 py-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono text-muted-foreground truncate">
                            {a.file_name}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {a.folder_id && (() => {
                              const f = customFolders.find((cf) => cf.id === a.folder_id);
                              if (!f) return null;
                              const colorMeta = FOLDER_COLORS[f.color as FolderColor] ?? FOLDER_COLORS.sky;
                              return <span className={`size-2 rounded-full ${colorMeta.dot}`} title={f.name} />;
                            })()}
                            {meta && (
                              <span className={`size-2 rounded-full ${meta.dot}`} title={getCategoryLabel(a.category!)} />
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {filteredAssets.length > visibleGridAssets.length && (
                  <div className="pt-2 pb-4 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setGridLimit((n) => n + 36)}
                      className="px-5 py-2.5 rounded-xl border border-border bg-panel hover:bg-panel-elevated text-xs font-semibold transition"
                    >
                      Load more ({filteredAssets.length - visibleGridAssets.length} remaining)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="flex-1 p-6 flex items-center justify-center overflow-hidden relative">
            {filteredAssets.length === 0 ? (
              <div className="text-center max-w-md">
                <Images className="size-10 text-muted-foreground/40 mx-auto" />
                <h3 className="font-serif italic text-2xl mt-4">No media yet</h3>
                <p className="text-sm text-muted-foreground mt-2">
                  Upload raw photos and videos to start sorting.
                </p>
                <Link
                  to="/upload"
                  className="mt-5 inline-block px-5 py-2.5 bg-accent text-accent-foreground text-sm font-medium rounded-lg shadow-glow-accent"
                >
                  Upload media
                </Link>
              </div>
            ) : (
              <>
                <button
                  onClick={prev}
                  className="absolute left-4 top-1/2 -translate-y-1/2 size-11 rounded-full bg-panel/80 backdrop-blur-md border border-border flex items-center justify-center hover:bg-panel transition z-10"
                  aria-label="Previous"
                >
                  <ChevronLeft className="size-5" />
                </button>
                <button
                  onClick={next}
                  className="absolute right-4 top-1/2 -translate-y-1/2 size-11 rounded-full bg-panel/80 backdrop-blur-md border border-border flex items-center justify-center hover:bg-panel transition z-10"
                  aria-label="Next"
                >
                  <ChevronRight className="size-5" />
                </button>
                <Preview asset={current as (Asset & { url: string | null }) | undefined} />
              </>
            )}
          </div>
        )}

        {/* Action bar (Single view) */}
        {viewMode === "single" && filteredAssets.length > 0 && (
          <div className="border-t border-border bg-panel/90 backdrop-blur-md">
            <PermissionGuard 
              allowedRoles={["super_admin", "company_admin", "staff", "client"]}
              fallback={null}
            >
              <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                <div className="hidden 2xl:flex items-center gap-1.5 shrink-0">
                  <kbd className="bg-background border border-border px-1.5 py-0.5 rounded text-[10px] font-mono text-muted-foreground">←</kbd>
                  <kbd className="bg-background border border-border px-1.5 py-0.5 rounded text-[10px] font-mono text-muted-foreground">→</kbd>
                </div>

                <div className="flex-1 flex flex-col items-center gap-2">
                  <div className="flex items-center justify-center gap-1.5 flex-wrap">
                    {CATEGORY_VALUES.map((c) => {
                      const meta = CATEGORY_META[c];
                      const Icon = ICONS[c];
                      const active = current?.category === c;
                      return (
                        <button
                          key={c}
                          onClick={() => setCategory(c)}
                          className={`h-9 px-3 rounded-lg border flex items-center gap-2 transition hover:brightness-110 ${meta.cls} ${active ? "ring-1 ring-current shadow-sm" : "opacity-90 hover:opacity-100"}`}
                        >
                          <kbd className="bg-black/30 px-1.5 py-0.5 rounded text-[10px] font-mono">
                            {meta.shortKey}
                          </kbd>
                          <Icon className="size-3.5 shrink-0" />
                          <span className="text-[11px] font-bold uppercase tracking-tight whitespace-nowrap">{getCategoryLabel(c)}</span>
                        </button>
                      );
                    })}
                    {(current?.category || current?.folder_id) && (
                      <button
                        onClick={() => setCategory(null)}
                        title="Move back to Unsorted (shortcut 0)"
                        className="h-9 px-2.5 rounded-lg border border-border bg-background/70 text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition"
                      >
                        <kbd className="bg-panel px-1.5 py-0.5 rounded text-[10px] font-mono">0</kbd>
                        <RotateCcw className="size-3" />
                        <span className="text-[11px] font-semibold uppercase tracking-tight">Unsort</span>
                      </button>
                    )}
                  </div>

                  {customFolders.length > 0 && (
                    <div className="flex items-center justify-center gap-1.5 flex-wrap">
                      <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground inline-flex items-center gap-1 mr-1">
                        <FolderPlus className="size-3" /> Move to folder:
                      </span>
                      {customFolders.map((f) => {
                        const colorMeta = FOLDER_COLORS[f.color as FolderColor] ?? FOLDER_COLORS.sky;
                        const active = current?.folder_id === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => moveItemToFolder(f.id)}
                            className={`h-7 px-2.5 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1.5 transition ${colorMeta.cls} ${
                              active ? "ring-1 ring-current shadow-sm" : "opacity-80 hover:opacity-100"
                            }`}
                          >
                            <span className={`size-1.5 rounded-full ${colorMeta.dot}`} />
                            {f.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="w-32 shrink-0 hidden sm:block">
                  {project.target_photos_no ? (
                    <>
                      <div className="flex justify-between text-[10px] font-bold text-muted-foreground mb-1 uppercase tracking-wider">
                        <span>Target</span>
                        <span className="font-mono text-foreground">
                          {counts.final}/{project.target_photos_no}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-background rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-accent transition-all duration-300" 
                          style={{ width: `${Math.min(100, Math.round((counts.final / project.target_photos_no) * 100))}%` }} 
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex justify-between text-[10px] font-bold text-muted-foreground mb-1 uppercase tracking-wider">
                        <span>Sorted</span>
                        <span className="font-mono text-foreground">{progress}%</span>
                      </div>
                      <div className="h-1.5 w-full bg-background rounded-full overflow-hidden">
                        <div className="h-full bg-accent transition-all duration-300" style={{ width: `${progress}%` }} />
                      </div>
                    </>
                  )}
                </div>
              </div>
            </PermissionGuard>

            {/* Windowed Filmstrip */}
            <div className="border-t border-[#4B2639] px-4 py-2 flex gap-2 overflow-x-auto bg-[#160A12]">
              {visibleFilmstrip.map((a, offset) => {
                const i = filmStart + offset;
                const meta = a.category ? CATEGORY_META[a.category] : null;
                const url = (a as Asset & { url: string | null }).url;
                const isVideo = a.mime_type?.startsWith("video/");
                return (
                  <button
                    key={a.id}
                    onClick={() => setIndex(i)}
                    className={`relative h-14 aspect-[3/2] shrink-0 rounded-md overflow-hidden border-2 transition ${i === index ? "border-accent shadow-sm scale-[1.03]" : "border-transparent opacity-55 hover:opacity-100"}`}
                  >
                    {isVideo || !url ? (
                      <div className="w-full h-full bg-panel-elevated flex items-center justify-center text-muted-foreground">
                        <Film className="size-4" />
                      </div>
                    ) : (
                      <img src={url} alt={a.file_name} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                    )}
                    {(() => {
                      const f = a.folder_id ? customFolders.find((cf) => cf.id === a.folder_id) : null;
                      const fColor = f ? (FOLDER_COLORS[f.color as FolderColor] ?? FOLDER_COLORS.sky) : null;
                      return (
                        <>
                          {fColor && <span className={`absolute bottom-1 left-1 size-2 rounded-full ${fColor.dot}`} />}
                          {meta && <span className={`absolute bottom-1 right-1 size-2 rounded-full ${meta.dot}`} />}
                        </>
                      );
                    })()}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
      {showHistory && (
        <aside className="w-76 shrink-0 border-l border-border bg-panel text-foreground">
          <HistoryPanel projectId={projectId} />
        </aside>
      )}
    </div>

  );
}

function Preview({ asset }: { asset: (Asset & { url: string | null }) | undefined }) {
  if (!asset) return null;
  const isVideo = asset.mime_type?.startsWith("video/");
  if (!asset.url) {
    return (
      <div className="text-center text-muted-foreground">
        <Sparkles className="size-5 animate-pulse text-accent mx-auto" />
      </div>
    );
  }
  if (isVideo) {
    return (
      <video
        key={asset.id}
        src={asset.url}
        controls
        className="max-w-full max-h-[calc(100vh-340px)] rounded-sm shadow-elevated border border-border"
      />
    );
  }
  return (
    <img
      key={asset.id}
      src={asset.url}
      alt={asset.file_name}
      decoding="async"
      className="max-w-full max-h-[calc(100vh-340px)] rounded-sm shadow-elevated border border-border object-contain"
    />
  );
}

function Folder({
  name, count, active, dot, accent, onClick, onRename, onDelete,
}: {
  name: string;
  count: number;
  active?: boolean;
  muted?: boolean;
  dot?: string;
  accent?: string;
  onClick: () => void;
  onRename?: () => void;
  onDelete?: () => void;
}) {
  const textClass = active
    ? (accent || "text-foreground")
    : "text-muted-foreground hover:text-foreground hover:bg-panel-elevated/70";
  const bgClass = active ? "bg-panel-elevated font-semibold border border-border shadow-sm" : "border border-transparent";

  return (
    <div
      className={[
        "group w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-all",
        bgClass,
        textClass,
      ].join(" ")}
    >
      <button
        type="button"
        onClick={onClick}
        className="flex-1 min-w-0 flex items-center gap-2 text-left py-0.5"
      >
        {dot && <span className={`size-2 rounded-full shrink-0 ${dot}`} />}
        <span className="truncate">{name}</span>
      </button>
      <div className="flex items-center gap-1 shrink-0 ml-1">
        {(onRename || onDelete) && (
          <div className="hidden group-hover:flex items-center gap-0.5">
            {onRename && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRename();
                }}
                title={`Rename "${name}"`}
                className="p-1 rounded hover:bg-white/10 text-muted-foreground hover:text-foreground transition"
              >
                <Pencil className="size-3" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete();
                }}
                title={`Delete folder "${name}"`}
                className="p-1 rounded hover:bg-red-500/15 text-muted-foreground hover:text-red-300 transition"
              >
                <Trash2 className="size-3" />
              </button>
            )}
          </div>
        )}
        <span className="text-[10px] font-mono opacity-75">{count}</span>
      </div>
    </div>
  );
}
