import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { repo } from "@/lib/data";
import { indexCurriculum, type CurriculumIndex } from "@/lib/curriculum";
import { useAuth } from "@/context/AuthContext";

/** Curriculum changes rarely, so it is cached for the whole session. */
export function useCurriculum() {
  const q = useQuery({ queryKey: ["curriculum"], queryFn: () => repo.getCurriculum(), staleTime: Infinity });
  const index = useMemo<{ idx?: CurriculumIndex; error?: Error }>(() => {
    if (!q.data) return {};
    try { return { idx: indexCurriculum(q.data) }; } catch (e) { return { error: e as Error }; }
  }, [q.data]);
  return { idx: index.idx, isLoading: q.isLoading, error: (q.error as Error | null) ?? index.error ?? null, refetch: q.refetch };
}

function useUserId() {
  const { user } = useAuth();
  return user?.id ?? "";
}

export function useProfile() {
  const uid = useUserId();
  return useQuery({ queryKey: ["profile", uid], queryFn: () => repo.getProfile(uid), enabled: !!uid });
}
export function useMastery() {
  const uid = useUserId();
  return useQuery({ queryKey: ["mastery", uid], queryFn: () => repo.getMastery(uid), enabled: !!uid });
}
export function useMasteryHistory() {
  const uid = useUserId();
  return useQuery({ queryKey: ["mastery-history", uid], queryFn: () => repo.getMasteryHistory(uid), enabled: !!uid });
}
export function useAnswers() {
  const uid = useUserId();
  return useQuery({ queryKey: ["answers", uid], queryFn: () => repo.getAnswers(uid), enabled: !!uid });
}
export function useSessions() {
  const uid = useUserId();
  return useQuery({ queryKey: ["sessions", uid], queryFn: () => repo.listSessions(), enabled: !!uid });
}
export function useLearningPaths() {
  const uid = useUserId();
  return useQuery({ queryKey: ["paths", uid], queryFn: () => repo.listLearningPaths(), enabled: !!uid });
}
export function useDueReviews(dueBefore: string) {
  const uid = useUserId();
  return useQuery({ queryKey: ["due-reviews", uid, dueBefore], queryFn: () => repo.getDueReviews(uid, dueBefore), enabled: !!uid });
}
