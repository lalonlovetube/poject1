// Optional Free-Testing MFS SMS Forwarder Webhook
// Far safer than legacy Apps Script: timing-safe secret + sender whitelist + outgoing-SMS filter + unique DB lock!

import { getServiceClient } from "../_shared/supabase.ts";
import { parseBangladeshMfsSms, timingSafeEqual } from "../_shared/security.ts";

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, message: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  const configuredSecret = (Deno.env.get("SMS_WEBHOOK_SECRET") || "").trim();
  if (configuredSecret.length < 16) {
    return new Response(JSON.stringify({ ok: false, message: "SMS webhook disabled or secret too short" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const body = await req.json();
    const incomingSecret = req.headers.get("x-sms-secret") || String(body.secret || "");
    if (!timingSafeEqual(incomingSecret, configuredSecret)) {
      return new Response(JSON.stringify({ ok: false, message: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const sender = String(body.sender || "").trim();
    const rawMessage = String(body.message || "").trim();

    // Enforce official sender whitelist so spoofed personal numbers cannot inject fake payments
    const allowedRaw = Deno.env.get("SMS_ALLOWED_SENDERS") || "bKash,NAGAD,16216,ROCKET,UPAY";
    const allowedSenders = allowedRaw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    if (!allowedSenders.includes(sender.toLowerCase())) {
      return new Response(JSON.stringify({ ok: false, message: "Sender not whitelisted" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const parsed = parseBangladeshMfsSms(rawMessage);
    if (!parsed.trxId || parsed.amount <= 0) {
      return new Response(JSON.stringify({ ok: false, message: "No incoming payment TrxID/amount matched" }), {
        status: 422,
        headers: { "Content-Type": "application/json" },
      });
    }

    const db = getServiceClient();
    const { error } = await db.from("payments").insert({
      trx_id: parsed.trxId,
      sender,
      provider: parsed.provider,
      amount: parsed.amount,
      used: false,
      raw_payload: rawMessage.slice(0, 500),
    });

    if (error && error.code === "23505") {
      return new Response(JSON.stringify({ ok: true, duplicate: true, trxId: parsed.trxId }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (error) {
      return new Response(JSON.stringify({ ok: false, message: "Database error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ok: true, trxId: parsed.trxId, amount: parsed.amount, provider: parsed.provider }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    return new Response(JSON.stringify({ ok: false, message: "Invalid JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
});
