import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const SUPER_ADMIN_COMPANY_KEY = "srsaathi_super_admin_company_id";

type AuthState = {
  session: Session | null;
  user: User | null;
  role: string | null;
  companyId: string | null;
  setActiveCompanyId: (id: string | null) => void;
  loading: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [profileCompanyId, setProfileCompanyId] = useState<string | null>(null);
  const [activeCompanyId, setActiveCompanyIdState] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(SUPER_ADMIN_COMPANY_KEY);
  });
  const [loading, setLoading] = useState(true);

  const setActiveCompanyId = (id: string | null) => {
    setActiveCompanyIdState(id);
    if (typeof window !== "undefined") {
      if (id) localStorage.setItem(SUPER_ADMIN_COMPANY_KEY, id);
      else localStorage.removeItem(SUPER_ADMIN_COMPANY_KEY);
    }
  };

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
            setProfileCompanyId(data.company_id);
          } else {
            setRole(null);
            setProfileCompanyId(null);
          }
        }
      } catch {
        if (mounted) {
          setRole(null);
          setProfileCompanyId(null);
        }
      }
    };

    const handleAuth = async (s: Session | null) => {
      if (!mounted) return;
      const nextUserId = s?.user?.id ?? null;
      if (prevUserIdRef.current !== null && prevUserIdRef.current !== nextUserId) {
        queryClient.clear();
      }
      prevUserIdRef.current = nextUserId;
      setSession(s);
      if (s?.user) {
        await fetchRole(s.user.id);
      } else {
        setRole(null);
        setProfileCompanyId(null);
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
    setActiveCompanyId(null);
    queryClient.clear();
    await supabase.auth.signOut();
  };

  const companyId = role === "super_admin" ? (activeCompanyId || profileCompanyId) : profileCompanyId;

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        role,
        companyId,
        setActiveCompanyId,
        loading,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
