import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Camera, CheckCircle2, Clock, Images } from "lucide-react";
import coverMiller from "@/assets/cover-miller.jpg";
import coverSterling from "@/assets/cover-sterling.jpg";
import coverCoastal from "@/assets/cover-coastal.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — Atelier" },
      { name: "description", content: "Your studio at a glance: active projects, selection velocity, and pending culls." },
    ],
  }),
  component: Dashboard,
});

const stats = [
  { label: "Active Projects", value: "12", sub: "3 due this week", icon: Camera },
  { label: "Uploaded Files", value: "48,210", sub: "+1,240 today", icon: Images },
  { label: "Selected Photos", value: "3,847", sub: "across all projects", icon: CheckCircle2 },
  { label: "Pending Review", value: "9", sub: "client portals open", icon: Clock },
];

const projects = [
  { id: "miller", name: "Miller & Hayes", date: "Oct 24, 2025", count: 1240, progress: 32, cover: coverMiller, status: "In Selection" },
  { id: "sterling", name: "The Sterling Gala", date: "Oct 19, 2025", count: 2105, progress: 78, cover: coverSterling, status: "Client Review" },
  { id: "coastal", name: "Coastal Vows", date: "Oct 12, 2025", count: 980, progress: 100, cover: coverCoastal, status: "Delivered" },
];

function Dashboard() {
  return (
    <div className="h-full overflow-y-auto">
      <header className="sticky top-0 z-10 backdrop-blur-md bg-background/80 border-b border-border px-10 py-5 flex items-center justify-between">
        <div>
          <h1 className="font-serif italic text-3xl text-foreground">Studio Dashboard</h1>
          <p className="text-xs uppercase tracking-widest text-muted-foreground mt-1">
            Welcome back · Wednesday, May 13
          </p>
        </div>
        <Link
          to="/upload"
          className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-4 py-2 rounded-lg text-sm font-medium shadow-glow-accent hover:opacity-90 transition"
        >
          New Project <ArrowUpRight className="size-4" />
        </Link>
      </header>

      <div className="px-10 py-8 space-y-10">
        {/* Stats */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((s) => (
            <div
              key={s.label}
              className="bg-panel border border-border rounded-2xl p-5 flex flex-col gap-3 hover:border-accent/30 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-bold">
                  {s.label}
                </span>
                <s.icon className="size-4 text-muted-foreground" />
              </div>
              <div className="font-serif text-4xl text-foreground">{s.value}</div>
              <div className="text-xs text-muted-foreground">{s.sub}</div>
            </div>
          ))}
        </section>

        {/* Recent Projects */}
        <section>
          <div className="flex items-end justify-between mb-5">
            <div>
              <h2 className="font-serif italic text-2xl">Recent Projects</h2>
              <p className="text-xs text-muted-foreground mt-1">
                Pick up a session or jump into selection.
              </p>
            </div>
            <button className="text-xs text-muted-foreground hover:text-foreground uppercase tracking-widest">
              View archive
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {projects.map((p) => (
              <Link
                to="/workspace"
                key={p.id}
                className="group bg-panel border border-border rounded-2xl overflow-hidden hover:border-accent/40 transition-all hover:-translate-y-0.5"
              >
                <div className="aspect-[4/3] overflow-hidden bg-panel-elevated relative">
                  <img
                    src={p.cover}
                    alt={p.name}
                    width={800}
                    height={640}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                  />
                  <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-background/70 backdrop-blur-md border border-border text-[10px] uppercase tracking-widest font-bold">
                    {p.status}
                  </div>
                </div>
                <div className="p-5">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-serif italic text-xl">{p.name}</h3>
                      <p className="text-[10px] uppercase tracking-widest text-muted-foreground mt-0.5">
                        {p.date} · {p.count.toLocaleString()} assets
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-bold text-muted-foreground mb-1.5 uppercase tracking-widest">
                    <span>Selection</span>
                    <span className="font-mono text-foreground">{p.progress}%</span>
                  </div>
                  <div className="h-1 w-full bg-background rounded-full overflow-hidden">
                    <div
                      className="h-full bg-accent transition-all"
                      style={{ width: `${p.progress}%` }}
                    />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Tip card */}
        <section className="bg-gradient-to-br from-panel to-background border border-accent/20 rounded-2xl p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <span className="text-[10px] uppercase tracking-widest font-bold text-accent">
              Pro Tip
            </span>
            <h3 className="font-serif italic text-2xl mt-2">
              Press 1–6 to fly through your cull
            </h3>
            <p className="text-sm text-muted-foreground mt-2">
              Keep a thumb on the number row. Selection speeds triple after the first hundred frames.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {["1 Final", "2 Must Edit", "3 Shortlist", "4 Reject", "5 Reel", "6 Album"].map((k) => (
              <kbd
                key={k}
                className="px-3 py-1.5 rounded-md bg-background border border-border text-[11px] font-mono text-muted-foreground"
              >
                {k}
              </kbd>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
