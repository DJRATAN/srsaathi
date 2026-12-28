import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { AppShell } from "@/components/AppShell";

export const Route = createFileRoute("/_authenticated")({
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      navigate({ to: "/login" });
    }
  }, [loading, user, navigate]);

  if (loading) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-surface gap-4">
        <div className="size-16 rounded-2xl bg-white border border-border flex items-center justify-center shadow-elevated overflow-hidden animate-pulse">
          <img src="/android-chrome-512x512.png" alt="SRsaathi" className="size-full object-contain p-1.5" />
        </div>
        <div className="text-center">
          <p className="text-sm font-heading font-bold text-foreground">SRsaathi</p>
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground mt-1">Authenticating...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
