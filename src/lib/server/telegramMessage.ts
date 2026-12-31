// Shared helper for sending messages through the SkyWatch Telegram bot.
// Used by the webhook (link confirmation) and the Telegram OTP login flow.

export async function sendTelegramMessage(
  chatId: string,
  text: string,
): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !chatId) return false;

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          disable_web_page_preview: true,
        }),
      },
    );
    return response.ok;
  } catch (error) {
    console.error("Telegram sendMessage failed:", error);
    return false;
  }
}