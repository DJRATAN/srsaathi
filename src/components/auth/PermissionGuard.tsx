import React, { ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Sparkles } from "lucide-react";

type UserRole = "super_admin" | "company_admin" | "staff" | "employee" | "client";

interface PermissionGuardProps {
  children: ReactNode;
  allowedRoles: UserRole[];
  fallback?: ReactNode;
}

export function PermissionGuard({
  children,
  allowedRoles,
  fallback = null,
}: PermissionGuardProps) {
  const { role, loading } = useAuth();

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Sparkles className="size-6 animate-pulse text-accent" />
          <p className="text-xs text-muted-foreground uppercase tracking-widest font-bold">Loading...</p>
        </div>
      </div>
    );
  }

  if (!role || !allowedRoles.includes(role as UserRole)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
