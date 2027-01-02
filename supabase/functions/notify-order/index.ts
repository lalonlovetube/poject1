// Admin-triggered Telegram & Email Order Notification Dispatcher

import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { getServiceClient, requireAdmin } from "../_shared/supabase.ts";
import { isValidUuid } from "../_shared/security.ts";
import { notifyOrderEvent } from "../_shared/notify.ts";

Deno.serve(async (req: Request) => {
  const pre = handlePreflight(req);
  if (pre) return pre;
  if (req.method !== "POST") {
    return jsonResponse(req, { ok: false, message: "Method not allowed" }, 405);
  }

  const adminCheck = await requireAdmin(req);
  if (!adminCheck.ok) {
    return jsonResponse(req, { ok: false, message: adminCheck.message }, adminCheck.status);
  }

  try {
    const body = await req.json();
    const orderId = String(body.orderId || "").trim();
    const allowedEvents = ["placed", "paid", "completed", "cancelled", "refunded", "manual_review"] as const;
    const event = allowedEvents.includes(body.event) ? body.event : "completed";

    if (!isValidUuid(orderId)) {
      return jsonResponse(req, { ok: false, message: "Valid orderId required" }, 400);
    }

    const db = getServiceClient();
    const { data: order, error } = await db.from("orders").select("*").eq("id", orderId).single();
    if (error || !order) {
      return jsonResponse(req, { ok: false, message: "Order not found" }, 404);
    }

    const res = await notifyOrderEvent(event, {
      orderCode: order.order_code,
      gameTitle: order.game_title,
      packageName: order.package_name,
      totalAmount: Number(order.total_amount),
      playerId: order.player_id,
      serverId: order.server_id,
      customerName: order.customer_name,
      customerPhone: order.customer_phone,
      customerEmail: order.customer_email,
      paymentMethod: order.payment_method,
      paymentStatus: order.payment_status,
      status: order.status,
      trxId: order.trx_id,
      publicNote: order.public_note,
    });

    return jsonResponse(req, { ok: true, ...res });
  } catch {
    return jsonResponse(req, { ok: false, message: "Notification error" }, 500);
  }
});
