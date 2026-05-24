import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

type AuthState = {
  session: Session | null;
  user: User | null;
  role: string | null;
  companyId: string | null;
  loading: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const fetchRole = async (userId: string) => {
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("role, company_id")
          .eq("id", userId)
          .single();
        if (mounted) {
          if (!error && data) {
            setRole(data.role);
            setCompanyId(data.company_id);
          } else {
            setRole(null);
            setCompanyId(null);
          }
        }
      } catch (e) {
        if (mounted) {
          setRole(null);
          setCompanyId(null);
        }
      }
    };

    const handleAuth = async (s: Session | null) => {
      if (!mounted) return;
      setSession(s);
      if (s?.user) {
        await fetchRole(s.user.id);
      } else {
        setRole(null);
      }
      setLoading(false);
    };

    // 1. Initial check
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      handleAuth(s);
    });

    // 2. Listen for changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
      handleAuth(s);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ session, user: session?.user ?? null, role, companyId, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
