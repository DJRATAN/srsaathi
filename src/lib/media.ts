import { supabase } from "@/integrations/supabase/client";

export const CATEGORY_VALUES = [
  "final",
  "must_edit",
  "shortlist",
  "reject",
  "reel",
  "album",
] as const;

export type Category = (typeof CATEGORY_VALUES)[number];

export const CATEGORY_META: Record<
  Category,
  { label: string; shortKey: string; cls: string; dot: string }
> = {
  final:    { label: "Final Select", shortKey: "1", cls: "border-rose-400/35 bg-rose-500/12 text-rose-200",          dot: "bg-rose-400" },
  must_edit:{ label: "Must Edit",    shortKey: "2", cls: "border-amber-400/35 bg-amber-500/12 text-amber-200",      dot: "bg-amber-400" },
  shortlist:{ label: "Shortlist",    shortKey: "3", cls: "border-yellow-400/35 bg-yellow-500/12 text-yellow-200",   dot: "bg-yellow-400" },
  reject:   { label: "Reject",       shortKey: "4", cls: "border-red-400/35 bg-red-500/12 text-red-200",            dot: "bg-red-400" },
  reel:     { label: "Reel Clip",    shortKey: "5", cls: "border-sky-400/35 bg-sky-500/12 text-sky-200",            dot: "bg-sky-400" },
  album:    { label: "Album Photo",  shortKey: "6", cls: "border-emerald-400/35 bg-emerald-500/12 text-emerald-200",dot: "bg-emerald-400" },
};

export const FOLDER_COLORS = {
  rose:    { label: "Rose",    dot: "bg-rose-400",    text: "text-rose-200",    cls: "border-rose-400/35 bg-rose-500/12 text-rose-200" },
  amber:   { label: "Amber",   dot: "bg-amber-400",   text: "text-amber-200",   cls: "border-amber-400/35 bg-amber-500/12 text-amber-200" },
  yellow:  { label: "Gold",    dot: "bg-yellow-400",  text: "text-yellow-200",  cls: "border-yellow-400/35 bg-yellow-500/12 text-yellow-200" },
  sky:     { label: "Sky",     dot: "bg-sky-400",     text: "text-sky-200",     cls: "border-sky-400/35 bg-sky-500/12 text-sky-200" },
  emerald: { label: "Emerald", dot: "bg-emerald-400", text: "text-emerald-200", cls: "border-emerald-400/35 bg-emerald-500/12 text-emerald-200" },
  violet:  { label: "Violet",  dot: "bg-violet-400",  text: "text-violet-200",  cls: "border-violet-400/35 bg-violet-500/12 text-violet-200" },
  red:     { label: "Crimson", dot: "bg-red-400",     text: "text-red-200",     cls: "border-red-400/35 bg-red-500/12 text-red-200" },
} as const;

export type FolderColor = keyof typeof FOLDER_COLORS;

export type ProjectFolder = {
  id: string;
  project_id: string;
  name: string;
  color: string;
  sort_order: number;
};

export async function getSignedUrls(paths: string[], expires = 60 * 60) {
  if (paths.length === 0) return new Map<string, string>();
  const map = new Map<string, string>();
  const chunkSize = 100;
  const chunks: string[][] = [];
  for (let i = 0; i < paths.length; i += chunkSize) {
    chunks.push(paths.slice(i, i + chunkSize));
  }

  // Run chunks in small concurrent waves so 3,000+ files don't overload PostgREST/Storage
  const concurrency = 4;
  for (let i = 0; i < chunks.length; i += concurrency) {
    const wave = chunks.slice(i, i + concurrency);
    const results = await Promise.all(
      wave.map(async (chunk) => {
        const { data, error } = await supabase.storage
          .from("media")
          .createSignedUrls(chunk, expires);
        if (error) throw error;
        return data ?? [];
      })
    );
    let firstItemError: string | null = null;
    results.forEach((rows) => {
      rows.forEach((d) => {
        if (d.path && d.signedUrl) {
          map.set(d.path, d.signedUrl);
        } else if (d.error && !firstItemError) {
          firstItemError = d.error;
        }
      });
    });
    if (map.size === 0 && paths.length > 0 && firstItemError) {
      throw new Error(firstItemError);
    }
  }
  return map;
}

export async function deleteMediaItems(items: { id: string; storage_path: string }[]) {
  if (items.length === 0) return;

  // 1. Delete storage objects in chunks of 100 (best-effort if already missing)
  const paths = items.map((i) => i.storage_path).filter(Boolean);
  for (let i = 0; i < paths.length; i += 100) {
    const chunk = paths.slice(i, i + 100);
    await supabase.storage.from("media").remove(chunk).catch(() => null);
  }

  // 2. Delete media_assets rows in chunks of 200
  const ids = items.map((i) => i.id);
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const { error } = await supabase.from("media_assets").delete().in("id", chunk);
    if (error) throw error;
  }
}

export async function deleteProjectAndMedia(projectId: string) {
  // Fetch all storage_paths for this project (paginated past 1,000 rows)
  const paths: string[] = [];
  const pageSize = 1000;
  let offset = 0;
  while (true) {
    const { data, error } = await supabase
      .from("media_assets")
      .select("storage_path")
      .eq("project_id", projectId)
      .range(offset, offset + pageSize - 1);
    if (error) break;
    const rows = data ?? [];
    rows.forEach((r) => {
      if (r.storage_path) paths.push(r.storage_path);
    });
    if (rows.length < pageSize) break;
    offset += pageSize;
  }

  for (let i = 0; i < paths.length; i += 100) {
    await supabase.storage.from("media").remove(paths.slice(i, i + 100)).catch(() => null);
  }

  const { error } = await supabase.from("projects").delete().eq("id", projectId);
  if (error) throw error;
}
