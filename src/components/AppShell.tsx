import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Upload, Sparkles, LogOut } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

const items = [
  { to: "/", icon: LayoutDashboard, label: "Dashboard" },
  { to: "/upload", icon: Upload, label: "Upload" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { user, signOut } = useAuth();

  const initial = (user?.user_metadata?.display_name || user?.email || "?")
    .charAt(0)
    .toUpperCase();

  return (
    <div className="flex h-screen w-full bg-background text-foreground">
      <nav className="w-16 shrink-0 border-r border-border bg-sidebar flex flex-col items-center py-5 gap-6">
        <Link to="/" className="size-9 rounded-xl bg-accent flex items-center justify-center shadow-glow-accent">
          <Sparkles className="size-4 text-accent-foreground" />
        </Link>
        <div className="flex-1 flex flex-col gap-2">
          {items.map((it) => {
            const active = it.to === "/" ? path === "/" : path.startsWith(it.to);
            return (
              <Link
                key={it.to}
                to={it.to}
                className={[
                  "size-10 rounded-xl flex items-center justify-center transition-colors",
                  active
                    ? "bg-panel text-accent"
                    : "text-muted-foreground hover:bg-panel hover:text-foreground",
                ].join(" ")}
                title={it.label}
              >
                <it.icon className="size-4" />
              </Link>
            );
          })}
        </div>
        <button
          onClick={() => signOut()}
          className="size-10 rounded-xl flex items-center justify-center text-muted-foreground hover:bg-panel hover:text-destructive transition-colors"
          title="Sign out"
        >
          <LogOut className="size-4" />
        </button>
        <div
          title={user?.email ?? ""}
          className="size-9 rounded-full bg-panel-elevated border border-border flex items-center justify-center text-xs font-medium"
        >
          {initial}
        </div>
      </nav>
      <main className="flex-1 min-w-0 overflow-hidden">{children}</main>
    </div>
  );
}
