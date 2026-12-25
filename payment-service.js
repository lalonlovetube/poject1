// Payment Gateway Service for Frontend (Step 3)
// Supports UddoktaPay (bKash/Nagad/Rocket automation) or SSLCommerz via backend endpoint

const PAYMENT_CONFIG = {
  // Replace this URL after deploying your Firebase Cloud Function or Node.js server
  createPaymentUrl: "https://us-central1-gametopupbd-4bb94.cloudfunctions.net/createPayment",
  provider: "uddoktapay" // "uddoktapay" | "sslcommerz"
};

/**
 * Initiates an automatic payment checkout session
 * @param {Object} order - { orderId, price, game, packageName, contact, playerId }
 * @returns {Promise<{ok: boolean, payment_url?: string, message?: string}>}
 */
export async function initiatePayment(order) {
  try {
    const response = await fetch(PAYMENT_CONFIG.createPaymentUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: order.orderId,
        amount: Number(order.price),
        full_name: order.playerId || "Gamer",
        email: order.contact && order.contact.includes("@") ? order.contact : "customer@gametopupbd.com",
        metadata: {
          order_id: order.orderId,
          game: order.game,
          package_name: order.packageName
        },
        redirect_url: `${window.location.origin}/track.html?order=${encodeURIComponent(order.orderId)}&payment=success`,
        cancel_url: `${window.location.origin}/track.html?order=${encodeURIComponent(order.orderId)}&payment=cancelled`,
        webhook_url: "https://us-central1-gametopupbd-4bb94.cloudfunctions.net/paymentWebhook"
      })
    });

    const data = await response.json();
    if (data && data.payment_url) {
      return { ok: true, payment_url: data.payment_url };
    }
    return { ok: false, message: data.message || "Payment gateway URL not received." };
  } catch (err) {
    console.error("Payment initiation error:", err);
    return { ok: false, message: "Could not connect to payment server." };
  }
}

window.PaymentService = {
  PAYMENT_CONFIG,
  initiatePayment
};
