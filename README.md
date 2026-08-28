# ARWA WhatsApp AI

Production WhatsApp AI assistant for restaurants and businesses.

## Stack

- Node.js
- Express
- OpenAI
- WhatsApp Cloud API
- PostgreSQL
- Render

## Environment

Secrets are stored in environment variables and never committed to Git.

Required:

- DATABASE_URL
- OPENAI_API_KEY
- OPENAI_MODEL
- WHATSAPP_ACCESS_TOKEN
- WHATSAPP_PHONE_NUMBER_ID
- WHATSAPP_VERIFY_TOKEN
- ADMIN_PASSWORD

## Webhook

Production webhook:

https://YOUR-DOMAIN/webhook

Health:

https://YOUR-DOMAIN/health
