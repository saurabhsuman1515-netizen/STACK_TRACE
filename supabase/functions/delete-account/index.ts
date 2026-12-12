import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function response(status: number, body?: { error: string }) {
  return new Response(body ? JSON.stringify(body) : null, {
    status,
    headers: { ...corsHeaders, ...(body ? { "Content-Type": "application/json" } : {}) },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return response(204);
  if (request.method !== "POST") return response(405, { error: "Method not allowed." });

  const authorization = request.headers.get("Authorization");
  const token = authorization?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return response(401, { error: "Sign in again before deleting your account." });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceRoleKey) {
    console.error("Account deletion function is missing its server-side Supabase configuration.");
    return response(500, { error: "Account deletion is temporarily unavailable." });
  }

  const admin = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error: authError } = await admin.auth.getUser(token);
  if (authError || !data.user) return response(401, { error: "Your session has expired. Sign in again." });

  const { error: deleteError } = await admin.auth.admin.deleteUser(data.user.id);
  if (deleteError) {
    console.error("Could not delete the authenticated account.", deleteError);
    return response(500, { error: "We couldn't delete your account. Please try again." });
  }

  return response(204);
});
