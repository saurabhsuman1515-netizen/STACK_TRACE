import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, BarChart3, GitBranch, Map as MapIcon, Route, Search, Target } from "lucide-react";
import curriculumJson from "../../data/curriculum.json";
import { indexCurriculum } from "@/lib/curriculum";
import type { Concept } from "@/lib/data/types";
import { GraphLegend } from "@/components/graph/GraphLegend";
import type { NodeState } from "@/components/graph/types";
import { GlassCard, STATUS_META } from "@/components/ui/primitives";

/** Public, static curriculum for marketing previews. Contains no student data. */
const previewSubjects = curriculumJson.subjects;
const previewSubjectId = previewSubjects[0]?.slug;
if (!previewSubjectId) throw new Error("Public curriculum preview must define at least one subject");
const previewConcepts = curriculumJson.concepts.filter((concept) => ("subject" in concept && typeof concept.subject === "string" ? concept.subject : previewSubjectId) === previewSubjectId);
const previewIdx = indexCurriculum({
  subjects: previewSubjects.map((subject) => ({ id: subject.slug, slug: subject.slug, name: subject.name, branch: subject.branch, description: subject.description })),
  concepts: previewConcepts.map((c): Concept => ({
    id: c.slug, subjectId: "subject" in c && typeof c.subject === "string" ? c.subject : previewSubjectId, slug: c.slug, name: c.name, description: c.description, semester: c.semester, difficulty: c.difficulty,
    objectives: c.objectives, prerequisites: c.prerequisites, resources: [],
  })),
});

// Illustrative states for the AVL Trees example described in the product brief.
const DEMO_STATES: Record<string, NodeState> = {
  "c-basics": "mastered", "variables-types": "mastered", functions: "mastered", recursion: "shaky",
  pointers: "gap", "linked-lists": "gap", trees: "gap", "binary-trees": "unassessed", bst: "unassessed", "avl-trees": "gap",
};

function GraphPreview({ height }: { height: string }) {
  const [sel, setSel] = useState<string | null>("avl-trees");
  const chain = ["pointers", "linked-lists", "trees", "binary-trees", "bst", "avl-trees"];
  return (
    <div style={{ minHeight: height }} role="region" aria-label="Illustrative AVL Trees prerequisite chain" className="flex flex-col justify-center">
      <p className="mb-3 text-center text-xs text-muted-fg">Prerequisite chain · select a concept to inspect its sample state</p>
      <div className="flex items-center gap-2 overflow-x-auto pb-2" role="group" aria-label="Concepts from Pointers to AVL Trees">
        {chain.map((id, index) => {
          const concept = previewIdx.byId.get(id);
          if (!concept) return null;
          const state = DEMO_STATES[id] ?? "unassessed";
          const meta = STATUS_META[state];
          return (
            <div key={id} className="flex shrink-0 items-center gap-2">
              <button onClick={() => setSel(id)} aria-pressed={sel === id}
                className={`card-solid flex min-h-16 w-36 flex-col justify-center rounded-xl p-3 text-left ${sel === id ? "ring-2 ring-brand" : ""}`}>
                <span className="text-sm font-semibold">{concept.name}</span>
                <span className="mt-1 text-xs" style={{ color: meta.textColour }}>{meta.label}</span>
              </button>
              {index < chain.length - 1 && <ArrowRight className="h-4 w-4 shrink-0 text-muted-fg" aria-hidden />}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-center text-sm text-muted-fg">Selected: <strong className="text-[var(--fg)]">{sel ? previewIdx.byId.get(sel)?.name : "None"}</strong></p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><GraphLegend /><span className="font-mono text-[11px] text-muted-fg">Illustrative example, not real student data</span></div>
    </div>
  );
}

function DemoWalkthrough() {
  const [step, setStep] = useState(0);
  const [branch, setBranch] = useState("CSE");
  const [semester, setSemester] = useState(3);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const pointerQuestion = curriculumJson.questions.find((question) => question.c === "pointers");
  if (!pointerQuestion) throw new Error("The walkthrough requires a Pointers sample question");

  const titles = ["Choose a starting point", "Trace the prerequisites", "Try one Pointers question"];
  const nextLabels = ["Trace AVL Trees", "Try one sample question", checked ? "Start over" : "Check sample answer"];
  function advance() {
    if (step < 2) {
      setStep(step + 1);
      return;
    }
    if (!checked) {
      setChecked(true);
      return;
    }
    setStep(0);
    setSelected(null);
    setChecked(false);
  }

  return (
    <GlassCard className="mt-4 text-left">
      <p className="label-mono text-brand">60-second try-it-now · illustrative, not saved</p>
      <h2 className="mt-2 text-lg font-semibold">{titles[step]}</h2>
      {step === 0 && (
        <>
          <p className="mt-2 text-sm text-muted-fg">Pick a study context, then try a short diagnosis on AVL Trees. You can explore this before creating an account.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">Branch<input className="input mt-1" value={branch} onChange={(event) => setBranch(event.target.value)} maxLength={80} /></label>
            <label className="text-sm font-medium">Current semester<select className="input mt-1" value={semester} onChange={(event) => setSemester(Number(event.target.value))}>{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          </div>
        </>
      )}
      {step === 1 && <p className="mt-2 text-sm text-muted-fg" aria-live="polite">For this {branch || "CS"} · semester {semester} example, one prerequisite branch is AVL Trees → Binary Search Trees → Binary Trees → Trees → Linked Lists → Pointers. A full diagnosis checks evidence at each assessed concept.</p>}
      {step === 2 && (
        <div className="mt-3">
          <p className="text-sm font-medium">{pointerQuestion.q}</p>
          <div className="mt-3 space-y-2" role="radiogroup" aria-label="Sample Pointers answer">
            {pointerQuestion.o.map((option, index) => (
              <button key={option} type="button" role="radio" aria-checked={selected === index} disabled={checked}
                onClick={() => setSelected(index)} className={`block w-full rounded-xl border p-3 text-left text-sm ${selected === index ? "border-brand bg-brand/10" : "border-slate-500/20"}`}>
                {option}
              </button>
            ))}
          </div>
          {checked && <p role="status" className="mt-3 rounded-xl bg-brand/10 p-3 text-sm">{selected === pointerQuestion.a ? "Correct. One answer is only one piece of evidence; it does not prove mastery." : `Not quite. ${pointerQuestion.e}`} A full diagnosis uses several questions before suggesting a study priority.</p>}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-xs text-muted-fg">Step {step + 1} of 3</span>
        <button className="btn-outline" disabled={step === 2 && selected === null && !checked} onClick={advance}>
          {nextLabels[step]} <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </GlassCard>
  );
}

const steps = [
  { icon: Target, title: "Identify your struggle", text: "Pick the concept that feels hard, like AVL Trees." },
  { icon: GitBranch, title: "Diagnose prerequisites", text: "Short quizzes walk backwards through what it depends on." },
  { icon: Search, title: "Find the root cause", text: "Branches you pass stop expanding. Weak ones keep going." },
  { icon: Route, title: "Generate your path", text: "A minimal, ordered list: prerequisites first." },
  { icon: BarChart3, title: "Track your mastery", text: "Every result updates your knowledge map." },
];

export function LandingPage() {
  return (
    <main>
      <section className="relative overflow-hidden">
        <div className="grid-bg pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-4 pb-12 pt-16 text-center sm:pt-24">
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="label-mono">Debug your knowledge, not your confidence.</motion.p>
          <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto mt-4 max-w-3xl text-4xl font-bold leading-tight sm:text-6xl">
            You're not bad at coding. You're missing a <span className="text-alert">prerequisite</span>.
          </motion.h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-fg">Trace your learning difficulties back to their actual root cause. Discover what you missed, fix the foundation, and master what comes next.</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button className="btn-primary" onClick={() => document.getElementById("demo-walkthrough")?.scrollIntoView({ behavior: "smooth", block: "center" })}>Try the 60-second walkthrough <ArrowRight className="h-4 w-4" /></button>
            <Link to="/register" className="btn-outline">Create an account</Link>
          </div>
        </div>
        <div className="relative mx-auto max-w-5xl px-4"><GlassCard className="!p-3"><GraphPreview height="clamp(230px, 32vh, 310px)" /></GlassCard></div>
        <div id="demo-walkthrough" className="relative mx-auto max-w-3xl scroll-mt-24 px-4"><DemoWalkthrough /></div>
      </section>

      <section className="mx-auto mt-24 grid max-w-6xl gap-6 px-4 md:grid-cols-2">
        <GlassCard><p className="label-mono text-alert">The problem</p><h2 className="mt-2 text-2xl font-bold">You keep studying the symptom.</h2><p className="mt-3 text-muted-fg">"I understand the lecture but can't implement it." "I passed the earlier subject but something is still missing." Most platforms hand you more content on the topic you're stuck on, even when the real gap is two levels down.</p></GlassCard>
        <GlassCard><p className="label-mono text-brand">The StackTrace approach</p><h2 className="mt-2 text-2xl font-bold">Treat knowledge as a dependency graph.</h2><p className="mt-3 text-muted-fg">Every concept has prerequisites. StackTrace traverses them backwards, checks each with a short quiz, and reports the deepest weak foundation as the most likely root cause, with an explanation.</p></GlassCard>
      </section>

      <section className="mx-auto mt-12 max-w-4xl px-4">
        <GlassCard>
          <p className="label-mono">Who it is for</p>
          <h2 className="mt-2 text-2xl font-bold">For CS students learning one concept on top of another.</h2>
          <p className="mt-3 text-muted-fg">Use it when lectures, coding practice or exam revision keep exposing the same gap. Pick your branch and semester during onboarding, then diagnose a topic from Data Structures, DBMS or Operating Systems.</p>
        </GlassCard>
      </section>

      <section id="how-it-works" className="mx-auto mt-24 max-w-6xl scroll-mt-24 px-4">
        <p className="label-mono text-center">How it works</p>
        <h2 className="mt-2 text-center text-3xl font-bold">Five steps from confusion to clarity</h2>
        <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((s, i) => (
            <li key={s.title}><GlassCard className="h-full !p-5"><span className="font-mono text-xs text-brand">0{i + 1}</span><s.icon className="mt-3 h-6 w-6 text-brand" aria-hidden /><h3 className="mt-3 font-semibold">{s.title}</h3><p className="mt-1 text-sm text-muted-fg">{s.text}</p></GlassCard></li>
          ))}
        </ol>
      </section>

      <section className="mx-auto mt-24 max-w-6xl px-4">
        <div className="grid items-center gap-8 md:grid-cols-2">
          <div>
            <p className="label-mono">Knowledge heatmap</p>
            <h2 className="mt-2 text-3xl font-bold">See your whole curriculum at a glance.</h2>
            <p className="mt-3 text-muted-fg">Green for mastered, amber for shaky, red for gaps, grey for not yet assessed. Zoom, pan, search, and filter by semester. Tap any concept to see its prerequisites.</p>
            <Link to="/register" className="btn-primary mt-6">Build my map <MapIcon className="h-4 w-4" /></Link>
          </div>
          <GlassCard className="!p-5">
            <div className="grid grid-cols-4 gap-2" role="img" aria-label="Sample heatmap of concepts coloured by mastery state">
              {previewIdx.curriculum.concepts.map((c) => {
                const st = DEMO_STATES[c.slug] ?? "unassessed";
                const bg = { mastered: "bg-green-700", shaky: "bg-amber-700", gap: "bg-alert-600", unassessed: "bg-slate-600", learning: "bg-brand-700" }[st];
                return <div key={c.id} className={`${bg} flex aspect-square items-end rounded-xl p-1.5 text-[10px] font-semibold leading-tight text-white`}>{c.name}</div>;
              })}
            </div>
            <p className="mt-3 font-mono text-[11px] text-muted-fg">Illustrative demo data</p>
          </GlassCard>
        </div>
      </section>

      <section className="mx-auto mt-24 max-w-6xl px-4">
        <div className="grid gap-4 sm:grid-cols-3">
          {[[String(curriculumJson.concepts.length), "concepts across three starter CS subjects"], [String(curriculumJson.questions.length), "original diagnostic questions with explanations"], ["0.7", "default mastery threshold, configurable"]].map(([n, l]) => (
            <GlassCard key={l} className="text-center"><p className="font-display text-4xl font-bold text-brand">{n}</p><p className="mt-1 text-sm text-muted-fg">{l}</p></GlassCard>
          ))}
        </div>
        <p className="mt-2 text-center text-xs text-muted-fg">Figures describe the current MVP content, not student outcomes.</p>
      </section>

      <section className="mx-auto mt-24 max-w-3xl px-4 text-center">
        <GlassCard className="!p-10">
          <h2 className="text-3xl font-bold">Find your missing prerequisite.</h2>
          <p className="mt-2 text-muted-fg">It takes a few minutes to run your first StackTrace.</p>
          <Link to="/register" className="btn-primary mt-6">Get started free <ArrowRight className="h-4 w-4" /></Link>
        </GlassCard>
      </section>
    </main>
  );
}

export function FeaturesPage() {
  const features = [
    ["Backward diagnostic engine", "Breadth-first traversal of the prerequisite DAG with visited tracking, cycle detection and a configurable mastery threshold."],
    ["Root-cause report", "The deepest weak prerequisite, the full dependency chain, and a plain-language explanation. Always worded as an estimate."],
    ["Personalised learning path", "A minimal path sorted with Kahn's algorithm so prerequisites always come first, with objectives, resources and progress tracking."],
    ["Knowledge heatmap", "An interactive curriculum graph with zoom, pan, search and semester filters, usable on phones."],
    ["Server-graded answers", "Correct answers never reach your browser before you submit, and mastery is computed in the database, not trusted from the client."],
    ["History and analytics", "Mastery progression, weekly activity, subject progress and gap reduction, built only from your saved records."],
    ["Installable PWA", "Add it to your home screen. The app shell loads fast and shows an offline page; diagnostics need a connection."],
    ["Light and dark themes", "A clean light design by default, with a dark option."],
  ];
  return (
    <main className="mx-auto max-w-6xl px-4 pt-16">
      <p className="label-mono">Features</p><h1 className="mt-2 text-4xl font-bold">Built to find root causes</h1>
      <div className="mt-10 grid gap-4 sm:grid-cols-2">{features.map(([t, d]) => <GlassCard key={t}><h2 className="text-lg font-semibold">{t}</h2><p className="mt-1 text-sm text-muted-fg">{d}</p></GlassCard>)}</div>
      <Link to="/register" className="btn-primary mt-10">Start Diagnosing</Link>
    </main>
  );
}

export function AboutPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 pt-16">
      <p className="label-mono">About</p><h1 className="mt-2 text-4xl font-bold">A debugger for human understanding</h1>
      <div className="mt-6 space-y-4 text-muted-fg">
        <p>Computer Science is cumulative. A student who struggles with AVL Trees may really be missing Pointers, two or three prerequisites down. StackTrace models the curriculum as a directed acyclic graph and investigates that chain instead of recommending more material on the symptom.</p>
        <p>The current curriculum covers selected topics in Data Structures, Database Management Systems and Operating Systems for CSE. The prerequisite graph is manually curated and the questions are original. It is a starting point, not a claim to cover a full B.Tech syllabus.</p>
      </div>
      <GlassCard className="mt-8">
        <h2 className="text-lg font-semibold">Honest limitations</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-fg">
          <li>A short quiz cannot prove complete understanding; results are evidence-based estimates.</li>
          <li>Diagnostic accuracy depends on question quality and coverage.</li>
          <li>A root cause is a likely explanation, never a guaranteed causal fact.</li>
          <li>Mastery uses a simple rule-based threshold. Bayesian Knowledge Tracing is future work.</li>
        </ul>
      </GlassCard>
    </main>
  );
}

export function NotFoundPage() {
  return <main className="grid min-h-[60vh] place-items-center p-6 text-center"><div><p className="label-mono">404</p><h1 className="mt-2 text-3xl font-bold">Stack trace not found</h1><p className="mt-1 text-muted-fg">That page doesn't exist.</p><Link to="/" className="btn-primary mt-5">Go home</Link></div></main>;
}
