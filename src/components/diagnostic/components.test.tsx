import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { ToastProvider } from "@/context/ToastContext";
import { QuestionCard } from "./QuestionCard";
import { RootCauseReveal } from "./RootCauseReveal";
import { ErrorBoundary } from "@/components/ui/primitives";
import { indexCurriculum } from "@/lib/curriculum";
import { runSimulation, type QuestionBank } from "@/lib/diagnostic/engine";
import curriculumJson from "../../../data/curriculum.json";
import type { Concept } from "@/lib/data/types";

const q = { id: "q1", conceptId: "c", body: "What is 7 / 2 in C integer division?", options: ["3.5", "3", "4", "3.0"], difficulty: 1 };

describe("QuestionCard", () => {
  it("lets the student select an option", () => {
    const onSelect = vi.fn();
    render(<QuestionCard question={q} selected={null} feedback={null} onSelect={onSelect} reported={false} reporting={false} onReport={() => {}} />);
    fireEvent.click(screen.getByRole("radio", { name: /^B/ }));
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it("supports arrow-key radio navigation and moves focus to the next question", () => {
    const onSelect = vi.fn();
    const { rerender } = render(<QuestionCard question={q} selected={null} feedback={null} onSelect={onSelect} reported={false} reporting={false} onReport={() => {}} />);
    const first = screen.getByRole("radio", { name: /^A/ });
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(onSelect).toHaveBeenCalledWith(1);
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: /^B/ }));

    rerender(<QuestionCard question={{ ...q, id: "q2", body: "A new question" }} selected={null} feedback={null} onSelect={onSelect} reported={false} reporting={false} onReport={() => {}} />);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "A new question" }));
  });

  it("shows explanation and locks options after feedback", () => {
    render(<QuestionCard question={q} selected={0} feedback={{ isCorrect: false, correctIndex: 1, explanation: "Integer division drops the fraction.", duplicate: false }} onSelect={() => {}} reported={false} reporting={false} onReport={() => {}} />);
    expect(screen.getByText("Not quite")).toBeInTheDocument();
    expect(screen.getByText(/drops the fraction/)).toBeInTheDocument();
    for (const r of screen.getAllByRole("radio")) expect(r).toBeDisabled();
  });

  it("allows reporting a question and acknowledges an existing report", () => {
    const onReport = vi.fn();
    const { rerender } = render(<QuestionCard question={q} selected={null} feedback={null} onSelect={() => {}} reported={false} reporting={false} onReport={onReport} />);
    fireEvent.click(screen.getByRole("button", { name: "Report a bad question" }));
    expect(onReport).toHaveBeenCalledOnce();
    rerender(<QuestionCard question={q} selected={null} feedback={null} onSelect={() => {}} reported reporting={false} onReport={onReport} />);
    expect(screen.getByRole("button", { name: "Question reported" })).toBeDisabled();
  });
});

describe("ErrorBoundary", () => {
  it("shows a recoverable generic message without rendering the exception text", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const BrokenPage = (): never => {
      throw new Error("private backend details");
    };

    render(<ErrorBoundary><BrokenPage /></ErrorBoundary>);

    expect(screen.getByText("Something broke while rendering this page.")).toBeInTheDocument();
    expect(screen.queryByText("private backend details")).not.toBeInTheDocument();
    log.mockRestore();
  });
});

describe("RootCauseReveal", () => {
  const idx = indexCurriculum({
    subjects: [],
    concepts: curriculumJson.concepts.map((c): Concept => ({ id: c.slug, subjectId: "ds", slug: c.slug, name: c.name, description: c.description, semester: c.semester, difficulty: c.difficulty, objectives: c.objectives, prerequisites: c.prerequisites, resources: [] })),
  });
  const bank: QuestionBank = {};
  for (const c of curriculumJson.concepts) bank[c.slug] = [1, 2, 3].map((d) => ({ id: `${c.slug}:${d}`, conceptId: c.slug, difficulty: d }));
  const renderReport = (ui: React.ReactNode) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    return render(<QueryClientProvider client={client}><ToastProvider><MemoryRouter>{ui}</MemoryRouter></ToastProvider></QueryClientProvider>);
  };

  it("names the root cause, the chain and hedges the claim", () => {
    const known = ["c-basics", "variables-types", "functions", "recursion"];
    const { result } = runSimulation(idx.graph, "avl-trees", bank, (qq) => known.includes(qq.conceptId));
    renderReport(<RootCauseReveal idx={idx} result={result} pathId="p1" path={{
      id: "p1", sessionId: "s1", targetConceptId: "avl-trees", createdAt: "",
      items: [{ id: "i1", conceptId: "pointers", position: 0, completed: false, completedAt: null }],
    }} />);
    expect(screen.getByText("Your StackTrace is ready.")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { name: "Pointers" }).length).toBeGreaterThan(0);
    expect(screen.getByText(/not a guaranteed cause/i)).toBeInTheDocument();
    expect(screen.getAllByText(/confidence/i).length).toBeGreaterThan(0);
    expect(screen.getByText("Next action")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Start Fixing My Foundation/ })).toHaveAttribute("href", "/learning-path/p1");
    expect(screen.getAllByRole("listitem").length).toBeGreaterThan(5);
  });

  it("does not invent a root cause when the target is passed", () => {
    const { result } = runSimulation(idx.graph, "avl-trees", bank, () => true);
    renderReport(<RootCauseReveal idx={idx} result={result} />);
    expect(screen.queryByText(/Most likely root cause/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Start Fixing/ })).not.toBeInTheDocument();
  });

  it("offers a useful next step when the question bank is empty", () => {
    const { result } = runSimulation(idx.graph, "avl-trees", {}, () => false);
    renderReport(<RootCauseReveal idx={idx} result={result} pathId="p-empty" />);
    expect(screen.getByText("No diagnosis available")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View the suggested path" })).toHaveAttribute("href", "/learning-path/p-empty");
  });
});
