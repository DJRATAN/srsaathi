import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { CreateProjectEventModal } from "@/components/projects/CreateProjectEventModal";
import { UploadFinalAlbumModal } from "@/components/albums/UploadFinalAlbumModal";
import { albumShareUrl, listFinalAlbums } from "@/lib/albums";
import { deleteProjectAndMedia, getSignedUrls } from "@/lib/media";
import {
  BookOpen,
  Calendar,
  ExternalLink,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  Plus,
  ScrollText,
  Touchpad,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/projects")({
  head: () => ({ meta: [{ title: "Projects — Media Workspace" }] }),
  component: ProjectsPage,
  errorComponent: ({ error }) => (
    <div className="p-8 text-destructive">
      Couldn't load projects: {error instanceof Error ? error.message : String(error ?? "Unknown error")}
    </div>
  ),
  notFoundComponent: () => <div className="p-8">Not found</div>,
});

type ProjectRow = {
  id: string;
  name: string;
  client_name: string | null;
  shoot_date: string | null;
  cover_path: string | null;
  created_at: string;
  count: number;
};

function ProjectsPage() {
  const { role, companyId } = useAuth();
  const qc = useQueryClient();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAlbumModal, setShowAlbumModal] = useState(false);
  const [deletingProject, setDeletingProject] = useState<ProjectRow | null>(null);

  const albumsQuery = useQuery({
    queryKey: ["final-albums", companyId, role],
    queryFn: () => listFinalAlbums(role === "super_admin" || role === "company_admin" ? companyId : null),
  });

  const deleteProjectMutation = useMutation({
    mutationFn: async (projectId: string) => {
      await deleteProjectAndMedia(projectId);
    },
    onSuccess: () => {
      toast.success("Project / folder and its media removed");
      setDeletingProject(null);
      qc.invalidateQueries({ queryKey: ["projects-dashboard"] });
      qc.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (e: unknown) => {
      toast.error(e instanceof Error ? e.message : "Failed to delete project");
    },
  });
  const { data, isLoading, error } = useQuery({
    queryKey: ["projects-dashboard", role, companyId],
    queryFn: async (): Promise<ProjectRow[]> => {
      let query = supabase
        .from("projects")
        .select("id,name,client_name,shoot_date,cover_path,created_at")
        .order("created_at", { ascending: false });
      if (companyId && (role === "super_admin" || role === "company_admin")) {
        query = query.eq("company_id", companyId);
      }
      const { data: projects, error: pErr } = await query;
      if (pErr) throw pErr;

      const list = projects ?? [];
      const counts: Record<string, number> = {};
      await Promise.all(
        list.map(async (p) => {
          const { count } = await supabase
            .from("media_assets")
            .select("id", { count: "exact", head: true })
            .eq("project_id", p.id);
          counts[p.id] = count ?? 0;
        })
      );

      const covers = list.map((p) => p.cover_path).filter(Boolean) as string[];
      const signed = covers.length ? await getSignedUrls(covers) : new Map<string, string>();

      return list.map((p) => ({
        ...p,
        count: counts[p.id] ?? 0,
        cover_path: p.cover_path ? signed.get(p.cover_path) ?? null : null,
      }));
    },
  });

  return (
    <div className="h-full overflow-auto">
      <div className="max-w-7xl mx-auto px-8 py-10">
        <div className="flex items-end justify-between mb-8">
          <div>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">
              {role === "client" ? "Client Portal" : "Media Workspace"}
            </p>
            <h1 className="text-4xl font-bold tracking-tight">
              {role === "client" ? "My Shoots & Selections" : "Projects"}
            </h1>
            <p className="text-sm text-muted-foreground mt-2">
              {role === "client"
                ? "Open a shoot to review, select, move, or modify your photo and video choices."
                : "Upload raw media, sort selections, and deliver finals."}
            </p>
          </div>
          <PermissionGuard allowedRoles={["super_admin", "company_admin", "staff"]}>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowAlbumModal(true)}
                className="px-4 py-2.5 rounded-xl border border-brand-gold/45 bg-surface text-sm font-semibold text-foreground hover:bg-muted transition inline-flex items-center gap-2"
              >
                <BookOpen className="size-4 text-brand-gold" /> Upload Final Album
              </button>
              <Link
                to="/import"
                className="px-4 py-2.5 rounded-xl border border-border bg-white text-sm font-semibold text-foreground hover:bg-surface transition"
              >
                Bulk Import
              </Link>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2.5 rounded-xl bg-gradient-brand text-white text-sm font-semibold shadow-glow-accent hover:opacity-95 transition inline-flex items-center gap-2"
              >
                <Plus className="size-4" /> New Project / Event
              </button>
            </div>
          </PermissionGuard>
        </div>

        {isLoading && <div className="text-muted-foreground text-sm">Loading…</div>}
        {error && <div className="text-destructive text-sm">{(error as Error).message}</div>}

        {!isLoading && (data?.length ?? 0) === 0 && (
          <div className="border border-dashed border-border rounded-2xl p-16 text-center">
            <div className="size-14 rounded-2xl bg-accent/10 border border-accent/20 mx-auto flex items-center justify-center mb-4">
              <Upload className="size-6 text-accent" />
            </div>
            <h2 className="text-xl font-semibold mb-2">No projects yet</h2>
            <p className="text-sm text-muted-foreground mb-6">
              {role === "client"
                ? "Your photography agency hasn't assigned any shoots to your profile yet."
                : "Create your first project to start uploading raw media."}
            </p>
            <PermissionGuard allowedRoles={["super_admin", "company_admin", "staff"]}>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-brand text-white text-sm font-semibold shadow-glow-accent"
              >
                <Plus className="size-4" /> Create Project / Event
              </button>
            </PermissionGuard>
          </div>
        )}

        <CreateProjectEventModal
          open={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          initialCompanyId={companyId}
        />

        <UploadFinalAlbumModal
          open={showAlbumModal}
          onClose={() => setShowAlbumModal(false)}
        />

        {/* Final Design Albums Showcase */}
        {(albumsQuery.data?.albums?.length ?? 0) > 0 && (
          <section className="mb-10">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
                  <BookOpen className="size-4 text-accent" />
                  Final Design Albums
                </h2>
                <p className="text-xs text-muted-foreground">
                  Tapable flipbooks and scrollable albums ready to view or share via link.
                </p>
              </div>
              <Link
                to="/albums"
                className="text-xs font-semibold text-brand-primary hover:underline"
              >
                View all ({albumsQuery.data?.albums.length})
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {albumsQuery.data!.albums.slice(0, 3).map((album) => (
                <div
                  key={album.id}
                  className="group rounded-2xl overflow-hidden border border-brand-gold/30 bg-white hover:border-brand-gold shadow-sm transition flex flex-col"
                >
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
                        <BookOpen className="size-9" />
                      </div>
                    )}
                    <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur text-[10px] font-bold uppercase tracking-wider text-white border border-white/10">
                      {album.view_mode === "scroll" ? (
                        <>
                          <ScrollText className="size-3 text-accent" /> Scroll
                        </>
                      ) : (
                        <>
                          <Touchpad className="size-3 text-accent" /> Tap / Flip
                        </>
                      )}
                    </span>
                  </a>
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-sm text-foreground truncate">{album.title}</h3>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {album.page_count ?? 0} spreads{album.client_name ? ` · ${album.client_name}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={`/album/${album.share_token}`}
                        target="_blank"
                        rel="noreferrer"
                        title="Open album viewer"
                        className="p-2 rounded-lg border border-border hover:bg-panel-elevated text-muted-foreground hover:text-foreground transition"
                      >
                        <ExternalLink className="size-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(albumShareUrl(album.share_token));
                          toast.success("Album share link copied!");
                        }}
                        title="Copy album share link"
                        className="px-2.5 py-2 rounded-lg bg-muted border border-brand-primary/25 hover:bg-brand-primary hover:text-white text-[11px] font-semibold text-brand-primary inline-flex items-center gap-1 transition"
                      >
                        <Link2 className="size-3.5" /> Share
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {data?.map((p) => (
            <div
              key={p.id}
              className="group relative rounded-2xl overflow-hidden border border-border bg-panel hover:border-accent/40 transition"
            >
              <PermissionGuard allowedRoles={["super_admin", "company_admin", "staff"]}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setDeletingProject(p);
                  }}
                  title="Remove project / folder"
                  className="absolute top-3 right-3 z-10 size-8 rounded-lg bg-black/60 text-white/80 hover:bg-red-500 hover:text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                >
                  <Trash2 className="size-4" />
                </button>
              </PermissionGuard>
              <Link
                to="/workspace/$projectId"
                params={{ projectId: p.id }}
                className="block"
              >
                <div className="aspect-[4/3] bg-background relative overflow-hidden">
                  {p.cover_path ? (
                    <img
                      src={p.cover_path}
                      alt={p.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                      <FolderOpen className="size-10" />
                    </div>
                  )}
                </div>
                <div className="p-4">
                  <h3 className="font-semibold text-foreground truncate">{p.name}</h3>
                  {p.client_name && (
                    <p className="text-xs text-muted-foreground truncate mt-1">{p.client_name}</p>
                  )}
                  <div className="flex items-center gap-3 mt-3 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <ImageIcon className="size-3" /> {p.count} items
                    </span>
                    {p.shoot_date && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="size-3" />
                        {new Date(p.shoot_date.replace(/-/g, "/")).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            </div>
          ))}
        </div>

        {deletingProject && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="bg-background border border-destructive/30 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="size-10 rounded-xl bg-destructive/10 text-destructive flex items-center justify-center shrink-0">
                  <Trash2 className="size-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">Remove Project / Folder</h3>
                  <p className="text-xs text-muted-foreground">This permanently deletes the project and all its photos/videos.</p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                Are you sure you want to remove <strong className="text-foreground">{deletingProject.name}</strong> ({deletingProject.count} items)?
              </p>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDeletingProject(null)}
                  className="flex-1 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted-foreground hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleteProjectMutation.isPending}
                  onClick={() => deleteProjectMutation.mutate(deletingProject.id)}
                  className="flex-1 py-2.5 rounded-xl bg-destructive text-destructive-foreground text-sm font-bold hover:opacity-90 disabled:opacity-50"
                >
                  {deleteProjectMutation.isPending ? "Removing…" : "Yes, Remove"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
