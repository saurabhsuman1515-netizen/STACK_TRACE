import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { repo } from "@/lib/data";
import { DEFAULT_CONFIG } from "@/lib/diagnostic/engine";
import { useToast } from "@/context/ToastContext";

interface Props {
  conceptId: string;
  conceptName: string;
  pathId: string;
}

export function RetestButton({ conceptId, conceptName, pathId }: Props) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const retest = useMutation({
    mutationFn: () => repo.startSession(conceptId, DEFAULT_CONFIG.masteryThreshold, 3),
    onSuccess: async (sessionId) => {
      await qc.invalidateQueries({ queryKey: ["sessions"] });
      navigate(`/diagnose/${sessionId}?quick=1&path=${encodeURIComponent(pathId)}`);
    },
    onError: () => toast.show("Couldn't start the re-test. Check your connection and try again.", "error"),
  });

  return (
    <button className="btn-outline" disabled={retest.isPending} onClick={() => retest.mutate()}>
      {retest.isPending ? "Starting re-test…" : <>Re-test {conceptName} <ArrowRight className="h-4 w-4" /></>}
    </button>
  );
}
