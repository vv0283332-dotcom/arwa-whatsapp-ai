import "dotenv/config";

import express from "express";
import helmet from "helmet";
import cors from "cors";
import OpenAI from "openai";

import {
  initDb,
  upsertCustomer,
  saveMessage,
  getCustomers,
  getOrders
} from "./db.js";

import { generateAIReply } from "./ai.js";

const app = express();
const PORT = Number(process.env.PORT || 10000);

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.static("public"));

function requireAdmin(req, res, next) {
  const auth = req.headers.authorization || "";

  if (!auth.startsWith("Basic ")) {
    return res.status(401).json({
      error: "Unauthorized"
    });
  }

  const decoded = Buffer
    .from(auth.slice(6), "base64")
    .toString();

  const separator = decoded.indexOf(":");

  const username = decoded.slice(0, separator);
  const password = decoded.slice(separator + 1);

  if (
    username !== process.env.ADMIN_USERNAME ||
    password !== process.env.ADMIN_PASSWORD
  ) {
    return res.status(401).json({
      error: "Unauthorized"
    });
  }

  next();
}

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "ARWA WhatsApp AI"
  });
});

app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (
    mode === "subscribe" &&
    token === process.env.WHATSAPP_VERIFY_TOKEN
  ) {
    return res.status(200).send(challenge);
  }

  res.sendStatus(403);
});

async function sendWhatsAppMessage(to, body) {
  const version =
    process.env.WHATSAPP_API_VERSION || "v23.0";

  const phoneNumberId =
    process.env.WHATSAPP_PHONE_NUMBER_ID;

  const response = await fetch(
    `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
    {
      method: "POST",

      headers: {
        Authorization:
          `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,

        "Content-Type":
          "application/json"
      },

      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: {
          preview_url: false,
          body
        }
      })
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      `WhatsApp API error: ${JSON.stringify(data)}`
    );
  }

  return data;
}

app.post("/webhook", async (req, res) => {
  res.sendStatus(200);

  try {
    for (const entry of req.body?.entry || []) {
      for (const change of entry.changes || []) {

        const value = change.value;

        for (const message of value?.messages || []) {

          if (message.type !== "text") {
            continue;
          }

          const waId = message.from;
          const text =
            message.text?.body?.trim();

          if (!waId || !text) {
            continue;
          }

          const contact =
            value.contacts?.find(
              c => c.wa_id === waId
            );

          const customerName =
            contact?.profile?.name || null;

          await upsertCustomer(
            waId,
            customerName
          );

          await saveMessage({
            waMessageId: message.id,
            waId,
            direction: "inbound",
            type: "text",
            body: text
          });

          const reply =
            await generateAIReply({
              waId,
              customerName,
              text
            });

          const sent =
            await sendWhatsAppMessage(
              waId,
              reply
            );

          await saveMessage({
            waMessageId:
              sent?.messages?.[0]?.id,
            waId,
            direction: "outbound",
            type: "text",
            body: reply
          });

          console.log(
            `[WHATSAPP] ${waId}: ${text}`
          );

          console.log(
            `[AI] ${reply}`
          );
        }
      }
    }
  } catch (error) {
    console.error(
      "Webhook processing error:",
      error
    );
  }
});

app.get(
  "/api/admin/customers",
  requireAdmin,
  async (_req, res) => {
    res.json({
      customers: await getCustomers()
    });
  }
);

app.get(
  "/api/admin/orders",
  requireAdmin,
  async (_req, res) => {
    res.json({
      orders: await getOrders()
    });
  }
);

app.use((_req, res) => {
  res.status(404).json({
    error: "Not found"
  });
});

await initDb();

app.listen(PORT, "0.0.0.0", () => {
  console.log(
    `ARWA WhatsApp AI listening on ${PORT}`
  );
});
