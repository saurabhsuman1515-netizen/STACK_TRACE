import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { repo } from "@/lib/data";
import { isSupabaseConfigured, supabaseConfigIssue } from "@/lib/supabase/client";

const configMessages = {
  incomplete: "Supabase setup is incomplete. Add both the project URL and public anon key; local demo mode is active.",
  "invalid-url": "The Supabase project URL is invalid. Check the URL in your environment settings; local demo mode is active.",
  "placeholder-url": "Replace the placeholder Supabase URL with your project URL; local demo mode is active.",
  "service-role-key": "A privileged Supabase key was detected. Use the public anon/publishable key instead; local demo mode is active.",
};

export function BackendHealthNotice() {
  const { user } = useAuth();
  const health = useQuery({
    queryKey: ["backend-health"],
    queryFn: async () => {
      const curriculum = await repo.getCurriculum();
      return curriculum.subjects.length > 0 && curriculum.concepts.length > 0;
    },
    enabled: isSupabaseConfigured && !!user,
    staleTime: 60_000,
    retry: 1,
  });

  if (supabaseConfigIssue && supabaseConfigIssue !== "missing") {
    return <p role="alert" className="bg-alert/10 px-4 py-2 text-center text-sm text-alert">{configMessages[supabaseConfigIssue]}</p>;
  }
  if (supabaseConfigIssue === "missing") {
    return <p role="note" className="bg-shaky/15 px-4 py-2 text-center text-xs">Demo mode is active: add a Supabase project URL and public anon key to enable shared, account-backed progress.</p>;
  }
  if (!isSupabaseConfigured || !user || health.isLoading) return null;
  if (health.isError) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-center gap-2 bg-alert/10 px-4 py-2 text-center text-sm text-alert">
        <span>StackTrace couldn't verify the Supabase setup. Check the connection and migration.</span>
        <button className="font-semibold underline" onClick={() => health.refetch()}>Retry</button>
      </div>
    );
  }
  if (health.data === false) {
    return <p role="alert" className="bg-shaky/15 px-4 py-2 text-center text-sm">Supabase is reachable, but no curriculum was found. Run <code>npm run seed:sql</code> and apply the generated seed in your project.</p>;
  }
  return null;
}
