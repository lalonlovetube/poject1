// Automated Payment Checkout Creator (UddoktaPay & SSLCommerz adapters)
// ALWAYS reads authoritative total_amount from PostgreSQL — NEVER trusts client amount!

import { handlePreflight, jsonResponse } from "../_shared/cors.ts";
import { getServiceClient } from "../_shared/supabase.ts";
import { checkRateLimit, getAllowedSiteBaseUrl, isValidUuid } from "../_shared/security.ts";

Deno.serve(async (req: Request) => {
  const pre = handlePreflight(req);
  if (pre) return pre;
  if (req.method !== "POST") {
    return jsonResponse(req, { ok: false, message: "Method not allowed" }, 405);
  }

  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!checkRateLimit(`create-payment:${clientIp}`, 12, 60_000)) {
    return jsonResponse(req, { ok: false, message: "Too many requests" }, 429);
  }

  try {
    const body = await req.json();
    const orderId = String(body.orderId || "").trim();
    const orderCode = String(body.orderCode || "").trim().toUpperCase();
    if (!isValidUuid(orderId) || !orderCode) {
      return jsonResponse(req, { ok: false, message: "Valid orderId and orderCode required" }, 400);
    }

    const db = getServiceClient();
    const { data: order, error } = await db
      .from("orders")
      .select("id, order_code, game_title, package_name, total_amount, customer_name, customer_email, customer_phone, payment_provider, payment_status")
      .eq("id", orderId)
      .eq("order_code", orderCode)
      .single();

    if (error || !order) {
      return jsonResponse(req, { ok: false, message: "Order not found" }, 404);
    }
    if (order.payment_status === "paid") {
      return jsonResponse(req, { ok: false, message: "Order is already paid" }, 409);
    }

    const baseSite = getAllowedSiteBaseUrl();
    const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
    const redirectUrl = `${baseSite}/track.html?id=${encodeURIComponent(order.order_code)}&payment=success`;
    const cancelUrl = `${baseSite}/track.html?id=${encodeURIComponent(order.order_code)}&payment=cancelled`;
    const webhookUrl = `${supabaseUrl}/functions/v1/payment-webhook?provider=${encodeURIComponent(order.payment_provider)}`;

    // --- Adapter 1: UddoktaPay (Sandbox / Live) ---
    if (order.payment_provider === "uddoktapay") {
      const apiKey = (Deno.env.get("UDDOKTAPAY_API_KEY") || "").trim();
      const baseUrl = (Deno.env.get("UDDOKTAPAY_BASE_URL") || "https://sandbox.uddoktapay.com").replace(/\/+$/, "");
      if (!apiKey) {
        return jsonResponse(req, { ok: false, message: "UddoktaPay API key এখনো কনফিগার করা হয়নি। Manual পেমেন্ট ব্যবহার করুন।" }, 503);
      }

      const gwRes = await fetch(`${baseUrl}/api/checkout-v2`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "RT-UDDOKTAPAY-API-KEY": apiKey,
        },
        body: JSON.stringify({
          full_name: order.customer_name || "Customer",
          email: order.customer_email || "customer@example.com",
          amount: String(order.total_amount),
          metadata: { order_id: order.id, order_code: order.order_code },
          redirect_url: redirectUrl,
          cancel_url: cancelUrl,
          webhook_url: webhookUrl,
        }),
      });
      const data = await gwRes.json();
      if (data?.payment_url) {
        return jsonResponse(req, { ok: true, paymentUrl: data.payment_url });
      }
      return jsonResponse(req, { ok: false, message: data?.message || "Payment gateway error" }, 502);
    }

    // --- Adapter 2: SSLCommerz (Official Merchant Sandbox / Live) ---
    if (order.payment_provider === "sslcommerz") {
      const storeId = (Deno.env.get("SSLCOMMERZ_STORE_ID") || "").trim();
      const storePass = (Deno.env.get("SSLCOMMERZ_STORE_PASS") || "").trim();
      const baseUrl = (Deno.env.get("SSLCOMMERZ_BASE_URL") || "https://sandbox.sslcommerz.com").replace(/\/+$/, "");
      if (!storeId || !storePass) {
        return jsonResponse(req, { ok: false, message: "SSLCommerz এখনো কনফিগার করা হয়নি। Manual পেমেন্ট ব্যবহার করুন।" }, 503);
      }

      const form = new URLSearchParams({
        store_id: storeId,
        store_passwd: storePass,
        total_amount: String(order.total_amount),
        currency: "BDT",
        tran_id: order.order_code,
        success_url: redirectUrl,
        fail_url: cancelUrl,
        cancel_url: cancelUrl,
        ipn_url: webhookUrl,
        product_name: `${order.game_title} - ${order.package_name}`,
        product_category: "Digital Topup",
        product_profile: "non-physical-goods",
        cus_name: order.customer_name || "Customer",
        cus_email: order.customer_email || "customer@example.com",
        cus_phone: order.customer_phone || "01700000000",
        cus_add1: "Dhaka",
        cus_city: "Dhaka",
        cus_country: "Bangladesh",
        shipping_method: "NO",
        value_a: order.id,
      });

      const gwRes = await fetch(`${baseUrl}/gwprocess/v4/api.php`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
      });
      const data = await gwRes.json();
      if (data?.status === "SUCCESS" && data?.GatewayPageURL) {
        return jsonResponse(req, { ok: true, paymentUrl: data.GatewayPageURL });
      }
      return jsonResponse(req, { ok: false, message: data?.failedreason || "SSLCommerz error" }, 502);
    }

    return jsonResponse(req, { ok: false, message: "This payment method does not use an online redirect." }, 400);
  } catch {
    return jsonResponse(req, { ok: false, message: "Payment initialization failed" }, 500);
  }
});
