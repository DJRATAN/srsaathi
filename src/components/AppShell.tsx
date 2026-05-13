import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Images, Upload, Sparkles, Settings } from "lucide-react";

const items = [
  { to: "/", icon: LayoutDashboard, label: "Dashboard" },
  { to: "/workspace", icon: Images, label: "Selection" },
  { to: "/upload", icon: Upload, label: "Upload" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="flex h-screen w-full bg-background text-foreground">
      <nav className="w-16 shrink-0 border-r border-border bg-sidebar flex flex-col items-center py-5 gap-6">
        <Link to="/" className="size-9 rounded-xl bg-accent flex items-center justify-center shadow-glow-accent">
          <Sparkles className="size-4 text-accent-foreground" />
        </Link>
        <div className="flex-1 flex flex-col gap-2">
          {items.map((it) => {
            const active = path === it.to;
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
          className="size-10 rounded-xl flex items-center justify-center text-muted-foreground hover:bg-panel hover:text-foreground transition-colors"
          title="Settings"
        >
          <Settings className="size-4" />
        </button>
        <div className="size-9 rounded-full bg-panel-elevated border border-border" />
      </nav>
      <main className="flex-1 min-w-0 overflow-hidden">{children}</main>
    </div>
  );
}
