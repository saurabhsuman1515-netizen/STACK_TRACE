import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { GlassCard } from "@/components/ui/primitives";

function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <p className="label-mono">StackTrace</p>
      <h1 className="mt-2 text-3xl font-bold">{title}</h1>
      <div className="mt-6 space-y-5 text-sm leading-7 text-muted-fg">{children}</div>
      <p className="mt-8 text-sm"><Link className="text-brand underline" to="/">Back to StackTrace</Link></p>
    </main>
  );
}

export function PrivacyPage() {
  return (
    <LegalPage title="Privacy">
      <GlassCard>
        <h2 className="font-semibold text-[var(--fg)]">Information stored</h2>
        <p className="mt-2">An account-backed deployment stores the email used for sign-in and the profile details you provide, along with diagnoses, selected answers, mastery estimates, learning paths, review schedule, question reports and class membership needed to provide the service. Opt-in shared reports expose only the selected report through its share link.</p>
      </GlassCard>
      <GlassCard>
        <h2 className="font-semibold text-[var(--fg)]">Where it is stored and used</h2>
        <p className="mt-2">When a Supabase project is configured, account data is stored in that project and access is restricted by authentication and database policies. The project operator controls its hosting region, backups and retention settings. In demo mode, data is stored in this browser's local storage and is not shared or protected as account data.</p>
        <p className="mt-2">StackTrace uses these records to diagnose prerequisites, show progress, provide reviews and support classroom features. The app does not cache private student records for offline use. Optional monitoring is disabled unless the deployment operator configures it. When enabled, Plausible receives only aggregate funnel event names (registration, first and second diagnosis, and return within seven days); StackTrace does not send account identifiers, answers, concept names or report content. Sentry receives application errors without user identity, request headers, cookies, request data, query strings or diagnostic route identifiers. Neither integration is required to use the app.</p>
      </GlassCard>
      <GlassCard>
        <h2 className="font-semibold text-[var(--fg)]">Your choices</h2>
        <p className="mt-2">You can download the available account data from Settings, revoke an active shared report, or request permanent account deletion from Settings. Deletion of an account-backed profile requires the StackTrace account-deletion Edge Function to be deployed and configured by the project operator. Clearing demo data removes it from this browser. Funnel event counts are kept in local browser storage and are cleared when you delete your account or demo data.</p>
      </GlassCard>
      <p>Diagnostic results are estimates based on quiz answers, not sensitive inferences or guaranteed facts. Do not include information in profile fields or question reports that you do not want stored with your account.</p>
      <p>This notice describes the current application behavior and is not legal advice. The service operator should review it for the jurisdiction and deployment before public launch.</p>
    </LegalPage>
  );
}

export function TermsPage() {
  return (
    <LegalPage title="Terms of use">
      <GlassCard>
        <h2 className="font-semibold text-[var(--fg)]">Educational use</h2>
        <p className="mt-2">StackTrace is a study aid for exploring prerequisite knowledge. Its assessments and root-cause suggestions are evidence-based estimates from limited questions, not a guarantee of understanding, an official grade, or a substitute for instruction or academic advising.</p>
      </GlassCard>
      <GlassCard>
        <h2 className="font-semibold text-[var(--fg)]">Accounts and acceptable use</h2>
        <p className="mt-2">Keep your sign-in credentials private, provide accurate information, and use class codes and shared reports only with people you intend to invite. Do not attempt to access another person's records, disrupt the service, or misuse its content or classroom tools.</p>
      </GlassCard>
      <GlassCard>
        <h2 className="font-semibold text-[var(--fg)]">Availability and content</h2>
        <p className="mt-2">The service, curriculum and external learning resources may change or become unavailable. Third-party links are provided for convenience and are controlled by their respective publishers. The service is provided without a promise of uninterrupted availability or error-free educational content.</p>
      </GlassCard>
      <p>These terms are a product-use summary, not legal advice. The service operator should obtain appropriate legal review before public launch.</p>
    </LegalPage>
  );
}
