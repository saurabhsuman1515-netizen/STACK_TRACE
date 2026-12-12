import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase/client";
import { clearMonitoringState, trackRegistration } from "@/lib/monitoring";

export interface AuthUser {
  id: string;
  email: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  /** True until the first session check completes. */
  loading: boolean;
  demo: boolean;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string, fullName: string): Promise<{ needsEmailConfirmation: boolean }>;
  signOut(): Promise<void>;
  deleteAccount(): Promise<void>;
  resetPassword(email: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const DEMO_KEY = "stacktrace-demo-user";

/** Turns Supabase errors into messages a student can act on. */
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "That email and password don't match. Check them and try again.";
  if (m.includes("already registered") || m.includes("already been registered")) return "An account with this email already exists. Try signing in instead.";
  if (m.includes("email not confirmed")) return "Please confirm your email first. Check your inbox for the link.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Please wait a minute and try again.";
  if (m.includes("failed to fetch") || m.includes("network")) return "Can't reach the server. Check your connection and try again.";
  if (m.includes("password")) return message;
  return "Something went wrong. Please try again.";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      try {
        const raw = localStorage.getItem(DEMO_KEY);
        if (raw) setUser(JSON.parse(raw));
      } catch { /* ignore */ }
      setLoading(false);
      return;
    }
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const u = data.session?.user;
      setUser(u ? { id: u.id, email: u.email ?? "" } : null);
      setLoading(false);
    });
    // Fires on sign-in, sign-out, token refresh and when an expired session is detected.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      setUser(u ? { id: u.id, email: u.email ?? "" } : null);
    });
    return () => { active = false; sub.subscription.unsubscribe(); };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      const demoUser = { id: "demo-user", email };
      localStorage.setItem(DEMO_KEY, JSON.stringify(demoUser));
      setUser(demoUser);
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(friendlyAuthError(error.message));
  }, []);

  const signUp = useCallback(async (email: string, password: string, fullName: string) => {
    if (!supabase) {
      const demoUser = { id: "demo-user", email };
      localStorage.setItem(DEMO_KEY, JSON.stringify(demoUser));
      localStorage.setItem("stacktrace-demo-name", fullName);
      setUser(demoUser);
      trackRegistration();
      return { needsEmailConfirmation: false };
    }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName }, emailRedirectTo: `${window.location.origin}/dashboard` },
    });
    if (error) throw new Error(friendlyAuthError(error.message));
    trackRegistration();
    // With email confirmation enabled there is no session until the link is clicked.
    return { needsEmailConfirmation: !data.session };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) {
      localStorage.removeItem(DEMO_KEY);
      setUser(null);
      return;
    }
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(friendlyAuthError(error.message));
    setUser(null);
  }, []);

  const deleteAccount = useCallback(async () => {
    if (!supabase) {
      localStorage.removeItem(DEMO_KEY);
      localStorage.removeItem("stacktrace-demo-name");
      localStorage.removeItem("stacktrace-demo-v1");
      for (let index = localStorage.length - 1; index >= 0; index--) {
        const key = localStorage.key(index);
        if (key?.startsWith("stacktrace-pending-answer:")) localStorage.removeItem(key);
      }
      clearMonitoringState();
      setUser(null);
      return;
    }
    const { error } = await supabase.functions.invoke("delete-account");
    if (error) throw new Error("We couldn't delete your account. Check your connection and try again.");
    clearMonitoringState();
    const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
    setUser(null);
    if (signOutError) throw new Error("Your account was deleted, but this tab couldn't clear its local sign-in. Close the tab before continuing.");
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    if (!supabase) return; // nothing to send in demo mode
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/settings` });
    if (error) throw new Error(friendlyAuthError(error.message));
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    if (!supabase) return;
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new Error(friendlyAuthError(error.message));
  }, []);

  const value = useMemo(
    () => ({ user, loading, demo: !isSupabaseConfigured, signIn, signUp, signOut, deleteAccount, resetPassword, updatePassword }),
    [user, loading, signIn, signUp, signOut, deleteAccount, resetPassword, updatePassword],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
