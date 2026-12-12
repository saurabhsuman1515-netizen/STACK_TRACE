import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { repo } from "@/lib/data";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useToast } from "@/context/ToastContext";
import { useProfile } from "@/hooks/useData";
import { ErrorState, GlassCard, Logo, PageSkeleton } from "@/components/ui/primitives";
import { ProfileForm, type ProfileValues } from "./ProfileForm";

export function OnboardingPage() {
  const { user } = useAuth();
  const profileQuery = useProfile();
  const { data: profile, isLoading } = profileQuery;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  if (!user) return <Navigate to="/login" replace />;
  if (isLoading) return <div className="p-6"><PageSkeleton /></div>;
  if (profileQuery.isError) return <div className="mx-auto max-w-xl p-6"><ErrorState message="We couldn't load your profile. Check your connection and try again." onRetry={() => profileQuery.refetch()} /></div>;
  const demoName = (() => { try { return localStorage.getItem("stacktrace-demo-name") ?? ""; } catch { return ""; } })();
  return (
    <div className="mx-auto grid min-h-screen max-w-xl place-items-center p-4">
      <div className="w-full">
        <div className="mb-6 flex justify-center"><Logo /></div>
        <GlassCard className="!p-6 sm:!p-8">
          <p className="label-mono">Step 1 of 1</p>
          <h1 className="mt-1 text-2xl font-bold">Tell us about you</h1>
          <p className="mb-6 mt-1 text-sm text-muted-fg">This personalises your dashboard. You can change it later in Profile.</p>
          <ProfileForm
            initial={{ ...profile, fullName: profile?.fullName || demoName }}
            submitLabel="Finish setup"
            onSubmit={async (v: ProfileValues) => {
              try {
                await repo.saveProfile(user.id, { ...v, onboarded: true });
                await qc.invalidateQueries({ queryKey: ["profile"] });
                navigate("/dashboard", { replace: true });
              } catch { toast.show("Couldn't save your profile. Check your connection and try again.", "error"); }
            }}
          />
        </GlassCard>
      </div>
    </div>
  );
}

export function ProfilePage() {
  const { user } = useAuth();
  const profileQuery = useProfile();
  const { data: profile, isLoading } = profileQuery;
  const qc = useQueryClient();
  const toast = useToast();
  if (isLoading || !user) return <PageSkeleton />;
  if (profileQuery.isError) return <ErrorState message="We couldn't load your profile. Check your connection and try again." onRetry={() => profileQuery.refetch()} />;
  return (
    <div className="max-w-xl space-y-6">
      <header><p className="label-mono">Account</p><h1 className="mt-1 text-3xl font-bold">Profile</h1><p className="text-sm text-muted-fg">{user.email}</p></header>
      <GlassCard>
        <ProfileForm
          initial={profile ?? undefined}
          submitLabel="Save changes"
          onSubmit={async (v) => {
            try { await repo.saveProfile(user.id, v); await qc.invalidateQueries({ queryKey: ["profile"] }); toast.show("Profile saved.", "success"); }
            catch { toast.show("Couldn't save your profile. Check your connection and try again.", "error"); }
          }}
        />
      </GlassCard>
    </div>
  );
}

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { updatePassword, signOut, demo } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="max-w-xl space-y-6">
      <header><p className="label-mono">Preferences</p><h1 className="mt-1 text-3xl font-bold">Settings</h1></header>
      <GlassCard>
        <h2 className="font-semibold">Theme</h2>
        <div className="mt-3 flex gap-2" role="radiogroup" aria-label="Theme">
          {(["light", "dark"] as const).map((t) => (
            <button key={t} role="radio" aria-checked={theme === t} onClick={() => setTheme(t)} className={`btn-outline capitalize ${theme === t ? "!border-brand !bg-brand/10 text-brand" : ""}`}>{t}</button>
          ))}
        </div>
      </GlassCard>
      {!demo && (
        <GlassCard>
          <h2 className="font-semibold">Change password</h2>
          <form className="mt-3 flex flex-col gap-3 sm:flex-row" onSubmit={async (e) => {
            e.preventDefault();
            if (pw.length < 8) return toast.show("Use at least 8 characters.", "error");
            setBusy(true);
            try { await updatePassword(pw); setPw(""); toast.show("Password updated.", "success"); } catch (err) { toast.show((err as Error).message, "error"); } finally { setBusy(false); }
          }}>
            <input className="input" type="password" autoComplete="new-password" aria-label="New password" placeholder="New password" value={pw} onChange={(e) => setPw(e.target.value)} />
            <button className="btn-primary" disabled={busy}>Update</button>
          </form>
        </GlassCard>
      )}
      <GlassCard>
        <h2 className="font-semibold">Offline use</h2>
        <p className="mt-1 text-sm text-muted-fg">The app shell installs for faster loading and shows an offline page without a connection. Diagnostics, progress and the knowledge map need an internet connection, and private student data is never cached.</p>
      </GlassCard>
      <GlassCard>
        <button className="btn-outline" onClick={async () => {
          try { await signOut(); navigate("/"); }
          catch { toast.show("Couldn't sign out. Check your connection and try again.", "error"); }
        }}>Sign out</button>
        <p className="mt-3 text-xs text-muted-fg">Need help? <Link className="text-brand hover:underline" to="/about">About StackTrace</Link></p>
      </GlassCard>
    </div>
  );
}
