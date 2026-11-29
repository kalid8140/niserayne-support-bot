const express = require("express");
const app = express();

app.use(express.json());

const PORT = process.env.PORT || 3000;
const WEBHOOK_URL = (process.env.WEBHOOK_URL || "").replace(/\/+$/, "");

// BOT 1: NISERAYNE SUPPORT
const bot1 = {
  name: "NISERAYNE SUPPORT",
  token: process.env.BOT_TOKEN,
  admins: [String(process.env.ADMIN_ID || "")],
  secret: process.env.WEBHOOK_SECRET,
  path: "/webhook/support",
  replyMaps: new Map(),

  welcome:
    "👋 Welcome!\n\n" +
    "🇬🇧 Welcome to our Support Service!\n\n" +
    "Please send us your message. Our admin will respond as soon as possible.\n\n" +
    "Thank you for contacting us! ❤️\n\n" +
    "━━━━━━━━━━━━━━\n\n" +
    "🇪🇹 እንኳን ወደ ድጋፍ አገልግሎታችን በደህና መጡ!\n\n" +
    "እባክዎ መልዕክትዎን ይላኩልን። አስተዳዳሪያችን " +
    "በተቻለ ፍጥነት ምላሽ ይሰጥዎታል።\n\n" +
    "ስላገኙን እናመሰግናለን! ❤️"
};

// BOT 2: E251
const bot2 = {
  name: "E251 BOT",
  token: process.env.BOT2_TOKEN,
  admins: [
    String(process.env.ADMIN2_ID || ""),
    String(process.env.ADMIN3_ID || "")
  ],
  secret: process.env.WEBHOOK_SECRET2,
  path: "/webhook/e251",
  replyMaps: new Map(),

  welcome:
    "👋 Welcome!\n\n" +
    "Welcome to our service!\n\n" +
    "📩 Please send us your message.\n\n" +
    "⏳ Our admin will respond to your inquiry as soon as possible.\n\n" +
    "🙏 Thank you!"
};

// CHECK VARIABLES
for (const bot of [bot1, bot2]) {
  if (!bot.token || !bot.secret || bot.admins.some(id => !id)) {
    throw new Error("Missing environment variables for " + bot.name);
  }
}

if (!WEBHOOK_URL) {
  throw new Error("WEBHOOK_URL is missing!");
}

// TELEGRAM API
async function telegram(bot, method, data) {
  const response = await fetch(
    `https://api.telegram.org/bot${bot.token}/${method}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(data)
    }
  );

  const result = await response.json();

  if (!result.ok) {
    throw new Error(result.description);
  }

  return result.result;
}

// HEALTH CHECK
app.get("/", (req, res) => {
  res.send("NISERAYNE SUPPORT + E251 BOTS ARE ONLINE ❤️");
});

// GET ADMIN REPLY MAP
function getAdminMap(bot, adminId) {
  if (!bot.replyMaps.has(adminId)) {
    bot.replyMaps.set(adminId, new Map());
  }

  return bot.replyMaps.get(adminId);
}

// REGISTER BOT
function registerBot(bot) {
  app.post(bot.path, async (req, res) => {

    if (
      req.headers["x-telegram-bot-api-secret-token"] !== bot.secret
    ) {
      return res.sendStatus(403);
    }

    res.sendStatus(200);

    try {
      const message = req.body.message;

      if (!message || !message.chat) return;

      const chatId = String(message.chat.id);
      const isAdmin = bot.admins.includes(chatId);

      console.log(bot.name + " message from:", chatId);

      // START COMMAND
      if (message.text && message.text.startsWith("/start")) {
        await telegram(bot, "sendMessage", {
          chat_id: chatId,
          text: bot.welcome
        });

        return;
      }

      // ADMIN REPLY
      if (isAdmin) {
        if (!message.reply_to_message) return;

        const adminMap = getAdminMap(bot, chatId);

        const targetUser = adminMap.get(
          message.reply_to_message.message_id
        );

        if (!targetUser) {
          await telegram(bot, "sendMessage", {
            chat_id: chatId,
            text: "⚠️ User mapping not found. Please reply to a recent user message."
          });

          return;
        }

        await telegram(bot, "copyMessage", {
          chat_id: targetUser,
          from_chat_id: chatId,
          message_id: message.message_id
        });

        await telegram(bot, "sendMessage", {
          chat_id: chatId,
          text: "✅ Your reply has been delivered!"
        });

        console.log(bot.name + " admin reply sent to:", targetUser);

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

      // SEND TO ALL ADMINS
      for (const adminId of bot.admins) {

        const header = await telegram(bot, "sendMessage", {
          chat_id: adminId,
          text:
            "📩 NEW MESSAGE - " + bot.name + "\n\n" +
            "👤 Name: " + fullName + "\n" +
            "🔹 Username: " + username + "\n" +
            "🆔 User ID: " + chatId + "\n\n" +
            "👇 Reply to this message to answer the user."
        });

        const adminMap = getAdminMap(bot, adminId);

        adminMap.set(header.message_id, chatId);

        const copied = await telegram(bot, "copyMessage", {
          chat_id: adminId,
          from_chat_id: chatId,
          message_id: message.message_id
        });

        adminMap.set(copied.message_id, chatId);
      }

      console.log(bot.name + " message delivered to all admins:", chatId);

    } catch (error) {
      console.error(bot.name + " error:", error.message);
    }
  });
}

// REGISTER BOTH BOTS
registerBot(bot1);
registerBot(bot2);

// START SERVER
app.listen(PORT, async () => {
  console.log("Server running on port:", PORT);

  for (const bot of [bot1, bot2]) {
    try {
      await telegram(bot, "setWebhook", {
        url: WEBHOOK_URL + bot.path,
        secret_token: bot.secret,
        allowed_updates: ["message"]
      });

      console.log("✅ Webhook connected:", bot.name);

      const info = await telegram(bot, "getWebhookInfo", {});
      console.log(bot.name + " URL:", info.url);

    } catch (error) {
      console.error(bot.name + " webhook error:", error.message);
    }
  }
});