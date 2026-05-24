import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { AppShell } from "@/components/AppShell";
import { Sparkles } from "lucide-react";

export const Route = createFileRoute("/_authenticated")({
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    if (!loading) {
      if (!user) {
        navigate({ to: "/login" });
      } else if (path === "/" || path === "/_authenticated/") {
        if (role === "super_admin") {
          navigate({ to: "/super-admin" });
        } else if (role === "company_admin") {
          navigate({ to: "/admin" });
        } else if (role === "staff") {
          navigate({ to: "/manager" });
        } else {
          navigate({ to: "/employee" });
        }
      }
    }
  }, [loading, user, role, navigate, path]);

  if (loading) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-background gap-4">
        <div className="size-12 rounded-2xl bg-accent flex items-center justify-center shadow-glow-accent animate-pulse">
          <Sparkles className="size-5 text-accent-foreground" />
        </div>
        <div className="text-center">
          <p className="text-sm font-bold text-foreground">TenantHub</p>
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
