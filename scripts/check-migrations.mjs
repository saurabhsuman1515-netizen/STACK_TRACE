import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";

const directory = join(process.cwd(), "supabase", "migrations");
const files = readdirSync(directory).filter((file) => file.endsWith(".sql")).sort();
const valid = files.map((file) => file.match(/^(\d{4})_[a-z0-9_]+\.sql$/));

if (valid.some((match) => !match)) {
  throw new Error("Migration files must use the format NNNN_lowercase_description.sql.");
}

const numbers = valid.map((match) => Number(match[1]));
if (new Set(numbers).size !== numbers.length || numbers.some((number, index) => number !== index + 1)) {
  throw new Error("Migration numbers must be unique and consecutive, starting at 0001.");
}

const baseRef = process.env.BASE_REF;
if (baseRef && !/^0+$/.test(baseRef)) {
  try {
    const changed = execFileSync("git", ["diff", "--name-status", `${baseRef}...HEAD`, "--", "supabase/migrations"], { encoding: "utf8" });
    const editedAppliedMigrations = changed
      .split(/\r?\n/)
      .filter(Boolean)
      .filter((line) => line.startsWith("M\t") || line.startsWith("D\t"));
    if (editedAppliedMigrations.length) {
      throw new Error(`Applied migration files are immutable; add a new migration instead:\n${editedAppliedMigrations.join("\n")}`);
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Applied migration files are immutable;")) throw error;
    throw new Error(`Could not compare migrations against ${baseRef}. Ensure the base commit is available.`);
  }
}

console.log(`Validated ${files.length} numbered, immutable migration files.`);
