import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/ui/primitives";
import { ThemeToggle } from "./ThemeToggle";
import { useAuth } from "@/context/AuthContext";

export function PublicLayout() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const goTo = (id: string) => {
    setOpen(false);
    if (location.pathname !== "/") navigate("/");
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }), 60);
  };

  const links = (
    <>
      <NavLink to="/features" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2 text-sm font-medium hover:bg-slate-500/10">Features</NavLink>
      <button onClick={() => goTo("how-it-works")} className="rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-slate-500/10">How it works</button>
      <NavLink to="/about" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2 text-sm font-medium hover:bg-slate-500/10">About</NavLink>
    </>
  );

  return (
    <div className="min-h-screen">
      <header className="glass hairline sticky top-0 z-50 border-b">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/" aria-label="StackTrace home"><Logo /></Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">{links}</nav>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            {user ? (
              <Link to="/dashboard" className="btn-primary">Open dashboard</Link>
            ) : (
              <>
                <Link to="/login" className="btn-ghost hidden sm:inline-flex">Login</Link>
                <Link to="/register" className="btn-primary hidden sm:inline-flex">Get started</Link>
              </>
            )}
            <button className="btn-ghost !px-2.5 md:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {open && (
          <div className="hairline flex flex-col gap-1 border-t p-3 md:hidden">
            {links}
            {!user && (<><Link to="/login" onClick={() => setOpen(false)} className="btn-outline mt-2">Login</Link><Link to="/register" onClick={() => setOpen(false)} className="btn-primary">Get started</Link></>)}
          </div>
        )}
      </header>

      <Outlet />

      <footer className="hairline mt-24 border-t">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-4">
          <div className="md:col-span-2">
            <Logo />
            <p className="mt-3 max-w-sm text-sm text-muted-fg">Debug your knowledge, not your confidence. An academic prerequisite diagnosis platform for Computer Science students.</p>
          </div>
          <div>
            <p className="label-mono mb-3">Product</p>
            <ul className="space-y-2 text-sm"><li><Link to="/features" className="hover:text-brand">Features</Link></li><li><Link to="/about" className="hover:text-brand">About</Link></li><li><Link to="/register" className="hover:text-brand">Get started</Link></li><li><Link to="/privacy" className="hover:text-brand">Privacy</Link></li><li><Link to="/terms" className="hover:text-brand">Terms</Link></li></ul>
          </div>
          <div>
            <p className="label-mono mb-3">Account</p>
            <ul className="space-y-2 text-sm"><li><Link to="/login" className="hover:text-brand">Login</Link></li><li><Link to="/forgot-password" className="hover:text-brand">Reset password</Link></li></ul>
          </div>
        </div>
        <div className="hairline border-t py-4 text-center text-xs text-muted-fg">© {new Date().getFullYear()} StackTrace. Diagnoses are evidence-based estimates from short quizzes, not guarantees of understanding.</div>
      </footer>
    </div>
  );
}
