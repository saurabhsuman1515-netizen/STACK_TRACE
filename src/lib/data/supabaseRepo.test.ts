import { createClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { createSupabaseRepo } from "./supabaseRepo";

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let clientId = 0;
function makeRepo(fetcher: typeof fetch) {
  const client = createClient("https://stacktrace-test.supabase.co", "public-test-key", {
    auth: { storageKey: `stacktrace-test-${++clientId}` },
    global: { fetch: fetcher },
  });
  return createSupabaseRepo(client);
}

describe("Supabase repository integration", () => {
  it("maps curriculum rows and prerequisite edges from mocked PostgREST responses", async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(typeof input === "string" ? input : input instanceof Request ? input.url : input.toString());
      const rows: Record<string, unknown[]> = {
        subjects: [{ id: "subject-1", slug: "data-structures", name: "Data Structures", branch: "CSE", description: "Core structures" }],
        concepts: [{ id: "pointers", subject_id: "subject-1", slug: "pointers", name: "Pointers", description: "Addresses", semester: 2, difficulty: 3, objectives: ["Dereference safely"] }],
        concept_prerequisites: [{ concept_id: "pointers", prerequisite_id: "c-basics" }],
        learning_resources: [{ concept_id: "pointers", title: "Pointers guide", url: "https://example.test/pointers", kind: "article" }],
      };
      return response(rows[url.pathname.split("/").pop() ?? ""] ?? []);
    });
    const repo = makeRepo(fetcher);

    await expect(repo.getCurriculum()).resolves.toEqual({
      subjects: [{ id: "subject-1", slug: "data-structures", name: "Data Structures", branch: "CSE", description: "Core structures" }],
      concepts: [{
        id: "pointers",
        subjectId: "subject-1",
        slug: "pointers",
        name: "Pointers",
        description: "Addresses",
        semester: 2,
        difficulty: 3,
        objectives: ["Dereference safely"],
        prerequisites: ["c-basics"],
        resources: [{ title: "Pointers guide", url: "https://example.test/pointers", kind: "article" }],
      }],
    });
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("uses the server grading RPC and exposes its idempotent result", async () => {
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(typeof input === "string" ? input : input instanceof Request ? input.url : input.toString());
      expect(url.pathname).toBe("/rest/v1/rpc/submit_answer");
      expect(JSON.parse(String(init?.body))).toEqual({ p_session: "session-1", p_question: "question-1", p_selected: 2 });
      return response([{ is_correct: true, correct_index: 2, explanation: "The address is valid.", duplicate: true }]);
    });
    const repo = makeRepo(fetcher);

    await expect(repo.submitAnswer("session-1", "question-1", 2)).resolves.toEqual({
      isCorrect: true,
      correctIndex: 2,
      explanation: "The address is valid.",
      duplicate: true,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("surfaces PostgREST errors instead of returning success-shaped data", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => response({ message: "permission denied" }, 403));
    const repo = makeRepo(fetcher);

    await expect(repo.getSession("session-1")).rejects.toThrow("permission denied");
  });
});
