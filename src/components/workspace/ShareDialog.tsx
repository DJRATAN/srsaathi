import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Copy, Link2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import {
  createShareToken,
  listShareTokens,
  revokeShareToken,
  shareUrl,
} from "@/lib/share";
import { useAuth } from "@/hooks/useAuth";

export function ShareDialog({
  projectId,
  open,
  onClose,
}: {
  projectId: string;
  open: boolean;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [expiresDays, setExpiresDays] = useState<number | "">(30);
  const [canCategorize, setCanCategorize] = useState(true);
  const [creating, setCreating] = useState(false);

  const { data: tokens = [] } = useQuery({
    queryKey: ["share-tokens", projectId],
    queryFn: () => listShareTokens(projectId),
    enabled: open,
  });

  const create = async () => {
    if (!user) return;
    setCreating(true);
    try {
      await createShareToken({
        projectId,
        ownerId: user.id,
        canCategorize,
        expiresInDays: expiresDays === "" ? null : Number(expiresDays),
      });
      qc.invalidateQueries({ queryKey: ["share-tokens", projectId] });
      toast.success("Review link created");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setCreating(false);
    }
  };

  const copy = (token: string) => {
    navigator.clipboard.writeText(shareUrl(token));
    toast.success("Link copied");
  };

  const revoke = async (id: string) => {
    await revokeShareToken(id);
    qc.invalidateQueries({ queryKey: ["share-tokens", projectId] });
    toast.success("Link revoked");
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="bg-panel border border-border rounded-2xl max-w-xl w-full p-6 shadow-elevated" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-serif italic text-2xl text-foreground">Client review links</h2>
            <p className="text-xs text-muted-foreground mt-1">
              Share a link with your client — they can categorize without seeing other projects.
            </p>
          </div>
          <button onClick={onClose} className="size-8 rounded-lg hover:bg-background flex items-center justify-center">
            <X className="size-4" />
          </button>
        </div>

        <div className="bg-background border border-border rounded-xl p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">Expires in (days)</span>
              <input
                type="number"
                min={1}
                max={365}
                value={expiresDays}
                onChange={(e) => setExpiresDays(e.target.value === "" ? "" : Number(e.target.value))}
                placeholder="Never"
                className="mt-1.5 w-full bg-panel border border-border rounded-md px-3 py-2 text-sm outline-none focus:border-accent"
              />
            </label>
            <label className="flex items-end gap-2">
              <input
                type="checkbox"
                checked={canCategorize}
                onChange={(e) => setCanCategorize(e.target.checked)}
                className="size-4 accent-accent"
              />
              <span className="text-sm pb-1.5">Allow client to categorize (1–6 keys)</span>
            </label>
          </div>
          <button
            onClick={create}
            disabled={creating}
            className="w-full bg-accent text-accent-foreground py-2.5 rounded-lg text-sm font-medium hover:opacity-90 disabled:opacity-50"
          >
            {creating ? "Creating…" : "Create review link"}
          </button>
        </div>

        <div className="mt-5 space-y-2 max-h-64 overflow-y-auto">
          {tokens.length === 0 && (
            <p className="text-xs text-muted-foreground text-center py-6">No links yet.</p>
          )}
          {tokens.map((t) => (
            <div key={t.id} className={`flex items-center gap-2 p-3 rounded-lg border ${t.revoked ? "border-border bg-background/40 opacity-50" : "border-border bg-background"}`}>
              <Link2 className="size-4 text-accent shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-mono truncate">{shareUrl(t.token)}</p>
                <p className="text-[10px] text-muted-foreground">
                  {t.can_categorize ? "Can categorize" : "Read-only"} ·{" "}
                  {t.expires_at ? `Expires ${new Date(t.expires_at).toLocaleDateString()}` : "No expiry"}
                  {t.revoked ? " · Revoked" : ""}
                </p>
              </div>
              {!t.revoked && (
                <>
                  <button onClick={() => copy(t.token)} className="size-8 rounded-md hover:bg-panel flex items-center justify-center" title="Copy">
                    <Copy className="size-3.5" />
                  </button>
                  <button onClick={() => revoke(t.id)} className="size-8 rounded-md hover:bg-destructive/10 hover:text-destructive flex items-center justify-center" title="Revoke">
                    <Trash2 className="size-3.5" />
                  </button>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
