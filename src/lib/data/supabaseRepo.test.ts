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

  it("limits recent question lookup to the requested user and excludes the active session", async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(typeof input === "string" ? input : input instanceof Request ? input.url : input.toString());
      expect(url.pathname).toBe("/rest/v1/diagnostic_answers");
      expect(url.searchParams.get("user_id")).toBe("eq.user-1");
      expect(url.searchParams.get("session_id")).toBe("neq.session-1");
      expect(url.searchParams.get("order")).toBe("answered_at.desc");
      expect(url.searchParams.get("limit")).toBe("40");
      return response([{ question_id: "question-1" }, { question_id: "question-2" }]);
    });
    const repo = makeRepo(fetcher);

    await expect(repo.getRecentQuestionIds("user-1", 40, "session-1")).resolves.toEqual(["question-1", "question-2"]);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("writes question reports for the authenticated user without exposing answer data", async () => {
    const user = { id: "user-1", aud: "authenticated", role: "authenticated", email: "student@example.test" };
    let reportRequests = 0;
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(typeof input === "string" ? input : input instanceof Request ? input.url : input.toString());
      if (url.pathname === "/auth/v1/user") return response(user);
      expect(url.pathname).toBe("/rest/v1/question_reports");
      reportRequests++;
      expect(JSON.parse(String(init?.body))).toEqual({ user_id: "user-1", question_id: "question-1" });
      return new Response(null, { status: 201 });
    });
    const client = createClient("https://stacktrace-test.supabase.co", "public-test-key", {
      auth: { storageKey: `stacktrace-report-test-${++clientId}` },
      global: { fetch: fetcher },
    });
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const token = `${encode({ alg: "none", typ: "JWT" })}.${encode({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600, role: user.role })}.c2ln`;
    const { error: sessionError } = await client.auth.setSession({ access_token: token, refresh_token: "test-refresh-token" });
    expect(sessionError).toBeNull();

    await createSupabaseRepo(client).reportQuestion("question-1");
    expect(reportRequests).toBe(1);
  });

  it("reads only due reviews and marks them completed through the repository", async () => {
    const dueBefore = "2026-04-10T23:59:59.999Z";
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(typeof input === "string" ? input : input instanceof Request ? input.url : input.toString());
      expect(url.pathname).toBe("/rest/v1/review_schedule");
      if (init?.method === "PATCH") {
        expect(JSON.parse(String(init.body))).toHaveProperty("completed_at");
        expect(url.searchParams.get("id")).toBe("eq.review-1");
        return new Response(null, { status: 204 });
      }
      expect(url.searchParams.get("user_id")).toBe("eq.user-1");
      expect(url.searchParams.get("completed_at")).toBe("is.null");
      expect(url.searchParams.get("due_at")).toBe(`lte.${dueBefore}`);
      expect(url.searchParams.get("order")).toBe("due_at.asc");
      return response([{ id: "review-1", concept_id: "concept-1", interval_days: 3, due_at: dueBefore, completed_at: null }]);
    });
    const repo = makeRepo(fetcher);

    await expect(repo.getDueReviews("user-1", dueBefore)).resolves.toEqual([{
      id: "review-1", conceptId: "concept-1", intervalDays: 3, dueAt: dueBefore, completedAt: null,
    }]);
    await repo.completeReview("review-1");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("exports the full review schedule, including completed reviews", async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(typeof input === "string" ? input : input instanceof Request ? input.url : input.toString());
      expect(url.pathname).toBe("/rest/v1/review_schedule");
      expect(url.searchParams.get("user_id")).toBe("eq.user-1");
      expect(url.searchParams.has("completed_at")).toBe(false);
      return response([
        { id: "review-1", concept_id: "concept-1", interval_days: 3, due_at: "2026-04-10T00:00:00Z", completed_at: null },
        { id: "review-2", concept_id: "concept-1", interval_days: 7, due_at: "2026-04-14T00:00:00Z", completed_at: "2026-04-14T08:00:00Z" },
      ]);
    });
    const repo = makeRepo(fetcher);

    await expect(repo.getReviewSchedule("user-1")).resolves.toHaveLength(2);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("uses only the report-sharing RPCs and returns the shared report snapshot", async () => {
    const snapshot = { result: { targetId: "concept-1" }, conceptNames: { "concept-1": "Pointers" } };
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(typeof input === "string" ? input : input instanceof Request ? input.url : input.toString());
      expect(url.pathname).toMatch(/^\/rest\/v1\/rpc\/(get_report_share_status|create_shared_report|revoke_shared_report|get_shared_report)$/);
      if (url.pathname.endsWith("/get_report_share_status")) return response(true);
      if (url.pathname.endsWith("/create_shared_report")) return response("unguessable-token");
      if (url.pathname.endsWith("/revoke_shared_report")) return new Response(null, { status: 204 });
      expect(JSON.parse(String(init?.body))).toEqual({ p_token: "unguessable-token" });
      return response(snapshot);
    });
    const repo = makeRepo(fetcher);

    await expect(repo.getReportShareStatus("session-1")).resolves.toBe(true);
    await expect(repo.createSharedReport("session-1")).resolves.toBe("unguessable-token");
    await repo.revokeSharedReport("session-1");
    await expect(repo.getSharedReport("unguessable-token")).resolves.toEqual(snapshot);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("uses instructor RPCs and RLS-scoped class reads for classroom features", async () => {
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(typeof input === "string" ? input : input instanceof Request ? input.url : input.toString());
      if (url.pathname.endsWith("/rpc/create_instructor_class")) {
        expect(JSON.parse(String(init?.body))).toEqual({ p_name: "Algorithms 101" });
        return response([{ class_id: "class-1", class_name: "Algorithms 101", class_code: "AB12CD34EF", created_at: "2026-04-01T00:00:00Z" }]);
      }
      if (url.pathname.endsWith("/instructor_classes")) {
        expect(url.searchParams.get("select")).toBe("id,name,class_code,created_at");
        return response([{ id: "class-1", name: "Algorithms 101", class_code: "AB12CD34EF", created_at: "2026-04-01T00:00:00Z" }]);
      }
      if (url.pathname.endsWith("/rpc/join_class_with_code")) {
        expect(JSON.parse(String(init?.body))).toEqual({ p_code: "AB12CD34EF" });
        return response(null);
      }
      expect(url.pathname).toBe("/rest/v1/rpc/get_instructor_class_progress");
      expect(JSON.parse(String(init?.body))).toEqual({ p_class_id: "class-1" });
      return response([{
        student_id: "student-1", student_name: "Asha", assessed_concepts: 2, average_mastery: "0.625",
        weak_concepts: [{ conceptId: "pointers", conceptName: "Pointers", mastery: 0.25, status: "gap" }],
      }]);
    });
    const repo = makeRepo(fetcher);

    await expect(repo.createInstructorClass("Algorithms 101")).resolves.toMatchObject({ id: "class-1", code: "AB12CD34EF" });
    await expect(repo.listInstructorClasses()).resolves.toHaveLength(1);
    await repo.joinClass(" ab12cd34ef ");
    await expect(repo.getClassProgress("class-1")).resolves.toEqual([{
      studentId: "student-1", studentName: "Asha", assessedConcepts: 2, averageMastery: 0.625,
      weakConcepts: [{ conceptId: "pointers", conceptName: "Pointers", mastery: 0.25, status: "gap" }],
    }]);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("surfaces PostgREST errors instead of returning success-shaped data", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => response({ message: "permission denied" }, 403));
    const repo = makeRepo(fetcher);

    await expect(repo.getSession("session-1")).rejects.toThrow("permission denied");
  });
});
