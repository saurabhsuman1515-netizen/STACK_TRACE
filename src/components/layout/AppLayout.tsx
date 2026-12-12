import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Activity, History, LayoutDashboard, LogOut, Map, Menu, Moon, Network, Settings, Sun, User, X, Stethoscope, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useToast } from "@/context/ToastContext";
import { useProfile } from "@/hooks/useData";
import { ErrorBoundary, ErrorState, Logo, PageSkeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/diagnose", label: "Diagnose", icon: Stethoscope },
  { to: "/knowledge-map", label: "Knowledge map", icon: Map },
  { to: "/subjects", label: "Subjects", icon: Network },
  { to: "/history", label: "History", icon: History },
  { to: "/classes", label: "Classes", icon: Users },
  { to: "/profile", label: "Profile", icon: User },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  return (
    <button onClick={toggle} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} className={cn("btn-ghost !px-2.5", className)}>
      {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

function ProfileMenu() {
  const { user, signOut } = useAuth();
  const toast = useToast();
  const { data: profile } = useProfile();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, []);
  const name = profile?.fullName || user?.email || "Student";
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label="Account menu" className="flex items-center gap-2 rounded-xl p-1.5 hover:bg-slate-500/10">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-brand font-semibold text-white">{name.slice(0, 1).toUpperCase()}</span>
      </button>
      {open && (
        <div role="menu" className="card-solid absolute right-0 z-50 mt-2 w-56 rounded-2xl p-1.5 shadow-glass">
          <div className="px-3 py-2"><p className="truncate text-sm font-semibold">{name}</p><p className="truncate text-xs text-muted-fg">{user?.email}</p></div>
          <Link role="menuitem" to="/profile" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-slate-500/10"><User className="h-4 w-4" />Profile</Link>
          <Link role="menuitem" to="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-slate-500/10"><Settings className="h-4 w-4" />Settings</Link>
          <button role="menuitem" onClick={async () => {
            try { await signOut(); navigate("/"); }
            catch { toast.show("Couldn't sign out. Check your connection and try again.", "error"); }
          }} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-alert hover:bg-alert/10"><LogOut className="h-4 w-4" />Sign out</button>
        </div>
      )}
    </div>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const { data: profile } = useProfile();
  return (
    <nav className="space-y-1" aria-label="Main">
      {[...NAV, ...(profile?.role === "instructor" ? [{ to: "/instructor", label: "Instructor", icon: Stethoscope }] : []), ...(profile?.role === "admin" ? [{ to: "/admin", label: "Admin editor", icon: Settings }] : [])].map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) => cn("flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium transition", isActive ? "bg-brand/15 text-brand" : "text-muted-fg hover:bg-slate-500/10 hover:text-[var(--fg)]")}
        >
          <Icon className="h-5 w-5" />{label}
        </NavLink>
      ))}
    </nav>
  );
}

/** Authenticated shell: guards routes, redirects to onboarding, provides sidebar and mobile drawer. */
export function AppLayout() {
  const { user, loading } = useAuth();
  const profileQuery = useProfile();
  const { data: profile, isLoading: profileLoading, isError } = profileQuery;
  const location = useLocation();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => setDrawer(false), [location.pathname]);

  if (loading) return <div className="p-6"><PageSkeleton /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (profileLoading) return <div className="p-6"><PageSkeleton /></div>;
  if (isError) return <div className="p-6"><ErrorState message="We couldn't verify your profile. Check your connection and try again." onRetry={() => profileQuery.refetch()} /></div>;
  if (!isError && (!profile || !profile.onboarded) && location.pathname !== "/onboarding") return <Navigate to="/onboarding" replace />;

  return (
    <div className="min-h-screen md:grid md:grid-cols-[16rem_1fr]">
      <aside className="hairline sticky top-0 hidden h-screen flex-col border-r p-4 md:flex">
        <Link to="/dashboard" className="mb-6 px-2"><Logo /></Link>
        <NavLinks />
        <p className="mt-auto px-2 text-xs text-muted-fg">Diagnoses are evidence-based estimates, not guarantees.</p>
      </aside>

      <div className="min-w-0">
        <header className="glass hairline sticky top-0 z-40 flex h-14 items-center justify-between border-b px-3 md:px-6">
          <button className="btn-ghost !px-2.5 md:hidden" aria-label="Open navigation menu" onClick={() => setDrawer(true)}><Menu className="h-5 w-5" /></button>
          <Link to="/dashboard" className="md:hidden"><Logo className="text-base" /></Link>
          <div className="hidden items-center gap-2 text-sm text-muted-fg md:flex"><Activity className="h-4 w-4 text-brand" />Debug your knowledge, not your confidence.</div>
          <div className="flex items-center gap-1"><ThemeToggle /><ProfileMenu /></div>
        </header>

        <main className="mx-auto w-full max-w-6xl p-4 md:p-8">
          <ErrorBoundary key={location.pathname}><Outlet /></ErrorBoundary>
        </main>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-[60] md:hidden">
          <div className="absolute inset-0 bg-navy/50 backdrop-blur-sm" onClick={() => setDrawer(false)} aria-hidden />
          <div className="card-solid absolute inset-y-0 left-0 w-72 max-w-[85vw] p-4 shadow-glass" role="dialog" aria-modal="true" aria-label="Navigation">
            <div className="mb-6 flex items-center justify-between">
              <Logo />
              <button className="btn-ghost !px-2.5" aria-label="Close navigation menu" onClick={() => setDrawer(false)}><X className="h-5 w-5" /></button>
            </div>
            <NavLinks onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
