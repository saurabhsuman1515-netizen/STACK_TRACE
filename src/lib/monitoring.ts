type FunnelEvent =
  | "Registration"
  | "First diagnosis"
  | "Second diagnosis"
  | "Return within 7 days";

type PlausibleFunction = ((eventName: FunnelEvent) => void) & {
  q?: Array<[FunnelEvent]>;
};

declare global {
  interface Window {
    plausible?: PlausibleFunction;
  }
}

const DIAGNOSIS_COUNT_KEY = "stacktrace-funnel-diagnosis-count";
const FIRST_DIAGNOSIS_AT_KEY = "stacktrace-funnel-first-diagnosis-at";
const RETURN_SENT_KEY = "stacktrace-funnel-return-sent";
const RETURN_SESSION_KEY = "stacktrace-funnel-return-checked";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

let sentrySdkPromise: Promise<typeof import("@sentry/react") | null> | null = null;

function getStorage(kind: "localStorage" | "sessionStorage"): Storage | null {
  try {
    return window[kind];
  } catch {
    console.warn("Local analytics state is unavailable.");
    return null;
  }
}

function sendFunnelEvent(eventName: FunnelEvent): boolean {
  if (!window.plausible) return false;
  try {
    window.plausible(eventName);
    return true;
  } catch {
    console.warn("A privacy-friendly analytics event could not be sent.");
    return false;
  }
}

function initializePlausible(): void {
  const domain = import.meta.env.VITE_PLAUSIBLE_DOMAIN?.trim();
  if (!domain) return;

  if (!window.plausible) {
    const queue: PlausibleFunction = (eventName) => {
      queue.q = queue.q ?? [];
      queue.q.push([eventName]);
    };
    window.plausible = queue;
  }

  if (document.querySelector("script[data-stacktrace-plausible]")) return;
  const script = document.createElement("script");
  script.src = import.meta.env.VITE_PLAUSIBLE_SCRIPT_URL?.trim()
    || "https://plausible.io/js/script.js";
  script.dataset.domain = domain;
  script.dataset.stacktracePlausible = "true";
  script.async = true;
  document.head.appendChild(script);
}

function initializeSentry(): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();
  if (!dsn) return;

  sentrySdkPromise = import("@sentry/react").then((Sentry) => {
    Sentry.init({
      dsn,
      environment: import.meta.env.MODE,
      beforeBreadcrumb: () => null,
      beforeSend(event) {
        delete event.user;
        if (event.request) {
          delete event.request.headers;
          delete event.request.cookies;
          delete event.request.data;
          delete event.request.query_string;
          if (event.request.url) {
            event.request.url = event.request.url
              .split(/[?#]/, 1)[0]
              .replace(/\/(diagnose|share|shared-report|learning-path)\/[^/]+/g, "/$1/:id");
          }
        }
        return event;
      },
    });
    return Sentry;
  }).catch(() => {
    console.error("Sentry could not be initialized. Check the monitoring configuration.");
    return null;
  });
}

export function initializeMonitoring(): void {
  initializePlausible();
  initializeSentry();
}

export function captureMonitoringError(error: Error): void {
  if (sentrySdkPromise) {
    void sentrySdkPromise.then((Sentry) => Sentry?.captureException(error));
  }
}

export function trackRegistration(): void {
  sendFunnelEvent("Registration");
}

export function trackDiagnosisCompleted(now = Date.now()): void {
  if (!window.plausible) return;
  const storage = getStorage("localStorage");
  if (!storage) return;

  try {
    const previousCount = Number(storage.getItem(DIAGNOSIS_COUNT_KEY) ?? "0");
    const count = (Number.isSafeInteger(previousCount) && previousCount >= 0 ? previousCount : 0) + 1;
    storage.setItem(DIAGNOSIS_COUNT_KEY, String(count));
    if (count === 1) {
      storage.setItem(FIRST_DIAGNOSIS_AT_KEY, String(now));
      sendFunnelEvent("First diagnosis");
    } else if (count === 2) {
      sendFunnelEvent("Second diagnosis");
    }
  } catch {
    console.warn("Local analytics state is unavailable.");
  }
}

export function trackReturnWithinSevenDays(now = Date.now()): void {
  if (!window.plausible) return;
  const local = getStorage("localStorage");
  const session = getStorage("sessionStorage");
  if (!local || !session) return;

  try {
    if (session.getItem(RETURN_SESSION_KEY)) return;
    session.setItem(RETURN_SESSION_KEY, "true");

    const firstDiagnosisAt = Number(local.getItem(FIRST_DIAGNOSIS_AT_KEY));
    if (
      !Number.isFinite(firstDiagnosisAt)
      || firstDiagnosisAt <= 0
      || now < firstDiagnosisAt
      || now - firstDiagnosisAt > SEVEN_DAYS_MS
      || local.getItem(RETURN_SENT_KEY)
    ) return;

    if (sendFunnelEvent("Return within 7 days")) {
      local.setItem(RETURN_SENT_KEY, "true");
    }
  } catch {
    console.warn("Local analytics state is unavailable.");
  }
}

export function clearMonitoringState(): void {
  const local = getStorage("localStorage");
  const session = getStorage("sessionStorage");
  try {
    local?.removeItem(DIAGNOSIS_COUNT_KEY);
    local?.removeItem(FIRST_DIAGNOSIS_AT_KEY);
    local?.removeItem(RETURN_SENT_KEY);
    session?.removeItem(RETURN_SESSION_KEY);
  } catch {
    console.warn("Local analytics state could not be cleared.");
  }
}
