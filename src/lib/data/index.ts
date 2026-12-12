import { isSupabaseConfigured, supabase } from "../supabase/client";
import { createDemoRepo } from "./demoRepo";
import { createSupabaseRepo } from "./supabaseRepo";
import type { Repository } from "./types";

/** One repository for the whole app: Supabase when configured, local demo otherwise. */
export const repo: Repository = isSupabaseConfigured && supabase ? createSupabaseRepo(supabase) : createDemoRepo();
export * from "./types";
