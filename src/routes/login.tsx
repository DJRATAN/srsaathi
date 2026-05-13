import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Sparkles, Mail, Lock } from "lucide-react";
import { z } from "zod";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — Atelier" },
      { name: "description", content: "Sign in to your Atelier studio to upload and sort wedding media." },
    ],
  }),
  component: Login,
});

const credSchema = z.object({
  email: z.string().trim().email("Invalid email").max(255),
  password: z.string().min(6, "At least 6 characters").max(100),
});

function Login() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) navigate({ to: "/" });
  }, [user, loading, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = credSchema.safeParse({ email, password });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setBusy(true);
    try {
      if (mode === "sign-in") {
        const { error } = await supabase.auth.signInWithPassword(parsed.data);
        if (error) throw error;
        toast.success("Welcome back");
        navigate({ to: "/" });
      } else {
        const { error } = await supabase.auth.signUp({
          ...parsed.data,
          options: { emailRedirectTo: `${window.location.origin}/` },
        });
        if (error) throw error;
        toast.success("Account created — check your email to confirm.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background text-foreground">
      {/* Left brand panel */}
      <div className="hidden lg:flex relative flex-col justify-between p-10 bg-gradient-to-br from-panel via-background to-background border-r border-border overflow-hidden">
        <div className="flex items-center gap-2">
          <div className="size-9 rounded-xl bg-accent flex items-center justify-center shadow-glow-accent">
            <Sparkles className="size-4 text-accent-foreground" />
          </div>
          <span className="font-bold tracking-tight">ATELIER</span>
        </div>
        <div className="relative z-10">
          <h2 className="font-serif italic text-5xl leading-tight max-w-md">
            Cull a thousand frames before lunch.
          </h2>
          <p className="text-muted-foreground mt-4 max-w-sm">
            The keyboard-first selection workspace for wedding photographers and editors.
          </p>
        </div>
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
          Studio Edition · v0.1
        </div>
        <div className="absolute -right-32 top-1/3 size-[28rem] rounded-full bg-accent/10 blur-3xl" />
      </div>

      {/* Form */}
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-2 mb-8">
            <div className="size-9 rounded-xl bg-accent flex items-center justify-center">
              <Sparkles className="size-4 text-accent-foreground" />
            </div>
            <span className="font-bold tracking-tight">ATELIER</span>
          </div>

          <div className="inline-flex p-1 bg-panel rounded-lg border border-border mb-6">
            <button
              type="button"
              onClick={() => setMode("sign-in")}
              className={`px-4 py-1.5 text-xs font-medium rounded-md transition ${mode === "sign-in" ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => setMode("sign-up")}
              className={`px-4 py-1.5 text-xs font-medium rounded-md transition ${mode === "sign-up" ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              Create account
            </button>
          </div>

          <h1 className="font-serif italic text-3xl">
            {mode === "sign-in" ? "Welcome back" : "Start your studio"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {mode === "sign-in"
              ? "Sign in to your projects."
              : "Create an account to upload and sort raw media."}
          </p>

          <form onSubmit={submit} className="mt-7 space-y-3">
            <label className="block">
              <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">Email</span>
              <div className="mt-1.5 flex items-center bg-panel border border-border rounded-lg px-3 focus-within:border-accent transition">
                <Mail className="size-4 text-muted-foreground" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="flex-1 bg-transparent outline-none px-2 py-2.5 text-sm"
                  placeholder="you@studio.com"
                />
              </div>
            </label>

            <label className="block">
              <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">Password</span>
              <div className="mt-1.5 flex items-center bg-panel border border-border rounded-lg px-3 focus-within:border-accent transition">
                <Lock className="size-4 text-muted-foreground" />
                <input
                  type="password"
                  required
                  autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="flex-1 bg-transparent outline-none px-2 py-2.5 text-sm"
                  placeholder="••••••••"
                />
              </div>
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 mt-2 rounded-lg bg-accent text-accent-foreground text-sm font-medium shadow-glow-accent hover:opacity-90 disabled:opacity-50 transition"
            >
              {busy ? "Please wait…" : mode === "sign-in" ? "Sign in" : "Create account"}
            </button>
          </form>

          <p className="text-[11px] text-muted-foreground mt-6 text-center">
            By continuing you agree to keep things tasteful.{" "}
            <Link to="/" className="text-accent hover:underline">Back home</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
