import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ErrorState, GlassCard, PageSkeleton } from "@/components/ui/primitives";
import { useProfile } from "@/hooks/useData";
import { useCurriculum } from "@/hooks/useData";
import { buildGraph } from "@/lib/graph/dag";
import { supabase } from "@/lib/supabase/client";

interface EditableQuestion {
  id: string;
  body: string;
  options: string[];
  correct_index: number;
  explanation: string;
  difficulty: number;
}

function QuestionEditor({ question }: { question: EditableQuestion }) {
  const [body, setBody] = useState(question.body);
  const [options, setOptions] = useState(question.options.join("\n"));
  const [correctIndex, setCorrectIndex] = useState(question.correct_index);
  const [explanation, setExplanation] = useState(question.explanation);
  const [difficulty, setDifficulty] = useState(question.difficulty);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setBody(question.body);
    setOptions(question.options.join("\n"));
    setCorrectIndex(question.correct_index);
    setExplanation(question.explanation);
    setDifficulty(question.difficulty);
    setError("");
    setSaved(false);
  }, [question]);

  async function saveQuestion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const optionList = options.split("\n").map((option) => option.trim()).filter(Boolean);
    if (optionList.length !== 4) {
      setError("Enter exactly four non-empty answer options, one per line.");
      return;
    }
    if (!body.trim() || !explanation.trim()) {
      setError("A question and its explanation are required.");
      return;
    }
    if (!supabase) {
      setError("Question editing requires a configured Supabase project.");
      return;
    }
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const { error: updateError } = await supabase.from("questions").update({
        body: body.trim(),
        options: optionList,
        correct_index: correctIndex,
        explanation: explanation.trim(),
        difficulty,
      }).eq("id", question.id);
      if (updateError) throw updateError;
      setSaved(true);
    } catch {
      setError("We couldn't save this question. Check administrator access and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-3 rounded-xl border border-slate-500/15 p-4" onSubmit={saveQuestion}>
      <label className="block text-sm font-medium">Question<textarea className="input mt-1 min-h-20" value={body} onChange={(event) => setBody(event.target.value)} required /></label>
      <label className="block text-sm font-medium">Four options, one per line<textarea className="input mt-1 min-h-28" value={options} onChange={(event) => setOptions(event.target.value)} required /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium">Correct option
          <select className="input mt-1" value={correctIndex} onChange={(event) => setCorrectIndex(Number(event.target.value))}>
            {[0, 1, 2, 3].map((index) => <option key={index} value={index}>Option {index + 1}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium">Difficulty
          <select className="input mt-1" value={difficulty} onChange={(event) => setDifficulty(Number(event.target.value))}>
            {[1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>{level}</option>)}
          </select>
        </label>
      </div>
      <label className="block text-sm font-medium">Explanation<textarea className="input mt-1 min-h-20" value={explanation} onChange={(event) => setExplanation(event.target.value)} required /></label>
      {error && <p role="alert" className="text-sm text-alert">{error}</p>}
      {saved && <p role="status" className="text-sm text-mastered">Question saved.</p>}
      <button className="btn-outline" disabled={busy}>{busy ? "Saving…" : "Save question"}</button>
    </form>
  );
}

export default function AdminPage() {
  const profileQuery = useProfile();
  const { idx, isLoading: curriculumLoading, error: curriculumError, refetch } = useCurriculum();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [semester, setSemester] = useState(1);
  const [difficulty, setDifficulty] = useState(1);
  const [objectivesText, setObjectivesText] = useState("");
  const [prerequisitesText, setPrerequisitesText] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const concept = idx?.byId.get(selectedId);
  const questionsQuery = useQuery({
    queryKey: ["admin-questions", selectedId],
    enabled: profileQuery.data?.role === "admin" && !!selectedId && !!supabase,
    queryFn: async () => {
      if (!supabase) throw new Error("Supabase is not configured");
      const { data, error } = await supabase.from("questions").select("id, body, options, correct_index, explanation, difficulty")
        .eq("concept_id", selectedId).order("difficulty").order("body");
      if (error) throw error;
      return data as EditableQuestion[];
    },
  });

  useEffect(() => {
    if (concept) {
      setName(concept.name);
      setDescription(concept.description);
      setSemester(concept.semester);
      setDifficulty(concept.difficulty);
      setObjectivesText(concept.objectives.join("\n"));
      setPrerequisitesText(concept.prerequisites.map((id) => idx?.byId.get(id)?.slug ?? "").filter(Boolean).join(", "));
      setSaved(false);
      setSaveError("");
    }
  }, [concept, idx]);

  if (profileQuery.isLoading || curriculumLoading) return <PageSkeleton />;
  if (profileQuery.isError) return <ErrorState message="We couldn't verify administrator access." onRetry={() => profileQuery.refetch()} />;
  if (profileQuery.data?.role !== "admin") {
    return <GlassCard className="mx-auto max-w-xl"><h1 className="text-xl font-semibold">Administrator access required</h1><p className="mt-2 text-sm text-muted-fg">Content editing is restricted to administrator accounts.</p></GlassCard>;
  }
  if (curriculumError || !idx) return <ErrorState message="The curriculum couldn't be loaded." onRetry={() => refetch()} />;

  async function saveConcept(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!concept || !supabase || saving) return;
    setSaving(true);
    setSaveError("");
    setSaved(false);
    const prerequisiteSlugs = prerequisitesText.split(/[,\n]/).map((slug) => slug.trim()).filter(Boolean);
    const concepts = idx!.curriculum.concepts;
    const bySlug = new Map(concepts.map((item) => [item.slug, item]));
    const prerequisites = prerequisiteSlugs.map((slug) => bySlug.get(slug));
    if (prerequisites.some((item) => !item)) {
      setSaveError("Every prerequisite must match an existing concept slug.");
      setSaving(false);
      return;
    }
    try {
      const { issues } = buildGraph(concepts.map((item) => ({
        id: item.slug,
        prerequisites: item.id === concept.id
          ? prerequisiteSlugs
          : item.prerequisites.map((id) => idx!.byId.get(id)?.slug ?? id),
      })));
      if (issues.missingPrerequisites.length) throw new Error("missing");
    } catch {
      setSaveError("Those prerequisite links are invalid or create a cycle. Review the links and try again.");
      setSaving(false);
      return;
    }
    try {
      const { error } = await supabase.rpc("admin_update_concept", {
        p_concept_id: concept.id,
        p_name: name.trim(),
        p_description: description.trim(),
        p_semester: semester,
        p_difficulty: difficulty,
        p_objectives: objectivesText.split("\n").map((objective) => objective.trim()).filter(Boolean),
        p_prerequisite_ids: prerequisites.map((item) => item!.id),
      });
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ["curriculum"] });
      setSaved(true);
    } catch {
      setSaveError("We couldn't save this concept. Check administrator access and the prerequisite links.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <header><p className="label-mono">Content management</p><h1 className="mt-1 text-3xl font-bold">Curriculum editor</h1><p className="mt-1 text-sm text-muted-fg">Changes are validated in the browser and again by the database before saving.</p></header>
      <GlassCard>
        <label className="block max-w-lg text-sm font-medium">Concept
          <select className="input mt-1" value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
            <option value="">Choose a concept</option>
            {idx.curriculum.concepts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
      </GlassCard>
      {concept && (
        <>
          <GlassCard>
            <h2 className="text-lg font-semibold">Concept and prerequisites</h2>
            <form className="mt-4 space-y-3" onSubmit={saveConcept}>
              <label className="block text-sm font-medium">Name<input className="input mt-1" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} maxLength={120} /></label>
              <label className="block text-sm font-medium">Description<textarea className="input mt-1 min-h-20" value={description} onChange={(event) => setDescription(event.target.value)} /></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium">Semester<input className="input mt-1" type="number" min={1} max={12} value={semester} onChange={(event) => setSemester(Number(event.target.value))} /></label>
                <label className="block text-sm font-medium">Difficulty<input className="input mt-1" type="number" min={1} max={5} value={difficulty} onChange={(event) => setDifficulty(Number(event.target.value))} /></label>
              </div>
              <label className="block text-sm font-medium">Learning objectives, one per line<textarea className="input mt-1 min-h-24" value={objectivesText} onChange={(event) => setObjectivesText(event.target.value)} /></label>
              <label className="block text-sm font-medium">Prerequisite slugs, comma separated<textarea className="input mt-1 min-h-20 font-mono text-xs" value={prerequisitesText} onChange={(event) => setPrerequisitesText(event.target.value)} /></label>
              {saveError && <p role="alert" className="text-sm text-alert">{saveError}</p>}
              {saved && <p role="status" className="text-sm text-mastered">Concept and prerequisite links saved.</p>}
              <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : "Save concept"}</button>
            </form>
          </GlassCard>
          <section className="space-y-3">
            <div><h2 className="text-lg font-semibold">Questions</h2><p className="text-sm text-muted-fg">Each question must keep exactly four non-empty options.</p></div>
            {questionsQuery.isLoading ? <PageSkeleton /> : questionsQuery.isError ? <ErrorState message="Questions couldn't be loaded for editing." onRetry={() => questionsQuery.refetch()} /> : questionsQuery.data?.length ? (
              questionsQuery.data.map((question) => <QuestionEditor key={question.id} question={question} />)
            ) : <GlassCard><p className="text-sm text-muted-fg">No questions are available for this concept.</p></GlassCard>}
          </section>
        </>
      )}
    </div>
  );
}
