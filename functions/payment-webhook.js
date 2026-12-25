// Firebase Cloud Functions: Automatic Payment Gateway & Webhook (Step 3)
// Deploy with: firebase deploy --only functions

const functions = require("firebase-functions");
const admin = require("firebase-admin");

if (!admin.apps.length) {
  admin.initializeApp();
}
const db = admin.firestore();

// Set these via: firebase functions:config:set payment.api_key="YOUR_KEY" payment.base_url="https://your-gateway.com"
const getConfig = () => {
  const cfg = functions.config().payment || {};
  return {
    apiKey: process.env.UDDOKTAPAY_API_KEY || cfg.api_key || "YOUR_API_KEY_HERE",
    baseUrl: process.env.UDDOKTAPAY_BASE_URL || cfg.base_url || "https://sandbox.uddoktapay.com"
  };
};

/**
 * 1. Create Payment Checkout Session (POST)
 */
exports.createPayment = functions.https.onRequest(async (req, res) => {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(204).send("");
  if (req.method !== "POST") return res.status(405).json({ ok: false, message: "Method not allowed" });

  try {
    const { orderId, amount, full_name, email, metadata, redirect_url, cancel_url, webhook_url } = req.body;
    if (!orderId || !amount) {
      return res.status(400).json({ ok: false, message: "orderId and amount are required" });
    }

    const { apiKey, baseUrl } = getConfig();
    const response = await fetch(`${baseUrl}/api/checkout-v2`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "RT-UDDOKTAPAY-API-KEY": apiKey
      },
      body: JSON.stringify({
        full_name: full_name || "Gamer",
        email: email || "customer@gametopupbd.com",
        amount: String(amount),
        metadata: metadata || { order_id: orderId },
        redirect_url,
        cancel_url,
        webhook_url
      })
    });

    const data = await response.json();
    return res.status(200).json(data);
  } catch (err) {
    console.error("createPayment error:", err);
    return res.status(500).json({ ok: false, message: "Internal server error" });
  }
});

/**
 * 2. Automatic Payment Webhook (POST)
 * Called by UddoktaPay automatically when customer completes payment.
 * Verifies the invoice and updates Firestore order to "paid".
 */
exports.paymentWebhook = functions.https.onRequest(async (req, res) => {
  if (req.method !== "POST") return res.status(405).send("Method not allowed");

  try {
    const { apiKey, baseUrl } = getConfig();

    // Verify webhook header signature
    const incomingKey = req.headers["rt-uddoktapay-api-key"];
    if (incomingKey !== apiKey) {
      return res.status(401).send("Unauthorized");
    }

    const { invoice_id, status, metadata, payment_method, transaction_id, amount } = req.body;
    const orderId = metadata && metadata.order_id;

    if (!orderId || !invoice_id) {
      return res.status(400).send("Missing order_id or invoice_id");
    }

    // Double-verify payment with gateway API
    const verifyRes = await fetch(`${baseUrl}/api/verify-payment`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "RT-UDDOKTAPAY-API-KEY": apiKey
      },
      body: JSON.stringify({ invoice_id })
    });
    const verified = await verifyRes.json();

    if (verified && verified.status === "COMPLETED") {
      await db.collection("orders").doc(orderId).update({
        paymentStatus: "paid",
        status: "paid",
        paymentMethod: verified.payment_method || payment_method || "",
        trxId: verified.transaction_id || transaction_id || "",
        paidAmount: Number(verified.amount || amount || 0),
        invoiceId: invoice_id,
        paidAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
    }

    return res.status(200).send("OK");
  } catch (err) {
    console.error("paymentWebhook error:", err);
    return res.status(500).send("Webhook Error");
  }
});
