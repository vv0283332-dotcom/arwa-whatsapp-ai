import OpenAI from "openai";
import {
  getHistory,
  getProducts
} from "./db.js";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

function catalog(products) {
  if (!products.length) {
    return "CATALOG IS EMPTY.";
  }

  return products.map(p => `
Product ID: ${p.id}
Name: ${p.name}
Price: ${p.price} ${p.currency}
Stock: ${p.stock}
Available: ${p.available}
Description: ${p.description || ""}
`).join("\n");
}

export async function generateAIReply({
  waId,
  customerName,
  text
}) {
  const [history, products] = await Promise.all([
    getHistory(waId, 30),
    getProducts()
  ]);

  const conversation = history.map(m => {
    const role =
      m.direction === "inbound"
        ? "CUSTOMER"
        : "ASSISTANT";

    return `${role}: ${m.body}`;
  }).join("\n");

  const response = await openai.responses.create({
    model: process.env.OPENAI_MODEL,

    instructions: `
You are the official WhatsApp AI assistant for:

${process.env.BUSINESS_NAME}

Business:
${process.env.BUSINESS_DESCRIPTION}

Country:
${process.env.BUSINESS_COUNTRY}

Currency:
${process.env.BUSINESS_CURRENCY}

CUSTOMER:
${customerName || "Unknown"}

CATALOG:
${catalog(products)}

PREVIOUS CONVERSATION:
${conversation || "New conversation"}

RULES:

1. Be friendly, concise and natural.
2. Respond like a professional WhatsApp business assistant.
3. Use the customer's language whenever practical.
4. Never invent a product.
5. Never invent a price.
6. Never invent stock.
7. Never invent delivery fees.
8. Never invent opening hours.
9. Never claim an order was created unless the backend actually created it.
10. If the customer wants an order, collect:
   - product
   - quantity
   - relevant options
   - delivery/pickup preference
11. Before final order creation, clearly summarize the order.
12. Never request passwords, PINs, card numbers or security codes.
13. If information is unavailable, say that it is unavailable.
14. If a human needs to intervene, say so clearly.
15. Keep normal WhatsApp responses reasonably short.
`,

    input: `
Customer message:

${text}
`
  });

  return (
    response.output_text?.trim() ||
    "Thanks for your message. How can I help you?"
  );
}
