// Automated Payment Webhook Handler (UddoktaPay & SSLCommerz IPN)
// Enforces: timing-safe key check, server double-verification, amount >= total, atomic idempotency!

import { getServiceClient } from "../_shared/supabase.ts";
import { isValidUuid, timingSafeEqual } from "../_shared/security.ts";
import { notifyOrderEvent } from "../_shared/notify.ts";

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const url = new URL(req.url);
  const provider = (url.searchParams.get("provider") || "uddoktapay").toLowerCase();
  const db = getServiceClient();

  try {
    // --- UddoktaPay Webhook ---
    if (provider === "uddoktapay") {
      const apiKey = (Deno.env.get("UDDOKTAPAY_API_KEY") || "").trim();
      const baseUrl = (Deno.env.get("UDDOKTAPAY_BASE_URL") || "https://sandbox.uddoktapay.com").replace(/\/+$/, "");
      if (!apiKey) return new Response("Gateway not configured", { status: 503 });

      const incomingKey = req.headers.get("rt-uddoktapay-api-key") || "";
      if (!timingSafeEqual(incomingKey, apiKey)) {
        return new Response("Unauthorized", { status: 401 });
      }

      const payload = await req.json();
      const invoiceId = String(payload?.invoice_id || "").trim();
      const orderId = String(payload?.metadata?.order_id || "").trim();
      if (!invoiceId || !isValidUuid(orderId)) {
        return new Response("Invalid webhook payload", { status: 400 });
      }

      // Mandatory server-to-server double verification
      const verifyRes = await fetch(`${baseUrl}/api/verify-payment`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "RT-UDDOKTAPAY-API-KEY": apiKey,
        },
        body: JSON.stringify({ invoice_id: invoiceId }),
      });
      const verified = await verifyRes.json();

      if (verified?.status !== "COMPLETED") {
        return new Response("Payment not completed", { status: 200 });
      }

      const paidAmount = Number(verified.amount || 0);
      const { data: markRes } = await db.rpc("mark_order_paid_atomic", {
        p_order_id: orderId,
        p_provider: "uddoktapay",
        p_trx_id: String(verified.transaction_id || ""),
        p_invoice_id: invoiceId,
        p_paid_amount: paidAmount,
        p_raw: {
          status: verified.status,
          payment_method: verified.payment_method,
          amount: paidAmount,
          invoice_id: invoiceId,
        },
      });

      if (markRes?.ok && !markRes.alreadyPaid) {
        await triggerPostPayment(db, orderId);
      }

      return new Response("OK", { status: 200 });
    }

    // --- SSLCommerz IPN ---
    if (provider === "sslcommerz") {
      const storeId = (Deno.env.get("SSLCOMMERZ_STORE_ID") || "").trim();
      const storePass = (Deno.env.get("SSLCOMMERZ_STORE_PASS") || "").trim();
      const baseUrl = (Deno.env.get("SSLCOMMERZ_BASE_URL") || "https://sandbox.sslcommerz.com").replace(/\/+$/, "");
      if (!storeId || !storePass) return new Response("Gateway not configured", { status: 503 });

      const form = await req.formData();
      const valId = String(form.get("val_id") || "").trim();
      const orderId = String(form.get("value_a") || "").trim();
      if (!valId || !isValidUuid(orderId)) {
        return new Response("Invalid IPN payload", { status: 400 });
      }

      const verifyUrl = `${baseUrl}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(valId)}&store_id=${encodeURIComponent(storeId)}&store_passwd=${encodeURIComponent(storePass)}&format=json`;
      const verified = await (await fetch(verifyUrl)).json();

      if (verified?.status !== "VALID" && verified?.status !== "VALIDATED") {
        return new Response("Not valid", { status: 200 });
      }

      const paidAmount = Number(verified.amount || 0);
      const { data: markRes } = await db.rpc("mark_order_paid_atomic", {
        p_order_id: orderId,
        p_provider: "sslcommerz",
        p_trx_id: String(verified.bank_tran_id || verified.tran_id || ""),
        p_invoice_id: valId,
        p_paid_amount: paidAmount,
        p_raw: {
          status: verified.status,
          card_type: verified.card_type,
          amount: paidAmount,
          val_id: valId,
        },
      });

      if (markRes?.ok && !markRes.alreadyPaid) {
        await triggerPostPayment(db, orderId);
      }

      return new Response("OK", { status: 200 });
    }

    return new Response("Unknown provider", { status: 400 });
  } catch {
    return new Response("Webhook processing error", { status: 500 });
  }
});

async function triggerPostPayment(db: ReturnType<typeof getServiceClient>, orderId: string) {
  const { data: order } = await db
    .from("orders")
    .select("*")
    .eq("id", orderId)
    .single();
  if (!order) return;

  await notifyOrderEvent("paid", {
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
  });

  const topupUrl = (Deno.env.get("TOPUP_API_URL") || "").trim();
  const internalSecret = (Deno.env.get("INTERNAL_FUNCTION_SECRET") || "").trim();
  if (topupUrl && internalSecret) {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    fetch(`${supabaseUrl}/functions/v1/auto-topup`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": internalSecret,
      },
      body: JSON.stringify({ orderId }),
    }).catch(() => {});
  }
}
