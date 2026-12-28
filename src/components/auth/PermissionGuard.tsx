import React, { ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";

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
          <div className="size-10 rounded-xl bg-white flex items-center justify-center animate-pulse overflow-hidden shadow-glow-accent">
            <img src="/logo.png" alt="SRsaathi" className="size-full object-contain p-1.5" />
          </div>
          <p className="text-xs text-muted-foreground uppercase tracking-widest font-bold">Loading...</p>
        </div>
      </div>
    );
  }

  if (role === "super_admin") {
    return <>{children}</>;
  }

  if (!role || !allowedRoles.includes(role as UserRole)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
