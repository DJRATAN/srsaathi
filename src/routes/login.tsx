import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import {
  Sparkles,
  Mail,
  Lock,
  Building2,
  Search,
  ArrowRight,
  ShieldCheck,
  Eye,
  EyeOff,
  AlertCircle,
} from "lucide-react";
import { z } from "zod";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — TenantHub" },
      { name: "description", content: "Sign in to your TenantHub workspace." },
    ],
  }),
  component: Login,
});

// ---------------------------------------------------------------------------
// Validation schema
// ---------------------------------------------------------------------------
const credSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").max(255),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
});

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
type Company = {
  id: string;
  name: string;
  company_type: string | null;
  logo_url: string | null;
  slug: string | null;
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
function Login() {
  const { user, role, loading } = useAuth();
  const navigate = useNavigate();

  // ── Flow state ──────────────────────────────────────────────────────────
  const [step, setStep] = useState<"tenant" | "auth">("tenant");
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [search, setSearch] = useState("");

  // ── Auth form state ──────────────────────────────────────────────────────
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  // ── Fetch companies ──────────────────────────────────────────────────────
  const companiesQuery = useQuery({
    queryKey: ["login-companies"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, name, company_type, logo_url, slug")
        .order("name");
      if (error) throw error;
      return data as Company[];
    },
    staleTime: 1000 * 60 * 5, // 5 min
    enabled: step === "tenant",
  });

  // ── Redirect if already authenticated ───────────────────────────────────
  useEffect(() => {
    if (!loading && user) {
      redirectByRole(role);
    }
  }, [user, role, loading, navigate]);

  // ── Helpers ──────────────────────────────────────────────────────────────
  function redirectByRole(r: string | null) {
    if (r === "super_admin") navigate({ to: "/super-admin" });
    else if (r === "company_admin") navigate({ to: "/admin" });
    else if (r === "staff") navigate({ to: "/manager" });
    else navigate({ to: "/employee" });
  }

  const filteredCompanies = (companiesQuery.data ?? []).filter((c) =>
    c.name.toLowerCase().includes(search.toLowerCase())
  );

  const handleSelectCompany = (company: Company) => {
    setSelectedCompany(company);
    setStep("auth");
  };

  const handleSuperAdminBypass = () => {
    setSelectedCompany(null);
    setStep("auth");
  };

  // ── Submit ───────────────────────────────────────────────────────────────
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
        const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
        if (error) throw error;

        // Fetch profile to verify company membership
        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("role, company_id")
          .eq("id", data.user.id)
          .single();

        if (profileError) throw profileError;

        if (profile && profile.role !== "super_admin") {
          // Non-super-admins must have used the tenant selector
          if (!selectedCompany) {
            await supabase.auth.signOut();
            toast.error("Please select your company to continue.");
            setStep("tenant");
            return;
          }
          // Company must match
          if (profile.company_id !== selectedCompany.id) {
            await supabase.auth.signOut();
            toast.error(`Access denied — you are not a member of ${selectedCompany.name}.`);
            return;
          }
        }

        toast.success("Welcome back!");
        redirectByRole(profile?.role ?? null);
      } else {
        // Sign-up
        const { error } = await supabase.auth.signUp({
          ...parsed.data,
          options: {
            emailRedirectTo: `${window.location.origin}/`,
            data: {
              company_id: selectedCompany?.id,
              display_name: email.split("@")[0],
            },
          },
        });
        if (error) throw error;
        toast.success("Account created — check your email to confirm your address.");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong. Please try again.";
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  // ── Early return while auth loads ────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Sparkles className="size-6 text-accent animate-pulse" />
      </div>
    );
  }

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen grid lg:grid-cols-[1fr_1fr] bg-background text-foreground">
      {/* ── Left brand panel (desktop only) ──────────────────────────────── */}
      <aside className="hidden lg:flex relative flex-col justify-between p-10 bg-gradient-to-br from-[oklch(0.16_0.03_295)] via-background to-background border-r border-border overflow-hidden">
        {/* Brand mark */}
        <div className="flex items-center gap-3 z-10 relative">
          <div className="size-10 rounded-xl bg-accent flex items-center justify-center shadow-glow-accent">
            <Sparkles className="size-5 text-accent-foreground" />
          </div>
          <span className="text-xl font-bold tracking-tight">TenantHub</span>
        </div>

        {/* Central copy */}
        <div className="relative z-10 space-y-4">
          <h2 className="font-serif italic text-5xl leading-tight max-w-md">
            {step === "tenant"
              ? "Find your workspace."
              : selectedCompany
              ? `Welcome to\n${selectedCompany.name}.`
              : "Platform Administration."}
          </h2>
          <p className="text-muted-foreground max-w-sm text-sm leading-relaxed">
            {step === "tenant"
              ? "Select your company to access your private, multi-tenant workspace."
              : "Sign in to continue to your secure dashboard."}
          </p>

          {/* Selected company badge */}
          {step === "auth" && selectedCompany && (
            <div className="mt-6 inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-accent/10 border border-accent/20 text-accent text-sm font-medium">
              <Building2 className="size-4 shrink-0" />
              {selectedCompany.name}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground z-10 relative">
          TenantHub · Multi-Tenant SaaS · v1.0
        </div>

        {/* Decorative glow orb */}
        <div className="absolute -right-40 top-1/3 size-[32rem] rounded-full bg-accent/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-24 bottom-0 size-64 rounded-full bg-accent/5 blur-2xl pointer-events-none" />
      </aside>

      {/* ── Right form area ───────────────────────────────────────────────── */}
      <main className="flex items-center justify-center p-6 bg-background">
        <div className="w-full max-w-sm space-y-8">

          {/* Mobile brand mark */}
          <div className="flex items-center gap-2 lg:hidden">
            <div className="size-8 rounded-lg bg-accent flex items-center justify-center">
              <Sparkles className="size-4 text-accent-foreground" />
            </div>
            <span className="font-bold tracking-tight">TenantHub</span>
          </div>

          {/* ── STEP: Tenant selection ──────────────────────────────────── */}
          {step === "tenant" ? (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <header className="space-y-1.5">
                <h1 className="font-serif italic text-4xl">Select Company</h1>
                <p className="text-sm text-muted-foreground">
                  Which company or studio are you signing in to?
                </p>
              </header>

              {/* Search */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search companies…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  autoFocus
                  className="w-full bg-panel border border-border rounded-xl pl-10 pr-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:border-accent/60 transition-colors"
                />
              </div>

              {/* Company list */}
              <div className="grid grid-cols-1 gap-2 max-h-72 overflow-y-auto scrollbar-hide pr-0.5">
                {companiesQuery.isLoading ? (
                  <div className="py-10 text-center text-muted-foreground flex flex-col items-center gap-3">
                    <Sparkles className="size-5 animate-pulse text-accent" />
                    <span className="text-xs font-medium uppercase tracking-widest">
                      Loading…
                    </span>
                  </div>
                ) : companiesQuery.isError ? (
                  <div className="py-8 text-center flex flex-col items-center gap-2 text-destructive border border-dashed border-destructive/30 rounded-xl">
                    <AlertCircle className="size-5" />
                    <p className="text-xs">Failed to load companies.</p>
                  </div>
                ) : filteredCompanies.length === 0 ? (
                  <div className="py-10 text-center text-muted-foreground border border-dashed border-border rounded-xl">
                    <Building2 className="size-5 mx-auto mb-2 opacity-40" />
                    <p className="text-sm italic">
                      {search ? `No results for "${search}"` : "No companies found."}
                    </p>
                  </div>
                ) : (
                  filteredCompanies.map((company) => (
                    <button
                      key={company.id}
                      onClick={() => handleSelectCompany(company)}
                      className="group flex items-center justify-between p-4 bg-panel border border-border rounded-xl hover:border-accent/50 hover:bg-panel-elevated transition-all text-left focus-visible:outline-none focus-visible:border-accent/60"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Logo or initial avatar */}
                        <div className="size-10 shrink-0 rounded-lg border border-border overflow-hidden flex items-center justify-center bg-background group-hover:scale-105 transition-transform">
                          {company.logo_url ? (
                            <img
                              src={company.logo_url}
                              alt={company.name}
                              className="size-full object-cover"
                            />
                          ) : (
                            <span className="font-serif italic text-accent font-medium">
                              {company.name.charAt(0).toUpperCase()}
                            </span>
                          )}
                        </div>

                        <div className="min-w-0">
                          <p className="font-medium text-foreground truncate">{company.name}</p>
                          <p className="text-[10px] uppercase tracking-widest text-muted-foreground truncate">
                            {company.company_type ?? "Organisation"}
                          </p>
                        </div>
                      </div>

                      <ArrowRight className="size-4 shrink-0 ml-2 text-muted-foreground group-hover:text-accent transition-colors" />
                    </button>
                  ))
                )}
              </div>

              {/* Platform admin bypass */}
              <div className="pt-4 border-t border-border">
                <button
                  onClick={handleSuperAdminBypass}
                  className="w-full flex items-center justify-center gap-2 text-[10px] uppercase tracking-widest font-bold text-muted-foreground hover:text-accent transition-colors py-1"
                >
                  <ShieldCheck className="size-3.5" />
                  Platform Administrator Login
                </button>
              </div>
            </div>
          ) : (
            /* ── STEP: Auth form ─────────────────────────────────────────── */
            <div className="animate-in fade-in slide-in-from-right-4 duration-500 space-y-6">
              {/* Back link */}
              <button
                onClick={() => setStep("tenant")}
                className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest font-bold text-muted-foreground hover:text-accent transition-colors"
              >
                <ArrowRight className="size-3 rotate-180" />
                {selectedCompany ? "Change Company" : "Back"}
              </button>

              {/* Company context pill */}
              {selectedCompany && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-accent/10 border border-accent/20 w-fit">
                  <Building2 className="size-3.5 text-accent shrink-0" />
                  <span className="text-xs font-medium text-accent truncate max-w-[200px]">
                    {selectedCompany.name}
                  </span>
                </div>
              )}

              {/* Mode tabs */}
              <div className="inline-flex p-1 bg-panel rounded-lg border border-border">
                <button
                  type="button"
                  onClick={() => setMode("sign-in")}
                  className={`px-4 py-1.5 text-xs font-medium rounded-md transition-all ${
                    mode === "sign-in"
                      ? "bg-accent text-accent-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setMode("sign-up")}
                  className={`px-4 py-1.5 text-xs font-medium rounded-md transition-all ${
                    mode === "sign-up"
                      ? "bg-accent text-accent-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Sign Up
                </button>
              </div>

              {/* Heading */}
              <div className="space-y-1">
                <h1 className="font-serif italic text-3xl">
                  {mode === "sign-in"
                    ? "Welcome back"
                    : selectedCompany
                    ? `Join ${selectedCompany.name}`
                    : "Create Account"}
                </h1>
                <p className="text-sm text-muted-foreground">
                  {mode === "sign-in"
                    ? selectedCompany
                      ? `Sign in to your ${selectedCompany.name} workspace.`
                      : "Sign in as platform administrator."
                    : selectedCompany
                    ? `Create an account to join ${selectedCompany.name}.`
                    : "Create a new account."}
                </p>
              </div>

              {/* Form */}
              <form onSubmit={submit} className="space-y-4" noValidate>
                {/* Email */}
                <label className="block">
                  <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">
                    Email
                  </span>
                  <div className="mt-1.5 flex items-center bg-panel border border-border rounded-lg px-3 focus-within:border-accent/60 transition-colors">
                    <Mail className="size-4 text-muted-foreground shrink-0" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="flex-1 bg-transparent outline-none px-2.5 py-3 text-sm placeholder:text-muted-foreground"
                      placeholder="you@company.com"
                    />
                  </div>
                </label>

                {/* Password */}
                <label className="block">
                  <span className="text-[10px] uppercase tracking-widest font-bold text-muted-foreground">
                    Password
                  </span>
                  <div className="mt-1.5 flex items-center bg-panel border border-border rounded-lg px-3 focus-within:border-accent/60 transition-colors">
                    <Lock className="size-4 text-muted-foreground shrink-0" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="flex-1 bg-transparent outline-none px-2.5 py-3 text-sm placeholder:text-muted-foreground"
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="text-muted-foreground hover:text-foreground transition-colors ml-1 shrink-0"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="size-4" />
                      ) : (
                        <Eye className="size-4" />
                      )}
                    </button>
                  </div>
                </label>

                {/* Submit */}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 mt-1 rounded-lg bg-accent text-accent-foreground text-sm font-semibold shadow-glow-accent hover:opacity-90 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  {busy
                    ? "Please wait…"
                    : mode === "sign-in"
                    ? "Sign In"
                    : "Create Account"}
                </button>
              </form>
            </div>
          )}

          {/* Footer */}
          <p className="text-[11px] text-muted-foreground text-center leading-relaxed">
            By continuing you agree to the platform terms of service.{" "}
            <Link to="/" className="text-accent hover:underline underline-offset-2">
              Back home
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
