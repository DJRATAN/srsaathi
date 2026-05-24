import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Sparkles } from "lucide-react";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "TenantHub — Redirecting" },
    ],
  }),
  component: IndexRedirect,
});

/**
 * The index route is a pure redirect dispatcher.
 * The actual role-based redirect happens in _authenticated.tsx too,
 * but this provides an explicit landing page guard.
 */
function IndexRedirect() {
  const { role, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && role) {
      if (role === "super_admin") navigate({ to: "/super-admin" });
      else if (role === "company_admin") navigate({ to: "/admin" });
      else if (role === "staff") navigate({ to: "/manager" });
      else navigate({ to: "/employee" });
    }
  }, [role, loading, navigate]);

  return (
    <div className="h-full flex flex-col items-center justify-center gap-4">
      <div className="size-12 rounded-2xl bg-accent/10 border border-accent/20 flex items-center justify-center animate-pulse">
        <Sparkles className="size-5 text-accent" />
      </div>
      <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Redirecting…</p>
    </div>
  );
}
