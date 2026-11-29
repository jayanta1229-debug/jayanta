# VyaparStudio AI

Indian Creators & Small Business AI Studio — Hinglish/Regional Reels Scripts, HD `.mp4` Reel Videos (with Indian TTS Voiceover), 1-Click Festival Posters, WhatsApp Sales Copy, 30-Day Content Calendar, Built-in SQLite Auth, Referrals, and Razorpay/UPI Billing.

## Local Quick Start

```bash
npm start
```

Open `http://localhost:3456`.

## Production Deployment Checklist

### 1. Environment Variables (`.env`)
Copy `.env.example` to `.env` and set:
- `SESSION_SECRET` — long random string for signing session cookies
- `DATA_DIR` — persistent volume path (e.g., `/data`) for `vyapar.db`
- `GEMINI_API_KEY` — live Google Gemini key (optional; uses Instant Demo Mode if omitted)
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` — live Razorpay credentials (uses Sandbox UPI Checkout if omitted)

### 2. Deploy with Docker (Render / Railway / VPS)
Included `Dockerfile` bundles **Node 25 + FFmpeg + espeak-ng** and exposes `/api/health`:

```bash
docker build -t vyapar-studio-ai .
docker run -p 3456:3456 -v vyapar_data:/data --env-file .env vyapar-studio-ai
```

Or connect this folder directly on **Render** using the included `render.yaml` Blueprint (includes a `/data` persistent disk for SQLite).

### 3. Razorpay Webhook URL
In your Razorpay Dashboard → **Webhooks**, point `payment.captured` / `order.paid` to:
`https://your-domain.com/api/billing/webhook`
