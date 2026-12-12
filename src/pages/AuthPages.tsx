import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "@/context/AuthContext";
import { GlassCard, Logo } from "@/components/ui/primitives";

function Shell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="relative grid min-h-screen place-items-center p-4">
      <div className="grid-bg pointer-events-none absolute inset-0" aria-hidden />
      <div className="relative w-full max-w-md">
        <Link to="/" className="mb-6 flex justify-center" aria-label="StackTrace home"><Logo /></Link>
        <GlassCard className="!p-6 sm:!p-8">
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="mt-1 text-sm text-muted-fg">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </GlassCard>
      </div>
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {error && <span role="alert" className="mt-1 block text-xs text-alert">{error}</span>}
    </label>
  );
}

const loginSchema = z.object({ email: z.string().trim().email("Enter a valid email"), password: z.string().min(1, "Enter your password") });
export function LoginPage() {
  const { signIn, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema) });
  const from = (location.state as { from?: string } | null)?.from ?? "/dashboard";
  if (user) return <Navigate to={from} replace />;
  return (
    <Shell title="Welcome back" subtitle="Sign in to continue tracing your knowledge gaps.">
      <form className="space-y-4" noValidate onSubmit={handleSubmit(async (v) => {
        setError(null);
        try { await signIn(v.email, v.password); navigate(from, { replace: true }); } catch (e) { setError((e as Error).message); }
      })}>
        <Field label="Email" error={errors.email?.message}><input className="input" type="email" autoComplete="email" {...register("email")} /></Field>
        <Field label="Password" error={errors.password?.message}><input className="input" type="password" autoComplete="current-password" {...register("password")} /></Field>
        {error && <p role="alert" className="rounded-xl bg-alert/10 p-3 text-sm text-alert">{error}</p>}
        <button className="btn-primary w-full" disabled={isSubmitting}>{isSubmitting ? "Signing in…" : "Sign in"}</button>
        <div className="flex justify-between text-sm"><Link to="/forgot-password" className="text-brand hover:underline">Forgot password?</Link><Link to="/register" className="text-brand hover:underline">Create account</Link></div>
      </form>
    </Shell>
  );
}

const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(120),
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters").max(72),
});
export function RegisterPage() {
  const { signUp, user } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof registerSchema>>({ resolver: zodResolver(registerSchema) });
  if (user && !confirm) return <Navigate to="/dashboard" replace />;
  if (confirm) return (
    <Shell title="Check your inbox" subtitle="We sent you a confirmation link.">
      <p className="text-sm">Click the link in the email to activate your account, then <Link to="/login" className="text-brand hover:underline">sign in</Link>.</p>
    </Shell>
  );
  return (
    <Shell title="Create your account" subtitle="Find the prerequisite you're really missing.">
      <form className="space-y-4" noValidate onSubmit={handleSubmit(async (v) => {
        setError(null);
        try {
          const r = await signUp(v.email, v.password, v.fullName);
          if (r.needsEmailConfirmation) setConfirm(true); else navigate("/onboarding", { replace: true });
        } catch (e) { setError((e as Error).message); }
      })}>
        <Field label="Full name" error={errors.fullName?.message}><input className="input" autoComplete="name" {...register("fullName")} /></Field>
        <Field label="Email" error={errors.email?.message}><input className="input" type="email" autoComplete="email" {...register("email")} /></Field>
        <Field label="Password" error={errors.password?.message}><input className="input" type="password" autoComplete="new-password" {...register("password")} /></Field>
        {error && <p role="alert" className="rounded-xl bg-alert/10 p-3 text-sm text-alert">{error}</p>}
        <button className="btn-primary w-full" disabled={isSubmitting}>{isSubmitting ? "Creating…" : "Create account"}</button>
        <p className="text-center text-sm text-muted-fg">Already registered? <Link to="/login" className="text-brand hover:underline">Sign in</Link></p>
      </form>
    </Shell>
  );
}

const forgotSchema = z.object({ email: z.string().trim().email("Enter a valid email") });
export function ForgotPasswordPage() {
  const { resetPassword, demo } = useAuth();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof forgotSchema>>({ resolver: zodResolver(forgotSchema) });
  return (
    <Shell title="Reset password" subtitle="We'll email you a link to choose a new one.">
      {sent ? (
        <p className="text-sm">If an account exists for that email, a reset link is on its way. <Link to="/login" className="text-brand hover:underline">Back to sign in</Link></p>
      ) : (
        <form className="space-y-4" noValidate onSubmit={handleSubmit(async (v) => {
          setError(null);
          try { await resetPassword(v.email); setSent(true); } catch (e) { setError((e as Error).message); }
        })}>
          {demo && <p className="rounded-xl bg-shaky/15 p-3 text-xs">Demo mode: no email will actually be sent.</p>}
          <Field label="Email" error={errors.email?.message}><input className="input" type="email" autoComplete="email" {...register("email")} /></Field>
          {error && <p role="alert" className="rounded-xl bg-alert/10 p-3 text-sm text-alert">{error}</p>}
          <button className="btn-primary w-full" disabled={isSubmitting}>{isSubmitting ? "Sending…" : "Send reset link"}</button>
          <Link to="/login" className="block text-center text-sm text-brand hover:underline">Back to sign in</Link>
        </form>
      )}
    </Shell>
  );
}
