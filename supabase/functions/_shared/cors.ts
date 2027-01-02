// Origin-aware CORS helper (never leaves "*" wide open in production when ALLOWED_ORIGINS is set)

export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") || "";
  const rawAllowed = Deno.env.get("ALLOWED_ORIGINS") || "";
  const allowedList = rawAllowed
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  let allowOrigin = "";
  if (allowedList.length === 0) {
    // Allow local/initial testing if ALLOWED_ORIGINS is not configured yet
    allowOrigin = origin || "*";
  } else if (origin && allowedList.includes(origin)) {
    allowOrigin = origin;
  } else {
    allowOrigin = allowedList[0];
  }

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-idempotency-key, x-internal-secret, x-sms-secret",
  };
}

export function jsonResponse(
  req: Request,
  body: unknown,
  status = 200
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...getCorsHeaders(req),
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function handlePreflight(req: Request): Response | null {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: getCorsHeaders(req) });
  }
  return null;
}
