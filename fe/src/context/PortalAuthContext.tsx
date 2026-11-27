"use client";
import { createContext, useContext, useEffect, useState } from "react";
import type { CurrentUser, LoginPayload } from "@/interface/Auth/Auth.interface";
import { portalLogin, portalLogout, portalSession } from "@/apis/portalAuthApis";

type PortalAuth = {
  user: CurrentUser | null; loading: boolean;
  signIn: (payload: LoginPayload) => Promise<void>; signOut: () => Promise<void>;
};
const Context = createContext<PortalAuth | null>(null);
export function PortalAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    portalSession().then(value => { if (active) setUser(value); }).catch(() => {
      // Public content stays available when authentication is temporarily down.
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  async function signIn(payload: LoginPayload) { setUser(await portalLogin(payload)); }
  async function signOut() { await portalLogout(); setUser(null); }
  return <Context.Provider value={{ user, loading, signIn, signOut }}>{children}</Context.Provider>;
}
export function usePortalAuth() {
  const value = useContext(Context);
  if (!value) throw new Error("PortalAuthProvider is required");
  return value;
}
