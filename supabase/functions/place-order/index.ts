// Server-authoritative Order Placement Edge Function
// Client NEVER sets price, discount, fee, or payment status.

import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { getUserClient } from "../_shared/supabase.ts";
import { checkRateLimit } from "../_shared/security.ts";
import { notifyOrderEvent } from "../_shared/notify.ts";

Deno.serve(async (req: Request) => {
  const pre = handlePreflight(req);
  if (pre) return pre;
  if (req.method !== "POST") {
    return jsonResponse(req, { ok: false, message: "Method not allowed" }, 405);
  }

  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!checkRateLimit(`place-order:${clientIp}`, 15, 60_000)) {
    return jsonResponse(req, { ok: false, message: "অনেক বেশি অনুরোধ পাঠানো হয়েছে। ১ মিনিট পরে চেষ্টা করুন।" }, 429);
  }

  try {
    const body = await req.json();
    const userClient = getUserClient(req);

    // Pick ONLY whitelisted fields — intentionally drop price/total/status/paymentStatus
    const safePayload = {
      gameSlug: String(body.gameSlug || ""),
      packageId: String(body.packageId || ""),
      playerId: String(body.playerId || ""),
      serverId: String(body.serverId || ""),
      customerName: String(body.customerName || ""),
      customerPhone: String(body.customerPhone || ""),
      customerEmail: String(body.customerEmail || ""),
      paymentMethod: String(body.paymentMethod || ""),
      trxId: String(body.trxId || ""),
      payerNumber: String(body.payerNumber || ""),
      couponCode: String(body.couponCode || ""),
      idempotencyKey: String(body.idempotencyKey || req.headers.get("x-idempotency-key") || ""),
    };

    const { data, error } = await userClient.rpc("create_order_atomic", {
      p_payload: safePayload,
    });

    if (error) {
      if (error.code === "23505") {
        return jsonResponse(req, { ok: false, message: "এই Transaction ID আগেই ব্যবহার করা হয়েছে!" }, 409);
      }
      return jsonResponse(req, { ok: false, message: error.message || "Order creation failed" }, 400);
    }

    if (data && data.ok && !data.duplicate) {
      // Fire Telegram & Email notifications cleanly
      await notifyOrderEvent(data.autoVerified ? "paid" : "placed", {
        orderCode: data.orderCode,
        gameTitle: data.gameTitle,
        packageName: data.packageName,
        totalAmount: Number(data.totalAmount || 0),
        playerId: safePayload.playerId,
        serverId: safePayload.serverId,
        customerName: safePayload.customerName,
        customerPhone: safePayload.customerPhone,
        customerEmail: safePayload.customerEmail,
        paymentMethod: data.paymentMethod,
        paymentStatus: data.paymentStatus,
        status: data.status,
        trxId: safePayload.trxId || null,
      });

      // If auto-verified (Wallet / matched SMS), attempt auto-topup adapter cleanly
      if (data.autoVerified && Deno.env.get("TOPUP_API_URL") && Deno.env.get("INTERNAL_FUNCTION_SECRET")) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
        fetch(`${supabaseUrl}/functions/v1/auto-topup`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-internal-secret": Deno.env.get("INTERNAL_FUNCTION_SECRET") || "",
          },
          body: JSON.stringify({ orderId: data.orderId }),
        }).catch(() => {});
      }
    }

    return jsonResponse(req, data, data?.ok ? 200 : 400);
  } catch {
    return jsonResponse(req, { ok: false, message: "Invalid request payload" }, 400);
  }
});
