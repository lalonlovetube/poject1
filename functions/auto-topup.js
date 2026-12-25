// Step 4: Auto-Topup Delivery Service (Firebase Cloud Function Trigger)
// Automatically triggers when an order's paymentStatus changes to "paid"
// Supports reseller APIs (e.g., Smile.one, UniPin, or custom automation bot)

const functions = require("firebase-functions");
const admin = require("firebase-admin");

if (!admin.apps.length) {
  admin.initializeApp();
}
const db = admin.firestore();

// Map your website package names/IDs to your reseller API product IDs
const PRODUCT_MAP = {
  "free-fire": {
    "25 Diamond": "ff_25",
    "50 Diamond": "ff_50",
    "115 Diamond": "ff_115",
    "Weekly Membership": "ff_weekly",
    "Monthly Membership": "ff_monthly"
  },
  "pubg-mobile": {
    "60 UC": "pubg_60",
    "325 UC": "pubg_325",
    "660 UC": "pubg_660"
  }
  // Add more games & packages here as needed
};

const getTopupConfig = () => {
  const cfg = functions.config().topup || {};
  return {
    apiUrl: process.env.TOPUP_API_URL || cfg.api_url || "",
    apiKey: process.env.TOPUP_API_KEY || cfg.api_key || ""
  };
};

/**
 * Firestore Trigger: runs automatically when an order document is updated
 */
exports.autoDeliverTopup = functions.firestore
  .document("orders/{orderId}")
  .onUpdate(async (change, context) => {
    const before = change.before.data();
    const after = change.after.data();
    const orderId = context.params.orderId;

    // Only run when paymentStatus JUST changed to "paid"
    if (before.paymentStatus === "paid" || after.paymentStatus !== "paid") {
      return null;
    }

    const { apiUrl, apiKey } = getTopupConfig();

    // If no reseller API is configured yet, mark for manual delivery
    if (!apiUrl || !apiKey) {
      await db.collection("orders").doc(orderId).update({
        status: "manual_review",
        deliveryNote: "Auto-topup API not configured yet. Please deliver manually.",
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      return null;
    }

    const gameKey = String(after.game || "").toLowerCase();
    const productId = (PRODUCT_MAP[gameKey] && PRODUCT_MAP[gameKey][after.packageName]) || after.packageName;

    try {
      const response = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          orderId,
          game: after.game,
          productId,
          playerId: after.playerId,
          serverId: after.serverId || ""
        })
      });

      const result = await response.json();

      if (response.ok && result.success) {
        await db.collection("orders").doc(orderId).update({
          status: "completed",
          deliveryNote: "Delivered automatically via API.",
          deliveredAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
      } else {
        await db.collection("orders").doc(orderId).update({
          status: "manual_review",
          deliveryNote: result.message || "Auto-delivery failed. Needs manual check.",
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
      }
    } catch (err) {
      console.error("autoDeliverTopup error:", err);
      await db.collection("orders").doc(orderId).update({
        status: "manual_review",
        deliveryNote: "Network error calling reseller API.",
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
    }

    return null;
  });
