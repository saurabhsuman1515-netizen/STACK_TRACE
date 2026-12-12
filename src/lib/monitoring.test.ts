import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearMonitoringState,
  trackDiagnosisCompleted,
  trackRegistration,
  trackReturnWithinSevenDays,
} from "./monitoring";

describe("privacy-friendly funnel tracking", () => {
  const events: string[] = [];

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    events.length = 0;
    window.plausible = vi.fn((eventName: string) => events.push(eventName));
  });

  afterEach(() => {
    delete window.plausible;
    vi.restoreAllMocks();
  });

  it("sends registration and first/second diagnosis event names without event properties", () => {
    trackRegistration();
    trackDiagnosisCompleted(1_000);
    trackDiagnosisCompleted(2_000);
    trackDiagnosisCompleted(3_000);

    expect(events).toEqual(["Registration", "First diagnosis", "Second diagnosis"]);
    expect(vi.mocked(window.plausible!).mock.calls).toEqual([
      ["Registration"],
      ["First diagnosis"],
      ["Second diagnosis"],
    ]);
  });

  it("counts one return within seven days per browser session", () => {
    const firstDiagnosis = 1_000_000;
    trackDiagnosisCompleted(firstDiagnosis);
    sessionStorage.clear();

    trackReturnWithinSevenDays(firstDiagnosis + 7 * 24 * 60 * 60 * 1000);
    trackReturnWithinSevenDays(firstDiagnosis + 7 * 24 * 60 * 60 * 1000);
    expect(events).toEqual(["First diagnosis", "Return within 7 days"]);

    sessionStorage.clear();
    trackReturnWithinSevenDays(firstDiagnosis + 7 * 24 * 60 * 60 * 1000 + 1);
    expect(events).toEqual(["First diagnosis", "Return within 7 days"]);
  });

  it("clears local funnel counters when account data is deleted", () => {
    trackDiagnosisCompleted(2_000);
    clearMonitoringState();
    sessionStorage.clear();
    trackDiagnosisCompleted(3_000);

    expect(events).toEqual(["First diagnosis", "First diagnosis"]);
  });
});
