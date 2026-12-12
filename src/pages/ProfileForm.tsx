import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { Profile } from "@/lib/data/types";

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(120),
  college: z.string().trim().min(2, "Enter your college or university").max(160),
  branch: z.string().trim().min(2, "Enter your degree or branch").max(80),
  semester: z.coerce.number().int().min(1, "Choose 1 to 12").max(12, "Choose 1 to 12"),
  experience: z.enum(["beginner", "intermediate", "advanced"]),
  goals: z.string().trim().max(1000, "Keep it under 1000 characters"),
});
export type ProfileValues = z.infer<typeof profileSchema>;

export function ProfileForm({ initial, submitLabel, onSubmit }: { initial?: Partial<Profile>; submitLabel: string; onSubmit: (v: ProfileValues) => Promise<void> }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.input<typeof profileSchema>, unknown, ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: initial?.fullName ?? "", college: initial?.college ?? "", branch: initial?.branch || "CSE",
      semester: initial?.semester ?? 1, experience: initial?.experience ?? "beginner", goals: initial?.goals ?? "",
    },
  });
  const F = ({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) => (
    <label className="block"><span className="mb-1.5 block text-sm font-medium">{label}</span>{children}{error && <span role="alert" className="mt-1 block text-xs text-alert">{error}</span>}</label>
  );
  return (
    <form className="space-y-4" noValidate onSubmit={handleSubmit(onSubmit)}>
      <F label="Full name" error={errors.fullName?.message}><input className="input" {...register("fullName")} /></F>
      <F label="College / university" error={errors.college?.message}><input className="input" {...register("college")} /></F>
      <div className="grid gap-4 sm:grid-cols-2">
        <F label="Degree / branch" error={errors.branch?.message}><input className="input" {...register("branch")} /></F>
        <F label="Current semester" error={errors.semester?.message}><input className="input" type="number" min={1} max={12} inputMode="numeric" {...register("semester")} /></F>
      </div>
      <F label="Programming experience" error={errors.experience?.message}>
        <select className="input" {...register("experience")}>
          <option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option>
        </select>
      </F>
      <F label="Learning goals" error={errors.goals?.message}><textarea className="input min-h-[96px]" placeholder="e.g. Understand trees well enough for my DSA exam" {...register("goals")} /></F>
      <button className="btn-primary w-full sm:w-auto" disabled={isSubmitting}>{isSubmitting ? "Saving…" : submitLabel}</button>
    </form>
  );
}
