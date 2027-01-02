import { createClient, SupabaseClient } from "npm:@supabase/supabase-js@2";

export function getServiceClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function getUserClient(req: Request): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const authHeader = req.headers.get("authorization") || "";
  return createClient(url, anonKey, {
    global: {
      headers: authHeader ? { Authorization: authHeader } : {},
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function requireAdmin(req: Request): Promise<{ ok: true; userId: string; email: string } | { ok: false; status: number; message: string }> {
  const authHeader = req.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return { ok: false, status: 401, message: "Missing authorization token" };
  }

  const userClient = getUserClient(req);
  const { data: userData, error } = await userClient.auth.getUser();
  if (error || !userData?.user) {
    return { ok: false, status: 401, message: "Invalid session token" };
  }

  const service = getServiceClient();
  const { data: profile } = await service
    .from("profiles")
    .select("role, email")
    .eq("id", userData.user.id)
    .single();

  if (!profile || profile.role !== "admin") {
    return { ok: false, status: 403, message: "Admin access required" };
  }

  return { ok: true, userId: userData.user.id, email: profile.email || userData.user.email || "" };
}
