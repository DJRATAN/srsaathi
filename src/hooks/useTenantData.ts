// @ts-nocheck
import { useQuery } from "@tanstack/react-query";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";

export type RequestType = "leave" | "expense" | "access" | "other";
export type RequestStatus = "pending" | "approved" | "rejected";

export interface TenantRequest {
  id: string;
  company_id: string;
  user_id: string;
  type: RequestType;
  status: RequestStatus;
  manager_id: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface Department {
  id: string;
  company_id: string;
  name: string;
  manager_id: string | null;
  created_at: string;
}

export interface Subscription {
  id: string;
  company_id: string;
  stripe_customer_id: string | null;
  plan: string;
  status: string;
}

// ───────────────────────────────────────────────────────────────
// Re-usable hooks for tenant-scoped data
// All RLS policies on the server enforce company_id isolation,
// so these hooks don't need to manually filter by company_id
// (Supabase RLS handles it). We include it for explicit clarity.
// ───────────────────────────────────────────────────────────────

export function useDepartments() {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["tenant", companyId, "departments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("departments")
        .select("*, manager:profiles!manager_id(id, display_name, email)")
        .order("name");
      if (error) throw error;
      return data as (Department & { manager: { id: string; display_name: string; email: string } | null })[];
    },
    enabled: !!companyId,
  });
}

export function useAllRequests(statusFilter?: RequestStatus) {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["tenant", companyId, "all-requests", statusFilter],
    queryFn: async () => {
      let query = supabase
        .from("requests")
        .select("*, user:profiles!user_id(id, display_name, email), manager:profiles!manager_id(id, display_name, email)")
        .order("created_at", { ascending: false });
      if (statusFilter) query = query.eq("status", statusFilter);
      const { data, error } = await query;
      if (error) throw error;
      return data as (TenantRequest & { user: any; manager: any })[];
    },
    enabled: !!companyId,
  });
}

export function useMyRequests() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["tenant", "my-requests", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("requests")
        .select("*, manager:profiles!manager_id(id, display_name, email)")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as (TenantRequest & { manager: any })[];
    },
    enabled: !!user?.id,
  });
}

export function useSubmitRequest() {
  const qc = useQueryClient();
  const { companyId, user } = useAuth();
  return useMutation({
    mutationFn: async (payload: { type: RequestType; description?: string }) => {
      const { error } = await supabase.from("requests").insert({
        user_id: user!.id,
        company_id: companyId!,
        type: payload.type,
        description: payload.description ?? null,
        status: "pending",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tenant", "my-requests"] });
      qc.invalidateQueries({ queryKey: ["tenant", companyId, "all-requests"] });
    },
  });
}

export function useUpdateRequestStatus() {
  const qc = useQueryClient();
  const { companyId, user } = useAuth();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "approved" | "rejected" }) => {
      const { error } = await supabase
        .from("requests")
        .update({ status, manager_id: user?.id })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tenant", companyId, "all-requests"] });
      qc.invalidateQueries({ queryKey: ["tenant", "my-requests"] });
    },
  });
}

export function useSubscription() {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["tenant", companyId, "subscription"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("subscriptions")
        .select("*")
        .eq("company_id", companyId!)
        .maybeSingle();
      if (error) throw error;
      return data as Subscription | null;
    },
    enabled: !!companyId,
  });
}

export function useCompanyUsers() {
  const { companyId } = useAuth();
  return useQuery({
    queryKey: ["tenant", companyId, "users"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, email, display_name, role, created_at")
        .eq("company_id", companyId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!companyId,
  });
}
