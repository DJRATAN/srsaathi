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
      { title: "Sign in — SRsaathi" },
      { name: "description", content: "Sign in to your SRsaathi workspace." },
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

  const searchParams =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const companyParam = searchParams?.get("company")?.trim() || "";
  const emailParam = searchParams?.get("email")?.trim() || "";
  const rawNextParam = searchParams?.get("next")?.trim() || "";
  const nextPath =
    rawNextParam.startsWith("/") && !rawNextParam.startsWith("//") ? rawNextParam : "";

  // ── Flow state ──────────────────────────────────────────────────────────
  const [step, setStep] = useState<"tenant" | "auth">(() =>
    companyParam ? "auth" : "tenant"
  );
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [search, setSearch] = useState("");
  const [didAutoResolveLink, setDidAutoResolveLink] = useState(false);

  // ── Auth form state ──────────────────────────────────────────────────────
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState(() => emailParam);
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
    enabled: step === "tenant" || !!companyParam,
  });

  // Resolve direct login link (?company=...&email=...)
  useEffect(() => {
    if (didAutoResolveLink || !companyParam || !companiesQuery.data) return;
    const match = companiesQuery.data.find(
      (c) => c.id === companyParam || (c.slug && c.slug === companyParam)
    );
    if (match) {
      setSelectedCompany(match);
      setStep("auth");
      if (emailParam) setEmail(emailParam);
    } else {
      setStep("tenant");
    }
    setDidAutoResolveLink(true);
  }, [companyParam, emailParam, companiesQuery.data, didAutoResolveLink]);

  const signedInDifferentAccount =
    !!user &&
    !!emailParam &&
    !!user.email &&
    user.email.toLowerCase() !== emailParam.toLowerCase();

  // ── Redirect if already authenticated ───────────────────────────────────
  useEffect(() => {
    if (!loading && user && !signedInDifferentAccount) {
      if (nextPath) {
        navigate({ to: nextPath as any });
      } else {
        redirectByRole(role);
      }
    }
  }, [user, role, loading, navigate, nextPath, signedInDifferentAccount]);

  // ── Helpers ──────────────────────────────────────────────────────────────
  function redirectByRole(r: string | null) {
    if (r === "super_admin") navigate({ to: "/super-admin" });
    else if (r === "company_admin") navigate({ to: "/admin" });
    else if (r === "staff") navigate({ to: "/manager" });
    else if (r === "employee") navigate({ to: "/employee" });
    else navigate({ to: "/projects" });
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
        if (nextPath) {
          navigate({ to: nextPath as any });
        } else {
          redirectByRole(profile?.role ?? null);
        }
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
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <div className="size-16 rounded-2xl bg-white border border-border flex items-center justify-center shadow-elevated overflow-hidden animate-pulse">
          <img src="/android-chrome-512x512.png" alt="SRsaathi" className="size-full object-contain p-1.5" />
        </div>
      </div>
    );
  }

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen grid lg:grid-cols-[1fr_1fr] bg-background text-foreground">
      {/* ── Left brand panel (desktop only) ──────────────────────────────── */}
      <aside className="hidden lg:flex relative flex-col justify-between p-10 bg-gradient-dark text-white border-r border-dark-border overflow-hidden">
        {/* Brand mark */}
        <Link to="/" className="inline-flex items-center gap-3 z-10 relative w-fit rounded-2xl bg-white px-4 py-2 shadow-elevated hover:opacity-95 transition-opacity">
          <img src="/navbar_logo.svg" alt="SRsaathi" className="h-9 w-auto object-contain" />
        </Link>

        {/* Central copy */}
        <div className="relative z-10 space-y-4">
          <h2 className="font-serif italic text-5xl leading-tight max-w-md text-white">
            {step === "tenant"
              ? "Find your workspace."
              : selectedCompany
              ? `Welcome to\n${selectedCompany.name}.`
              : "Platform Administration."}
          </h2>
          <p className="text-white/75 max-w-sm text-sm leading-relaxed">
            {step === "tenant"
              ? "Select your photography studio or organization to access your private workspace."
              : "Sign in to continue to your secure studio dashboard."}
          </p>

          {/* Selected company badge */}
          {step === "auth" && selectedCompany && (
            <div className="mt-6 inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-white/10 border border-brand-gold/40 text-[#F4C66A] text-sm font-medium">
              <Building2 className="size-4 shrink-0" />
              {selectedCompany.name}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="text-[10px] uppercase tracking-widest text-white/60 z-10 relative">
          SRsaathi · Studio &amp; Client Portal
        </div>

        {/* Decorative glow orb */}
        <div className="absolute -right-40 top-1/3 size-[32rem] rounded-full bg-brand-secondary/20 blur-3xl pointer-events-none" />
        <div className="absolute -left-24 bottom-0 size-64 rounded-full bg-brand-gold/15 blur-2xl pointer-events-none" />
      </aside>

      {/* ── Right form area ───────────────────────────────────────────────── */}
      <main className="flex items-center justify-center p-6 bg-background">
        <div className="w-full max-w-sm space-y-8">

          {/* Mobile brand mark */}
          <div className="flex items-center justify-between gap-2">
            <Link to="/" className="flex items-center lg:hidden rounded-xl bg-white border border-border px-3 py-1.5 shadow-sm">
              <img src="/navbar_logo.svg" alt="SRsaathi" className="h-7 w-auto object-contain" />
            </Link>
            <Link
              to="/"
              className="text-xs font-semibold text-brand-primary hover:text-brand-secondary transition-colors ml-auto"
            >
              ← Back to Home
            </Link>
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

              {/* Active session mismatch banner when opening a client's direct link */}
              {signedInDifferentAccount && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-50 p-3.5 text-xs space-y-2">
                  <p className="text-amber-900 leading-relaxed">
                    Currently signed in as <strong className="font-mono">{user?.email}</strong>. Sign out to continue as{" "}
                    <strong className="font-mono">{emailParam}</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => supabase.auth.signOut()}
                    className="px-3 py-1.5 rounded-lg bg-amber-200/70 hover:bg-amber-200 text-amber-950 font-semibold transition"
                  >
                    Sign out &amp; switch account
                  </button>
                </div>
              )}

              {/* Company context pill */}
              {selectedCompany && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-muted border border-border w-fit">
                  <Building2 className="size-3.5 text-brand-primary shrink-0" />
                  <span className="text-xs font-semibold text-brand-primary truncate max-w-[200px]">
                    {selectedCompany.name}
                  </span>
                </div>
              )}

              {/* Mode tabs */}
              <div className="inline-flex p-1 bg-surface rounded-lg border border-border">
                <button
                  type="button"
                  onClick={() => setMode("sign-in")}
                  className={`px-4 py-1.5 text-xs font-medium rounded-md transition-all ${
                    mode === "sign-in"
                      ? "bg-brand-primary text-white shadow-sm"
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
                      ? "bg-brand-primary text-white shadow-sm"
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
                  className="w-full py-3 mt-1 rounded-lg bg-gradient-brand text-white text-sm font-semibold shadow-glow-accent hover:opacity-95 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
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
            <Link to="/" className="text-brand-secondary font-medium hover:underline underline-offset-2">
              Back home
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
