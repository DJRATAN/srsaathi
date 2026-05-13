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
  final:    { label: "Final Select", shortKey: "1", cls: "border-accent/40 bg-accent/10 text-accent",                  dot: "bg-accent" },
  must_edit:{ label: "Must Edit",    shortKey: "2", cls: "border-orange-400/30 bg-orange-400/10 text-orange-300",     dot: "bg-orange-400" },
  shortlist:{ label: "Shortlist",    shortKey: "3", cls: "border-gold/30 bg-gold/10 text-gold",                        dot: "bg-gold" },
  reject:   { label: "Reject",       shortKey: "4", cls: "border-destructive/30 bg-destructive/10 text-destructive",   dot: "bg-destructive" },
  reel:     { label: "Reel Clip",    shortKey: "5", cls: "border-blue-400/30 bg-blue-400/10 text-blue-300",            dot: "bg-blue-400" },
  album:    { label: "Album Photo",  shortKey: "6", cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",   dot: "bg-emerald-400" },
};

export async function getSignedUrls(paths: string[], expires = 60 * 60) {
  if (paths.length === 0) return new Map<string, string>();
  const { data, error } = await supabase
    .storage
    .from("media")
    .createSignedUrls(paths, expires);
  if (error) throw error;
  const map = new Map<string, string>();
  data?.forEach((d) => {
    if (d.path && d.signedUrl) map.set(d.path, d.signedUrl);
  });
  return map;
}
