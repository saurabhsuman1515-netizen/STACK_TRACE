import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearPendingAnswer, readPendingAnswer, retrySubmitAnswer, savePendingAnswer } from "./sessionRecovery";

function createStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key); },
    setItem: (key, value) => { values.set(key, String(value)); },
  };
}

describe("pending answer storage", () => {
  let storage: Storage;
  beforeEach(() => { storage = createStorage(); });

  it("restores the selected option and clears it after server confirmation", () => {
    savePendingAnswer("session-1", { questionId: "question-1", selectedIndex: 2 }, storage);
    expect(readPendingAnswer("session-1", storage)).toEqual({ questionId: "question-1", selectedIndex: 2 });
    clearPendingAnswer("session-1", storage);
    expect(readPendingAnswer("session-1", storage)).toBeNull();
  });

  it("discards malformed stored intent instead of replaying it", () => {
    storage.setItem("stacktrace-pending-answer:session-1", JSON.stringify({ questionId: "question-1", selectedIndex: 8 }));
    expect(readPendingAnswer("session-1", storage)).toBeNull();
    expect(storage.getItem("stacktrace-pending-answer:session-1")).toBeNull();
  });
});

describe("retrySubmitAnswer", () => {
  it("retries the same operation with exponential backoff and returns its confirmed result", async () => {
    const submit = vi.fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("network"))
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValue("confirmed");
    const onRetry = vi.fn();
    const pause = vi.fn(async (_ms: number) => {});

    await expect(retrySubmitAnswer(submit, onRetry, pause)).resolves.toBe("confirmed");
    expect(submit).toHaveBeenCalledTimes(3);
    expect(pause.mock.calls.map(([ms]) => ms)).toEqual([500, 1000]);
    expect(onRetry).toHaveBeenCalledTimes(2);
  });

  it("surfaces the final failure after the bounded retries", async () => {
    const submit = vi.fn<() => Promise<void>>().mockRejectedValue(new Error("offline"));
    const pause = vi.fn(async (_ms: number) => {});
    await expect(retrySubmitAnswer(submit, vi.fn(), pause)).rejects.toThrow("offline");
    expect(submit).toHaveBeenCalledTimes(3);
  });
});
