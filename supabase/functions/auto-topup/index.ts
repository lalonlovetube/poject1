// Reseller Auto-Topup Delivery Adapter
// Enforces atomic DB claim lock to prevent double-delivery & reads product code from package_internal!

import { getServiceClient, requireAdmin } from "../_shared/supabase.ts";
import { isValidUuid, timingSafeEqual } from "../_shared/security.ts";
import { notifyOrderEvent } from "../_shared/notify.ts";

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, message: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Authorize either internal service secret OR authenticated Admin user (for one-click retry)
  const internalSecret = (Deno.env.get("INTERNAL_FUNCTION_SECRET") || "").trim();
  const providedSecret = req.headers.get("x-internal-secret") || "";
  const isInternalCall = internalSecret.length >= 16 && timingSafeEqual(providedSecret, internalSecret);

  if (!isInternalCall) {
    const adminCheck = await requireAdmin(req);
    if (!adminCheck.ok) {
      return new Response(JSON.stringify({ ok: false, message: adminCheck.message }), {
        status: adminCheck.status,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  const db = getServiceClient();

  try {
    const { orderId } = await req.json();
    if (!isValidUuid(String(orderId || ""))) {
      return new Response(JSON.stringify({ ok: false, message: "Valid orderId required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const apiUrl = (Deno.env.get("TOPUP_API_URL") || "").trim();
    const apiKey = (Deno.env.get("TOPUP_API_KEY") || "").trim();
    if (!apiUrl || !apiKey) {
      await db
        .from("orders")
        .update({
          status: "manual_review",
          admin_note: "Auto-topup API not configured yet. Please deliver manually.",
        })
        .eq("id", orderId)
        .eq("payment_status", "paid");
      return new Response(JSON.stringify({ ok: false, reason: "api_not_configured" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Atomic row-lock claim prevents concurrent duplicate top-ups
    const { data: claim } = await db.rpc("claim_order_for_auto_topup", { p_order_id: orderId });
    if (!claim?.ok) {
      return new Response(JSON.stringify({ ok: false, reason: claim?.reason || "claim_failed" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const productCode = claim.providerProductCode || claim.packageName;
    const providerRes = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "X-Idempotency-Key": claim.orderCode,
      },
      body: JSON.stringify({
        orderCode: claim.orderCode,
        game: claim.gameSlug,
        productCode,
        playerId: claim.playerId,
        serverId: claim.serverId || "",
      }),
    });
    const result = await providerRes.json().catch(() => ({}));

    const { data: fullOrder } = await db.from("orders").select("*").eq("id", orderId).single();

    if (providerRes.ok && (result.success === true || result.status === "completed")) {
      await db
        .from("orders")
        .update({
          status: "completed",
          public_note: "ডেলিভারি সফলভাবে সম্পন্ন হয়েছে!",
          delivered_at: new Date().toISOString(),
          delivery_log: { ...(fullOrder?.delivery_log || {}), claiming: false, result },
        })
        .eq("id", orderId);

      if (fullOrder) {
        await notifyOrderEvent("completed", {
          orderCode: fullOrder.order_code,
          gameTitle: fullOrder.game_title,
          packageName: fullOrder.package_name,
          totalAmount: Number(fullOrder.total_amount),
          playerId: fullOrder.player_id,
          serverId: fullOrder.server_id,
          customerName: fullOrder.customer_name,
          customerPhone: fullOrder.customer_phone,
          customerEmail: fullOrder.customer_email,
          paymentMethod: fullOrder.payment_method,
          paymentStatus: fullOrder.payment_status,
          status: "completed",
          trxId: fullOrder.trx_id,
          publicNote: "ডেলিভারি সফলভাবে সম্পন্ন হয়েছে!",
        });
      }

      return new Response(JSON.stringify({ ok: true, status: "completed" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    await db
      .from("orders")
      .update({
        status: "manual_review",
        admin_note: String(result.message || "Auto-topup failed — manual check required."),
        delivery_log: { ...(fullOrder?.delivery_log || {}), claiming: false, lastError: result },
      })
      .eq("id", orderId);

    if (fullOrder) {
      await notifyOrderEvent("manual_review", {
        orderCode: fullOrder.order_code,
        gameTitle: fullOrder.game_title,
        packageName: fullOrder.package_name,
        totalAmount: Number(fullOrder.total_amount),
        playerId: fullOrder.player_id,
        serverId: fullOrder.server_id,
        customerName: fullOrder.customer_name,
        customerPhone: fullOrder.customer_phone,
        paymentMethod: fullOrder.payment_method,
        paymentStatus: fullOrder.payment_status,
        status: "manual_review",
        trxId: fullOrder.trx_id,
        publicNote: "Auto-delivery failed; admin check needed.",
      });
    }

    return new Response(JSON.stringify({ ok: false, status: "manual_review" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    return new Response(JSON.stringify({ ok: false, message: "Internal error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
