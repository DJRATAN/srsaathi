import { supabase } from "@/integrations/supabase/client";
import { getSignedUrls } from "@/lib/media";

export type AlbumViewMode = "tap" | "scroll";

export type FinalAlbum = {
  id: string;
  project_id: string | null;
  company_id: string | null;
  owner_id: string;
  title: string;
  client_name: string | null;
  shoot_date: string | null;
  view_mode: AlbumViewMode;
  share_token: string;
  is_public: boolean;
  created_at: string;
  page_count?: number;
  cover_url?: string | null;
};

export type FinalAlbumPage = {
  id: string;
  album_id?: string;
  file_name: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  page_order: number;
  url?: string | null;
};

export function albumShareUrl(shareToken: string): string {
  if (typeof window === "undefined") return `/album/${shareToken}`;
  return `${window.location.origin}/album/${shareToken}`;
}

export async function listFinalAlbums(companyId?: string | null): Promise<{
  albums: FinalAlbum[];
  missingSchema: boolean;
}> {
  let query = (supabase as any)
    .from("final_albums")
    .select("id,project_id,company_id,owner_id,title,client_name,shoot_date,view_mode,share_token,is_public,created_at")
    .order("created_at", { ascending: false });

  if (companyId) {
    query = query.eq("company_id", companyId);
  }

  const { data, error } = await query;
  if (error) {
    const msg = (error.message || "").toLowerCase();
    if (msg.includes("final_albums") || msg.includes("does not exist") || error.code === "42P01") {
      return { albums: [], missingSchema: true };
    }
    throw error;
  }

  const list = (data ?? []) as FinalAlbum[];
  if (list.length === 0) return { albums: [], missingSchema: false };

  const albumIds = list.map((a) => a.id);
  const { data: pagesData } = await (supabase as any)
    .from("final_album_pages")
    .select("id,album_id,storage_path,page_order")
    .in("album_id", albumIds)
    .order("page_order", { ascending: true });

  const pageCounts: Record<string, number> = {};
  const firstPaths: Record<string, string> = {};
  ((pagesData ?? []) as { id: string; album_id: string; storage_path: string }[]).forEach((p) => {
    pageCounts[p.album_id] = (pageCounts[p.album_id] ?? 0) + 1;
    if (!firstPaths[p.album_id]) firstPaths[p.album_id] = p.storage_path;
  });

  const coverPaths = Object.values(firstPaths);
  const signed = coverPaths.length ? await getSignedUrls(coverPaths).catch(() => new Map<string, string>()) : new Map<string, string>();

  return {
    missingSchema: false,
    albums: list.map((a) => ({
      ...a,
      page_count: pageCounts[a.id] ?? 0,
      cover_url: firstPaths[a.id] ? signed.get(firstPaths[a.id]) ?? null : null,
    })),
  };
}

export async function fetchPublicAlbum(token: string): Promise<FinalAlbum> {
  const { data, error } = await (supabase as any).rpc("get_public_album", { _token: token });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error("Album link not found or disabled.");
  return row as FinalAlbum;
}

export async function fetchPublicAlbumPages(token: string): Promise<FinalAlbumPage[]> {
  const { data, error } = await (supabase as any).rpc("list_public_album_pages", { _token: token });
  if (error) throw error;
  const pages = (data ?? []) as FinalAlbumPage[];
  if (pages.length === 0) return [];
  const signed = await getSignedUrls(pages.map((p) => p.storage_path)).catch(() => new Map<string, string>());
  return pages.map((p) => ({
    ...p,
    url: signed.get(p.storage_path) ?? null,
  }));
}

export async function deleteFinalAlbum(albumId: string): Promise<void> {
  const { data: pages } = await (supabase as any)
    .from("final_album_pages")
    .select("storage_path")
    .eq("album_id", albumId);

  const paths = ((pages ?? []) as { storage_path: string }[])
    .map((p) => p.storage_path)
    .filter(Boolean);

  for (let i = 0; i < paths.length; i += 100) {
    await supabase.storage.from("media").remove(paths.slice(i, i + 100)).catch(() => null);
  }

  const { error } = await (supabase as any).from("final_albums").delete().eq("id", albumId);
  if (error) throw error;
}
