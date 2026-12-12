import { motion } from "framer-motion";
import { CheckCircle2, Flag, XCircle } from "lucide-react";
import { useEffect, useRef } from "react";
import type { AnswerResult, PublicQuestion } from "@/lib/data/types";
import { cn } from "@/lib/utils";

interface Props {
  question: PublicQuestion;
  selected: number | null;
  feedback: AnswerResult | null;
  disabled?: boolean;
  onSelect: (i: number) => void;
  reported: boolean;
  reporting: boolean;
  onReport: () => void;
}

const LETTERS = ["A", "B", "C", "D"];

/** One multiple-choice question. Options are a radio group so keyboard and screen-reader use works. */
export function QuestionCard({ question, selected, feedback, disabled, onSelect, reported, reporting, onReport }: Props) {
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const questionRef = useRef<HTMLHeadingElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    questionRef.current?.focus();
  }, [question.id]);
  useEffect(() => {
    if (feedback) feedbackRef.current?.focus();
  }, [feedback]);

  return (
    <motion.div key={question.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
      <h2 ref={questionRef} tabIndex={-1} className="text-lg font-semibold leading-snug outline-none sm:text-xl">{question.body}</h2>
      <div role="radiogroup" aria-label="Answer options" className="mt-5 space-y-2.5">
        {question.options.map((opt, i) => {
          const isSelected = selected === i;
          const isCorrect = feedback && feedback.correctIndex === i;
          const isWrongPick = feedback && isSelected && !feedback.isCorrect;
          return (
            <button
              key={i}
              role="radio"
              aria-checked={isSelected}
              tabIndex={isSelected || (selected === null && i === 0) ? 0 : -1}
              disabled={disabled || !!feedback}
              onClick={() => onSelect(i)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowDown" && event.key !== "ArrowRight" && event.key !== "ArrowUp" && event.key !== "ArrowLeft") return;
                event.preventDefault();
                const delta = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : -1;
                const next = (i + delta + question.options.length) % question.options.length;
                onSelect(next);
                optionRefs.current[next]?.focus();
              }}
              ref={(element) => { optionRefs.current[i] = element; }}
              className={cn(
                "flex w-full min-h-[52px] items-start gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition sm:text-base",
                "hairline hover:border-brand/60 disabled:cursor-default",
                isSelected && !feedback && "border-brand bg-brand/10",
                isCorrect && "border-mastered bg-mastered/10",
                isWrongPick && "border-alert bg-alert/10",
              )}
            >
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md font-mono text-xs font-medium" style={{ background: "rgba(148,163,184,0.2)" }}>{LETTERS[i]}</span>
              <span className="flex-1 break-words">{opt}</span>
              {isCorrect && <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-mastered" aria-label="Correct answer" />}
              {isWrongPick && <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-alert" aria-label="Your answer was incorrect" />}
            </button>
          );
        })}
      </div>
      {feedback && (
        <motion.div ref={feedbackRef} tabIndex={-1} initial={{ opacity: 0 }} animate={{ opacity: 1 }} role="status" className={cn("mt-4 rounded-2xl p-4 text-sm outline-none", feedback.isCorrect ? "bg-mastered/10" : "bg-alert/10")}>
          <p className="font-semibold">{feedback.isCorrect ? "Correct" : "Not quite"}</p>
          <p className="mt-1 text-muted-fg">{feedback.explanation}</p>
        </motion.div>
      )}
      <button
        type="button"
        className="mt-4 inline-flex items-center gap-2 text-sm text-muted-fg hover:text-brand disabled:cursor-default"
        disabled={reported || reporting}
        onClick={onReport}
      >
        <Flag className="h-4 w-4" aria-hidden />
        {reported ? "Question reported" : reporting ? "Reporting…" : "Report a bad question"}
      </button>
    </motion.div>
  );
}
