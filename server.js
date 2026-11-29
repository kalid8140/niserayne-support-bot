// ========================================
// NISERAYNE SUPPORT BOT
// Private Admin & User Chat
// ========================================

const express = require("express");

const app = express();
app.use(express.json());

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_ID = process.env.ADMIN_ID;
const WEBHOOK_URL = process.env.WEBHOOK_URL;
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;

const API = `https://api.telegram.org/bot${BOT_TOKEN}`;

// Admin message ID -> User ID
const replyMap = new Map();

async function telegram(method, data) {
  const response = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });

  const result = await response.json();

  if (!result.ok) {
    console.error("Telegram error:", result);
    throw new Error(result.description);
  }

  return result.result;
}

// Send message to user
async function sendToUser(userId, messageId, adminId) {
  return telegram("copyMessage", {
    chat_id: userId,
    from_chat_id: adminId,
    message_id: messageId
  });
}

// Webhook
app.post(`/webhook/${WEBHOOK_SECRET}`, async (req, res) => {
  if (
    req.headers["x-telegram-bot-api-secret-token"] !== WEBHOOK_SECRET
  ) {
    return res.sendStatus(403);
  }

  res.sendStatus(200);

  try {
    const update = req.body;
    const message = update.message;

    if (!message) return;

    const chatId = String(message.chat.id);

    // ADMIN REPLY
    if (chatId === String(ADMIN_ID)) {
      if (!message.reply_to_message) return;

      const targetUser = replyMap.get(
        message.reply_to_message.message_id
      );

      if (!targetUser) {
        await telegram("sendMessage", {
          chat_id: ADMIN_ID,
          text: "⚠️ User mapping hin argamne. Ergaa haaraa eegi."
        });
        return;
      }

      await sendToUser(
        targetUser,
        message.message_id,
        ADMIN_ID
      );

      await telegram("sendMessage", {
        chat_id: ADMIN_ID,
        text: "✅ Deebiin kee ergameera."
      });

      return;
    }

    // USER START
    if (message.text === "/start") {
      await telegram("sendMessage", {
        chat_id: chatId,
        text:
          "👋 Welcome!\n\n" +
          "Welcome to our support service.\n" +
          "Send us your message. Our admin will reply to you soon.\n\n" +
          "Thank you! ❤️"
      });

      return;
    }

    // USER MESSAGE
    const userName =
      message.from.username
        ? `@${message.from.username}`
        : "No username";

    const fullName = [
      message.from.first_name,
      message.from.last_name
    ].filter(Boolean).join(" ");

    const header = await telegram("sendMessage", {
      chat_id: ADMIN_ID,
      text:
        "📩 NEW MESSAGE\n\n" +
        `👤 Name: ${fullName}\n` +
        `🔹 Username: ${userName}\n` +
        `🆔 User ID: ${chatId}\n\n` +
        "👇 Reply to this message or the copied message below."
    });

    const copied = await telegram("copyMessage", {
      chat_id: ADMIN_ID,
      from_chat_id: chatId,
      message_id: message.message_id
    });

    // Save reply destinations
    replyMap.set(header.message_id, chatId);
    replyMap.set(copied.message_id, chatId);

  } catch (error) {
    console.error("Processing error:", error);
  }
});

// Health check
app.get("/", (req, res) => {
  res.send("Niserayne Support Bot is running! ❤️");
});

// Start server
const PORT = process.env.PORT || 3000;

app.listen(PORT, async () => {
  console.log(`Bot running on port ${PORT}`);

  try {
    await telegram("setWebhook", {
      url: `${WEBHOOK_URL}/webhook/${WEBHOOK_SECRET}`,
      secret_token: WEBHOOK_SECRET
    });

    console.log("Telegram webhook connected!");
  } catch (error) {
    console.error("Webhook setup failed:", error.message);
  }
});