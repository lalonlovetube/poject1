// Free-tier notification adapters: Telegram Bot API & Resend Email API
// Gracefully skip (no crash!) when secrets have not been configured yet.

function escHtml(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface OrderNotification {
  orderCode: string;
  gameTitle: string;
  packageName: string;
  totalAmount: number;
  playerId: string;
  serverId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  paymentMethod: string;
  paymentStatus: string;
  status: string;
  trxId?: string | null;
  publicNote?: string;
}

export async function sendTelegramAlert(text: string): Promise<{ sent: boolean; reason?: string }> {
  const token = (Deno.env.get("TELEGRAM_BOT_TOKEN") || "").trim();
  const chatId = (Deno.env.get("TELEGRAM_CHAT_ID") || "").trim();
  if (!token || !chatId) {
    return { sent: false, reason: "telegram_not_configured" };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    });
    return { sent: res.ok, reason: res.ok ? undefined : `http_${res.status}` };
  } catch {
    return { sent: false, reason: "network_error" };
  }
}

export async function sendResendEmail(
  to: string,
  subject: string,
  html: string
): Promise<{ sent: boolean; reason?: string }> {
  const apiKey = (Deno.env.get("RESEND_API_KEY") || "").trim();
  const from = (Deno.env.get("EMAIL_FROM") || "InstantXP <onboarding@resend.dev>").trim();
  const email = String(to || "").trim();
  if (!apiKey || !email || !email.includes("@")) {
    return { sent: false, reason: !apiKey ? "resend_not_configured" : "invalid_recipient" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ from, to: [email], subject, html }),
    });
    return { sent: res.ok, reason: res.ok ? undefined : `http_${res.status}` };
  } catch {
    return { sent: false, reason: "network_error" };
  }
}

export async function notifyOrderEvent(
  event: "placed" | "paid" | "completed" | "cancelled" | "refunded" | "manual_review",
  order: OrderNotification
): Promise<{ telegram: boolean; email: boolean }> {
  const titleMap: Record<typeof event, string> = {
    placed: "🆕 নতুন অর্ডার",
    paid: "💰 পেমেন্ট নিশ্চিত হয়েছে",
    completed: "✅ অর্ডার কমপ্লিট",
    cancelled: "❌ অর্ডার বাতিল",
    refunded: "↩️ অর্ডার রিফান্ড",
    manual_review: "⚠️ ম্যানুয়াল চেক দরকার",
  };

  const tgText = [
    `<b>${titleMap[event]}</b>`,
    `Order ID: <code>${escHtml(order.orderCode)}</code>`,
    `Game: ${escHtml(order.gameTitle)}`,
    `Package: ${escHtml(order.packageName)}`,
    `Total: <b>৳${escHtml(order.totalAmount)}</b>`,
    `Player ID: <code>${escHtml(order.playerId)}${order.serverId ? ` (${escHtml(order.serverId)})` : ""}</code>`,
    `Customer: ${escHtml(order.customerName)} (${escHtml(order.customerPhone)})`,
    `Payment: ${escHtml(order.paymentMethod)} [${escHtml(order.paymentStatus)}]`,
    order.trxId ? `TrxID: <code>${escHtml(order.trxId)}</code>` : "",
    order.publicNote ? `Note: ${escHtml(order.publicNote)}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const tgRes = await sendTelegramAlert(tgText);

  let emailSent = false;
  if (order.customerEmail && (event === "placed" || event === "paid" || event === "completed" || event === "cancelled" || event === "refunded")) {
    const emailHtml = `
      <div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;background:#0f1428;color:#f1f5f9;border-radius:14px;padding:24px;border:1px solid #2b3561">
        <h2 style="margin:0 0 10px;color:#22d3ee">${titleMap[event]}</h2>
        <p style="margin:0 0 16px;color:#cbd5e1">আসসালামু আলাইকুম ${escHtml(order.customerName)},</p>
        <div style="background:#171f3d;border-radius:10px;padding:14px;font-size:14px;line-height:1.8">
          <div><strong>Order ID:</strong> ${escHtml(order.orderCode)}</div>
          <div><strong>Game:</strong> ${escHtml(order.gameTitle)}</div>
          <div><strong>Package:</strong> ${escHtml(order.packageName)}</div>
          <div><strong>Player ID:</strong> ${escHtml(order.playerId)}${order.serverId ? ` (${escHtml(order.serverId)})` : ""}</div>
          <div><strong>Amount:</strong> ৳${escHtml(order.totalAmount)}</div>
          <div><strong>Payment:</strong> ${escHtml(order.paymentMethod)} (${escHtml(order.paymentStatus)})</div>
          <div><strong>Status:</strong> ${escHtml(order.status)}</div>
          ${order.publicNote ? `<div><strong>Note:</strong> ${escHtml(order.publicNote)}</div>` : ""}
        </div>
        <p style="margin:16px 0 0;font-size:12px;color:#94a3b8">আমাদের সাথে থাকার জন্য ধন্যবাদ — InstantXP</p>
      </div>
    `;
    const mailRes = await sendResendEmail(
      order.customerEmail,
      `${titleMap[event]} — ${order.orderCode}`,
      emailHtml
    );
    emailSent = mailRes.sent;
  }

  return { telegram: tgRes.sent, email: emailSent };
}
