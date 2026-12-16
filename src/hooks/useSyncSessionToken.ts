"use client";
import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { storeToken, reduxAccessToken } from "@/redux/slice/authSlice";

/**
 * Keeps the Auth slice in step with the next-auth session.
 *
 * The session cookie is the source of truth; the Auth slice exists only because
 * apicall.ts reads the token straight from the store (it is not a component and
 * cannot call useSession). Since the slice is no longer persisted, it starts
 * empty on every load and has to be re-seeded here.
 *
 * Write-only by design: it never clears. The login pages dispatch storeToken
 * themselves before the SessionProvider has finished fetching, so clearing on
 * an "unauthenticated" status would race them and wipe a token that was just
 * set. Logout is handled explicitly by clearReduxData.
 */
export const useSyncSessionToken = () => {
  const { data: session, status } = useSession();
  const dispatch = useAppDispatch();
  const reduxToken = useAppSelector(reduxAccessToken);

  useEffect(() => {
    if (status !== "authenticated") return;

    const sessionToken = (session as { token?: string } | null)?.token;
    if (!sessionToken || sessionToken === reduxToken) return;

    const refreshToken =
      (session as { refreshToken?: string } | null)?.refreshToken ?? null;
    dispatch(storeToken({ token: sessionToken, refreshToken }));
  }, [session, status, reduxToken, dispatch]);
};
