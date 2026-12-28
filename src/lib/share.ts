import { supabase } from "@/integrations/supabase/client";
import type { Category } from "@/lib/media";

export type ShareToken = {
  id: string;
  token: string;
  project_id: string;
  can_categorize: boolean;
  expires_at: string | null;
  revoked: boolean;
  created_at: string;
};

export async function listShareTokens(projectId: string): Promise<ShareToken[]> {
  const { data, error } = await supabase
    .from("share_tokens")
    .select("id,token,project_id,can_categorize,expires_at,revoked,created_at")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as ShareToken[];
}

export async function createShareToken(opts: {
  projectId: string;
  ownerId: string;
  canCategorize: boolean;
  expiresInDays?: number | null;
}): Promise<ShareToken> {
  const expires_at = opts.expiresInDays
    ? new Date(Date.now() + opts.expiresInDays * 86400_000).toISOString()
    : null;
  const { data, error } = await supabase
    .from("share_tokens")
    .insert({
      project_id: opts.projectId,
      owner_id: opts.ownerId,
      can_categorize: opts.canCategorize,
      expires_at,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as ShareToken;
}

export async function revokeShareToken(id: string): Promise<void> {
  const { error } = await supabase
    .from("share_tokens")
    .update({ revoked: true })
    .eq("id", id);
  if (error) throw error;
}

export function shareUrl(token: string): string {
  if (typeof window === "undefined") return `/review/${token}`;
  return `${window.location.origin}/review/${token}`;
}

export function clientLoginUrl(opts: {
  companyId?: string | null;
  email?: string | null;
  projectId?: string | null;
}): string {
  const params = new URLSearchParams();
  if (opts.companyId) params.set("company", opts.companyId);
  if (opts.email) params.set("email", opts.email.trim());
  if (opts.projectId) params.set("next", `/workspace/${opts.projectId}`);
  const qs = params.toString();
  const path = qs ? `/login?${qs}` : "/login";
  if (typeof window === "undefined") return path;
  return `${window.location.origin}${path}`;
}

export function buildClientInviteMessage(opts: {
  companyName?: string | null;
  projectName?: string | null;
  loginLink: string;
  email: string;
  password?: string | null;
  reviewLink?: string | null;
}): string {
  const lines: string[] = [];
  if (opts.companyName) lines.push(`Studio / Agency: ${opts.companyName}`);
  if (opts.projectName) lines.push(`Event / Project: ${opts.projectName}`);
  lines.push(`Direct Login Link: ${opts.loginLink}`);
  lines.push(`Email: ${opts.email}`);
  if (opts.password) lines.push(`Password: ${opts.password}`);
  if (opts.reviewLink) lines.push(`Instant Review Link (No Login): ${opts.reviewLink}`);
  return lines.join("\n");
}

// ---- Public RPCs (callable without auth) ----

export type SharedProject = {
  project_id: string;
  project_name: string;
  client_name: string | null;
  shoot_date: string | null;
  can_categorize: boolean;
};

export async function fetchSharedProject(token: string): Promise<SharedProject> {
  const { data, error } = await supabase.rpc("get_share_project", { _token: token });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error("Link not found");
  return row as SharedProject;
}

export type SharedAsset = {
  id: string;
  file_name: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  category: Category | null;
  created_at: string;
};

export async function fetchSharedMedia(token: string): Promise<SharedAsset[]> {
  const { data, error } = await supabase.rpc("list_share_media", { _token: token });
  if (error) throw error;
  return (data ?? []) as SharedAsset[];
}

export async function setSharedMediaCategory(
  token: string,
  mediaId: string,
  category: Category,
): Promise<void> {
  const { error } = await supabase.rpc("set_share_media_category", {
    _token: token,
    _media_id: mediaId,
    _category: category,
  });
  if (error) throw error;
}
