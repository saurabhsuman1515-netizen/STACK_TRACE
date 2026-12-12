export interface PendingAnswer {
  questionId: string;
  selectedIndex: number;
}

const storageKey = (sessionId: string) => `stacktrace-pending-answer:${sessionId}`;

export function readPendingAnswer(sessionId: string, storage: Storage = window.localStorage): PendingAnswer | null {
  const key = storageKey(sessionId);
  const raw = storage.getItem(key);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<PendingAnswer>;
    if (typeof value.questionId === "string" && Number.isInteger(value.selectedIndex) && value.selectedIndex! >= 0 && value.selectedIndex! <= 3) {
      return { questionId: value.questionId, selectedIndex: value.selectedIndex! };
    }
  } catch {
    storage.removeItem(key);
    return null;
  }
  storage.removeItem(key);
  return null;
}

export function savePendingAnswer(sessionId: string, answer: PendingAnswer, storage: Storage = window.localStorage): void {
  storage.setItem(storageKey(sessionId), JSON.stringify(answer));
}

export function clearPendingAnswer(sessionId: string, storage: Storage = window.localStorage): void {
  storage.removeItem(storageKey(sessionId));
}

export async function retrySubmitAnswer<T>(
  submit: () => Promise<T>,
  onRetry: () => void,
  pause: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms)),
): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await submit();
    } catch (error) {
      if (attempt === 2) throw error;
      onRetry();
      await pause(500 * (2 ** attempt));
    }
  }
  throw new Error("Answer submission could not be completed.");
}
