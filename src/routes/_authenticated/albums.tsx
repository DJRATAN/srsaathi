import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { UploadFinalAlbumModal } from "@/components/albums/UploadFinalAlbumModal";
import { albumShareUrl, deleteFinalAlbum, listFinalAlbums, type FinalAlbum } from "@/lib/albums";
import {
  BookOpen,
  Calendar,
  ExternalLink,
  Link2,
  Plus,
  ScrollText,
  Touchpad,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/albums")({
  head: () => ({ meta: [{ title: "Final Design Albums — SRsaathi" }] }),
  component: AlbumsPage,
});

function AlbumsPage() {
  const { companyId, role } = useAuth();
  const qc = useQueryClient();
  const [showUpload, setShowUpload] = useState(false);
  const [deleting, setDeleting] = useState<FinalAlbum | null>(null);

  const albumsQuery = useQuery({
    queryKey: ["final-albums", companyId, role],
    queryFn: () => listFinalAlbums(role === "super_admin" || role === "company_admin" ? companyId : null),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteFinalAlbum(id),
    onSuccess: () => {
      toast.success("Final album removed");
      setDeleting(null);
      qc.invalidateQueries({ queryKey: ["final-albums"] });
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Failed to delete album"),
  });

  const albums = albumsQuery.data?.albums ?? [];
  const missingSchema = albumsQuery.data?.missingSchema ?? false;

  return (
    <div className="h-full overflow-auto">
      <div className="max-w-7xl mx-auto px-8 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
              {role === "client" ? "Client Presentation" : "Design Delivery"}
            </p>
            <h1 className="text-4xl font-bold tracking-tight">Final Design Albums</h1>
            <p className="text-sm text-muted-foreground mt-2">
              Upload final designed album spreads for tapable flipbook or scrollable viewing and one-click link sharing.
            </p>
          </div>
          <PermissionGuard allowedRoles={["super_admin", "company_admin", "staff"]}>
            <button
              type="button"
              onClick={() => setShowUpload(true)}
              className="px-4 py-2.5 rounded-xl bg-gradient-brand text-white text-sm font-semibold hover:opacity-95 transition inline-flex items-center gap-2 shadow-glow-accent"
            >
              <Plus className="size-4" /> Upload Final Album
            </button>
          </PermissionGuard>
        </div>

        {missingSchema && (
          <div className="mb-6 rounded-2xl border border-brand-gold/40 bg-[#FAF7F5] p-4 text-xs text-foreground">
            Final Design Albums database tables aren&apos;t initialized yet. Run{" "}
            <code className="font-mono bg-muted px-1.5 py-0.5 rounded text-brand-primary">supabase/migrations/20261226020000_final_design_albums.sql</code>{" "}
            in your Supabase SQL Editor to enable Final Design Albums.
          </div>
        )}

        {albumsQuery.isLoading ? (
          <div className="text-sm text-muted-foreground">Loading albums…</div>
        ) : albums.length === 0 ? (
          <div className="border border-dashed border-border rounded-2xl p-16 text-center">
            <div className="size-14 rounded-2xl bg-accent/10 border border-accent/20 mx-auto flex items-center justify-center mb-4">
              <BookOpen className="size-6 text-accent" />
            </div>
            <h2 className="text-xl font-semibold mb-2">No final albums yet</h2>
            <p className="text-sm text-muted-foreground mb-6">
              {role === "client"
                ? "Your studio hasn't published a final designed album yet."
                : "Upload your final designed spreads to create a tapable or scrollable shareable album."}
            </p>
            <PermissionGuard allowedRoles={["super_admin", "company_admin", "staff"]}>
              <button
                type="button"
                onClick={() => setShowUpload(true)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-brand text-white text-sm font-semibold shadow-glow-accent"
              >
                <Plus className="size-4" /> Upload Final Album
              </button>
            </PermissionGuard>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {albums.map((album) => (
              <div
                key={album.id}
                className="group relative rounded-2xl overflow-hidden border border-brand-gold/30 bg-white hover:border-brand-gold shadow-sm transition flex flex-col"
              >
                <PermissionGuard allowedRoles={["super_admin", "company_admin", "staff"]}>
                  <button
                    type="button"
                    onClick={() => setDeleting(album)}
                    title="Delete album"
                    className="absolute top-3 right-3 z-10 size-8 rounded-lg bg-black/65 text-white/80 hover:bg-red-500 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </PermissionGuard>

                <a
                  href={`/album/${album.share_token}`}
                  target="_blank"
                  rel="noreferrer"
                  className="block aspect-[16/10] bg-background relative overflow-hidden"
                >
                  {album.cover_url ? (
                    <img
                      src={album.cover_url}
                      alt={album.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                      <BookOpen className="size-10" />
                    </div>
                  )}
                  <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur text-[10px] font-bold uppercase tracking-wider text-white border border-white/10">
                    {album.view_mode === "scroll" ? (
                      <>
                        <ScrollText className="size-3 text-accent" /> Scrollable
                      </>
                    ) : (
                      <>
                        <Touchpad className="size-3 text-accent" /> Tap / Flip
                      </>
                    )}
                  </span>
                </a>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-foreground truncate">{album.title}</h3>
                    {album.client_name && (
                      <p className="text-xs text-muted-foreground truncate mt-0.5">{album.client_name}</p>
                    )}
                    <div className="flex items-center gap-3 mt-2 text-[11px] text-muted-foreground">
                      <span>{album.page_count ?? 0} spreads</span>
                      {album.shoot_date && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="size-3" />
                          {new Date(album.shoot_date.replace(/-/g, "/")).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-border/60">
                    <a
                      href={`/album/${album.share_token}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 py-2 rounded-lg bg-panel-elevated hover:bg-white/10 text-xs font-semibold text-foreground inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <ExternalLink className="size-3.5" /> Open
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(albumShareUrl(album.share_token));
                        toast.success("Album share link copied!");
                      }}
                      className="flex-1 py-2 rounded-lg bg-accent/15 border border-accent/30 hover:bg-accent/25 text-xs font-semibold text-rose-200 inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <Link2 className="size-3.5" /> Share Link
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <UploadFinalAlbumModal open={showUpload} onClose={() => setShowUpload(false)} />

        {deleting && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <div className="bg-panel border border-destructive/30 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
              <h3 className="text-base font-bold text-foreground">Delete Final Album</h3>
              <p className="text-sm text-muted-foreground">
                Permanently delete <strong className="text-foreground">{deleting.title}</strong> and its{" "}
                {deleting.page_count ?? 0} spreads?
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setDeleting(null)}
                  className="flex-1 py-2 rounded-xl border border-border text-sm font-semibold text-muted-foreground"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(deleting.id)}
                  className="flex-1 py-2 rounded-xl bg-destructive text-destructive-foreground text-sm font-bold disabled:opacity-50"
                >
                  {deleteMutation.isPending ? "Deleting…" : "Delete"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
