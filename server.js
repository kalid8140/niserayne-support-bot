const express = require("express");
const app = express();

app.use(express.json());

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_ID = String(process.env.ADMIN_ID || "");
const WEBHOOK_URL = (process.env.WEBHOOK_URL || "").replace(/\/+$/, "");
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;

if (!BOT_TOKEN || !ADMIN_ID || !WEBHOOK_URL || !WEBHOOK_SECRET) {
  throw new Error("Missing environment variables!");
}

const API = `https://api.telegram.org/bot${BOT_TOKEN}`;

// Temporary reply mapping
const replyMap = new Map();

async function telegram(method, data) {
  const response = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  });

  const result = await response.json();

  if (!result.ok) {
    console.error("Telegram API Error:", result.description);
    throw new Error(result.description);
  }

  return result.result;
}

// Welcome message
const WELCOME_MESSAGE =
  "👋 Welcome!\n\n" +
  "🇬🇧 Welcome to our Support Service!\n\n" +
  "Please send us your message. Our admin will respond as soon as possible.\n\n" +
  "Thank you for contacting us! ❤️\n\n" +
  "━━━━━━━━━━━━━━\n\n" +
  "🇪🇹 እንኳን ወደ ድጋፍ አገልግሎታችን በደህና መጡ!\n\n" +
  "እባክዎ መልዕክትዎን ይላኩልን። አስተዳዳሪያችን " +
  "በተቻለ ፍጥነት ምላሽ ይሰጥዎታል።\n\n" +
  "ስላገኙን እናመሰግናለን! ❤️";

// Health check
app.get("/", (req, res) => {
  res.send("NISERAYNE SUPPORT BOT IS ONLINE ❤️");
});

// Telegram webhook
app.post("/webhook", async (req, res) => {
  if (
    req.headers["x-telegram-bot-api-secret-token"] !== WEBHOOK_SECRET
  ) {
    return res.sendStatus(403);
  }

  res.sendStatus(200);

  try {
    const message = req.body.message;

    if (!message || !message.chat) return;

    const chatId = String(message.chat.id);
    const isAdmin = chatId === ADMIN_ID;

    console.log("Message received from:", chatId);

    // START COMMAND
    if (message.text && message.text.startsWith("/start")) {
      await telegram("sendMessage", {
        chat_id: chatId,
        text: WELCOME_MESSAGE
      });

      console.log("Welcome message sent:", chatId);
      return;
    }

    // ADMIN REPLY
    if (isAdmin) {
      if (!message.reply_to_message) return;

      const targetUser = replyMap.get(
        message.reply_to_message.message_id
      );

      if (!targetUser) {
        await telegram("sendMessage", {
          chat_id: ADMIN_ID,
          text: "⚠️ User mapping not found. Please reply to a recent user message."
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

      console.log("Admin reply sent to:", targetUser);
      return;
    }

    // USER MESSAGE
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
        "🆔 User ID: " + chatId + "\n\n" +
        "👇 Reply to this message to answer the user."
    });

    replyMap.set(header.message_id, chatId);

    // Copy original message to admin
    const copied = await telegram("copyMessage", {
      chat_id: ADMIN_ID,
      from_chat_id: chatId,
      message_id: message.message_id
    });

    replyMap.set(copied.message_id, chatId);

    console.log("User message forwarded:", chatId);

  } catch (error) {
    console.error("Webhook processing error:", error.message);
  }
});

// Start server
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
    console.error("Webhook setup error:", error.message);
  }
});