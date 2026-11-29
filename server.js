const express = require("express");
const app = express();

app.use(express.json());

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_ID = process.env.ADMIN_ID;
const WEBHOOK_URL = process.env.WEBHOOK_URL?.replace(/\/+$/, "");
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;

if (!BOT_TOKEN || !ADMIN_ID || !WEBHOOK_URL || !WEBHOOK_SECRET) {
  throw new Error("Missing environment variables!");
}

const API = `https://api.telegram.org/bot${BOT_TOKEN}`;
const replyMap = new Map();

async function telegram(method, data) {
  const response = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });

  const result = await response.json();

  if (!result.ok) {
    throw new Error(result.description);
  }

  return result.result;
}

// HEALTH CHECK
app.get("/", (req, res) => {
  res.send("NISERAYNE SUPPORT BOT IS ONLINE ❤️");
});

// TELEGRAM WEBHOOK
app.post("/webhook", async (req, res) => {
  if (
    req.headers["x-telegram-bot-api-secret-token"] !== WEBHOOK_SECRET
  ) {
    console.log("Invalid webhook secret");
    return res.sendStatus(403);
  }

  res.sendStatus(200);

  try {
    const message = req.body.message;

    if (!message) return;

    const chatId = String(message.chat.id);

    console.log("New message received:", chatId);

    // ADMIN MESSAGE
    if (chatId === String(ADMIN_ID)) {
      if (!message.reply_to_message) return;

      const targetUser = replyMap.get(
        message.reply_to_message.message_id
      );

      if (!targetUser) {
        await telegram("sendMessage", {
          chat_id: ADMIN_ID,
          text: "⚠️ User not found. Please reply to the original message."
        });
        return;
      }

      await telegram("copyMessage", {
        chat_id: targetUser,
        from_chat_id: ADMIN_ID,
        message_id: message.message_id
      });

      await telegram("sendMessage", {
        chat_id: ADMIN_ID,
        text: "✅ Your reply has been delivered!"
      });

      return;
    }

    // USER START
    if (message.text?.startsWith("/start")) {
      await telegram("sendMessage", {
        chat_id: chatId,
        text:
          "👋 Welcome!\n\n" +
          "You are connected to our support service.\n\n" +
          "💬 Send your message here.\n" +
          "Our admin will reply to you personally.\n\n" +
          "❤️ Thank you!"
      });

      console.log("Start response sent:", chatId);
      return;
    }

    // FORWARD USER MESSAGE TO ADMIN
    const fullName = [
      message.from.first_name,
      message.from.last_name
    ].filter(Boolean).join(" ");

    const username = message.from.username
      ? "@" + message.from.username
      : "No username";

    const header = await telegram("sendMessage", {
      chat_id: ADMIN_ID,
      text:
        "📩 NEW MESSAGE\n\n" +
        "👤 Name: " + fullName + "\n" +
        "🔹 Username: " + username + "\n" +
        "🆔 ID: " + chatId + "\n\n" +
        "👇 Reply directly to this message."
    });

    replyMap.set(header.message_id, chatId);

    const copied = await telegram("copyMessage", {
      chat_id: ADMIN_ID,
      from_chat_id: chatId,
      message_id: message.message_id
    });

    replyMap.set(copied.message_id, chatId);

    console.log("Message forwarded to admin:", chatId);

  } catch (error) {
    console.error("Message processing error:", error.message);
  }
});

// START SERVER
const PORT = process.env.PORT || 3000;

app.listen(PORT, async () => {
  console.log("Server running on port:", PORT);

  try {
    await telegram("setWebhook", {
      url: WEBHOOK_URL + "/webhook",
      secret_token: WEBHOOK_SECRET,
      allowed_updates: ["message"]
    });

    console.log("✅ Telegram webhook connected!");

    const info = await telegram("getWebhookInfo", {});
    console.log("Webhook URL:", info.url);
    console.log("Pending updates:", info.pending_update_count);

  } catch (error) {
    console.error("Webhook error:", error.message);
  }
});