"use client";
import { useSessionExpiration } from "@/hooks/useSessionExpiration";
import { useSyncGuestCartOnLogin } from "@/hooks/useSyncGuestCartOnLogin";
import { useIdleLogout } from "@/hooks/useIdleLogout";
import { useSyncSessionToken } from "@/hooks/useSyncSessionToken";
import { ReactNode } from "react";

export default function LayoutContent({ children }: { children: ReactNode }) {
  // Re-seed the Auth slice from the session on every load. The slice is not
  // persisted, so apicall.ts has no token until this runs.
  useSyncSessionToken();

  // Monitor session expiration and redirect to home when session ends
  useSessionExpiration();

  // Sync guest cart to backend when user logs in
  useSyncGuestCartOnLogin();

  // Auto-logout after 30 minutes of inactivity (users and admins)
  useIdleLogout();

  return <>{children}</>;
}
