import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateReelScriptDemo, generateWhatsAppCopyDemo, generateContentCalendarDemo } from './demoEngine.mjs';
import { renderReelMp4 } from './videoRenderer.mjs';
import {
  getBrandState,
  upsertBrandKit,
  setActiveBrand,
  deleteBrandKit,
  getHistoryList,
  addHistoryItem,
  deleteHistoryItem,
  getScheduledPosts,
  addScheduledPost,
  updateScheduledPostStatus,
  deleteScheduledPost,
  seedLaunchPackPosts,
} from './storage.mjs';
import {
  PLANS,
  sanitizeUser,
  getUserFromRequest,
  registerUser,
  loginUser,
  consumeUserCredit,
  getUserOrders,
  createCheckoutOrder,
  verifyCheckoutPayment,
  verifyRazorpayWebhook,
} from './billingAuth.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');

function loadEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key && !(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnv();

const PORT = Number(process.env.PORT) || 3456;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

function sendJson(res, statusCode, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...SECURITY_HEADERS,
    ...extraHeaders,
  });
  res.end(body);
}

function sessionCookieHeader(token, clear = false, isHttps = false) {
  const securePart = isHttps ? '; Secure' : '';
  if (clear) {
    return `vs_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${securePart}`;
  }
  return `vs_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000${securePart}`;
}

function readRawBody(req, maxBytes = 1_500_000) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) {
        reject(new Error('Request payload too large'));
      }
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

async function readBody(req, maxBytes = 1_500_000) {
  const raw = await readRawBody(req, maxBytes);
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error('Invalid JSON payload');
  }
}

async function callGeminiIfConfigured(prompt, apiKeyOverride) {
  const apiKey = (apiKeyOverride || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return null;
  return JSON.parse(text);
}

async function handleGenerate(req, res) {
  try {
    const body = await readBody(req);
    const { type, payload = {}, apiKey } = body;

    if (type === 'reel') {
      const prompt = `You are an expert Indian social media strategist. Generate a 30-second Instagram Reel / YouTube Short script in ${payload.language || 'Hinglish'} for a ${payload.category || 'small business'} named "${payload.businessName || 'My Brand'}" in "${payload.city || 'India'}" promoting "${payload.offer || 'Special Offer'}" with a ${payload.tone || 'relatable'} tone.
Return strict JSON with keys:
- hook (string)
- scenes (array of 4 objects with "time", "line", "visual")
- caption (string)
- hashtags (string)
- proTip (string)`;

      try {
        const live = await callGeminiIfConfigured(prompt, apiKey);
        if (live) {
          return sendJson(res, 200, { ...live, mode: 'live-gemini' });
        }
      } catch (err) {
        const fallback = generateReelScriptDemo(payload);
        return sendJson(res, 200, {
          ...fallback,
          mode: 'demo-fallback',
          warning: err.message,
        });
      }

      return sendJson(res, 200, generateReelScriptDemo(payload));
    }

    if (type === 'whatsapp') {
      const prompt = `You are an Indian WhatsApp commerce copywriter. Write high-converting sales copy in ${payload.language || 'Hinglish'} for product "${payload.productName || 'Product'}" by "${payload.businessName || 'Store'}", Offer Price "${payload.price || '₹999'}", MRP "${payload.originalPrice || '₹1499'}", Benefit "${payload.benefit || 'High quality'}".
Return strict JSON with keys:
- broadcast (string with WhatsApp bold *formatting* and emojis)
- catalogDesc (string)
- followUps (array of 3 short follow-up message strings)`;

      try {
        const live = await callGeminiIfConfigured(prompt, apiKey);
        if (live) {
          return sendJson(res, 200, { ...live, mode: 'live-gemini' });
        }
      } catch (err) {
        const fallback = generateWhatsAppCopyDemo(payload);
        return sendJson(res, 200, {
          ...fallback,
          mode: 'demo-fallback',
          warning: err.message,
        });
      }

      return sendJson(res, 200, generateWhatsAppCopyDemo(payload));
    }

    if (type === 'calendar') {
      const prompt = `You are an Indian social media & festival marketing planner. Create a 30-day content calendar in ${payload.language || 'Hinglish'} for "${payload.businessName || 'My Brand'}" (${payload.category || 'small business'}) in "${payload.city || 'India'}" featuring offer "${payload.offer || 'Special Offer'}".
Return strict JSON with key "days" as an array of 30 items, each with: "day" (1..30), "format" ("reel"|"poster"|"whatsapp"), "themeTag" (string), "topic" (string), "hook" (string), "offer" (string).`;

      try {
        const live = await callGeminiIfConfigured(prompt, apiKey);
        if (live && Array.isArray(live.days)) {
          const start = new Date();
          const enriched = live.days.slice(0, 30).map((item, idx) => {
            const d = new Date(start);
            d.setDate(start.getDate() + idx);
            return {
              ...item,
              day: item.day || idx + 1,
              dateLabel: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', weekday: 'short' }),
            };
          });
          return sendJson(res, 200, { ...live, days: enriched, mode: 'live-gemini' });
        }
      } catch (err) {
        const fallback = generateContentCalendarDemo(payload);
        return sendJson(res, 200, {
          ...fallback,
          mode: 'demo-fallback',
          warning: err.message,
        });
      }

      return sendJson(res, 200, generateContentCalendarDemo(payload));
    }

    return sendJson(res, 400, { error: 'Unsupported generation type' });
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Bad request' });
  }
}

function serveStatic(req, res) {
  const cleanUrl = (req.url || '/').split('?')[0];
  const relativePath = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
  const safePath = path.normalize(relativePath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, safePath);

  if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const ext = path.extname(fullPath);
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(fullPath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
  const cleanUrl = parsedUrl.pathname;

  if (req.method === 'GET' && cleanUrl === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      hasEnvKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
      hasRazorpayKeys: Boolean(process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()),
    });
  }

  if (req.method === 'GET' && cleanUrl === '/api/auth/me') {
    const user = getUserFromRequest(req);
    return sendJson(res, 200, {
      user: sanitizeUser(user),
      orders: user ? getUserOrders(user.id) : [],
      plans: PLANS,
    });
  }

  if (req.method === 'POST' && cleanUrl === '/api/auth/register') {
    try {
      const body = await readBody(req);
      const isHttps = req.headers['x-forwarded-proto'] === 'https';
      const { user, token, referralApplied, referrerName } = registerUser(body);
      return sendJson(
        res,
        200,
        { user, orders: [], referralApplied, referrerName },
        { 'Set-Cookie': sessionCookieHeader(token, false, isHttps) }
      );
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (req.method === 'POST' && cleanUrl === '/api/auth/login') {
    try {
      const body = await readBody(req);
      const isHttps = req.headers['x-forwarded-proto'] === 'https';
      const { user, token } = loginUser(body);
      return sendJson(
        res,
        200,
        { user, orders: getUserOrders(user.id) },
        { 'Set-Cookie': sessionCookieHeader(token, false, isHttps) }
      );
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (req.method === 'POST' && cleanUrl === '/api/auth/logout') {
    const isHttps = req.headers['x-forwarded-proto'] === 'https';
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': sessionCookieHeader('', true, isHttps) });
  }

  if (req.method === 'POST' && cleanUrl === '/api/credits/consume') {
    const user = getUserFromRequest(req);
    if (!user) {
      return sendJson(res, 200, { guest: true });
    }
    try {
      const updated = consumeUserCredit(user.id);
      return sendJson(res, 200, { user: updated });
    } catch (err) {
      return sendJson(res, err.statusCode || 400, { error: err.message });
    }
  }

  if (req.method === 'POST' && cleanUrl === '/api/billing/create-order') {
    const user = getUserFromRequest(req);
    if (!user) {
      return sendJson(res, 401, { error: 'Payment ke liye pehle Login ya Sign Up karein.' });
    }
    try {
      const body = await readBody(req);
      const result = await createCheckoutOrder(user.id, body.planId);
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (req.method === 'POST' && cleanUrl === '/api/billing/verify') {
    const user = getUserFromRequest(req);
    if (!user) {
      return sendJson(res, 401, { error: 'Unauthorized' });
    }
    try {
      const body = await readBody(req);
      const result = verifyCheckoutPayment(user.id, body);
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (req.method === 'POST' && cleanUrl === '/api/billing/webhook') {
    try {
      const raw = await readRawBody(req, 512_000);
      const sig = req.headers['x-razorpay-signature'];
      const result = verifyRazorpayWebhook(raw, sig);
      return sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (req.method === 'GET' && cleanUrl === '/api/brand-kit') {
    const user = getUserFromRequest(req);
    return sendJson(res, 200, getBrandState(user ? user.id : 'guest'));
  }

  if (req.method === 'POST' && cleanUrl === '/api/brand-kit') {
    try {
      const user = getUserFromRequest(req);
      const ownerId = user ? user.id : 'guest';
      const body = await readBody(req);
      if (body.action === 'activate' && body.id) {
        return sendJson(res, 200, setActiveBrand(ownerId, body.id));
      }
      return sendJson(res, 200, upsertBrandKit(ownerId, body));
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (req.method === 'DELETE' && cleanUrl === '/api/brand-kit') {
    try {
      const user = getUserFromRequest(req);
      const ownerId = user ? user.id : 'guest';
      const id = parsedUrl.searchParams.get('id');
      if (!id) return sendJson(res, 400, { error: 'Missing brand id' });
      return sendJson(res, 200, deleteBrandKit(ownerId, id));
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (req.method === 'GET' && cleanUrl === '/api/history') {
    const user = getUserFromRequest(req);
    return sendJson(res, 200, { items: getHistoryList(user ? user.id : 'guest') });
  }

  if (req.method === 'POST' && cleanUrl === '/api/history') {
    try {
      const user = getUserFromRequest(req);
      const ownerId = user ? user.id : 'guest';
      const body = await readBody(req);
      const saved = addHistoryItem(ownerId, body);
      return sendJson(res, 200, { item: saved, items: getHistoryList(ownerId) });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (req.method === 'DELETE' && cleanUrl === '/api/history') {
    const user = getUserFromRequest(req);
    const ownerId = user ? user.id : 'guest';
    const id = parsedUrl.searchParams.get('id');
    if (!id) return sendJson(res, 400, { error: 'Missing history id' });
    return sendJson(res, 200, { items: deleteHistoryItem(ownerId, id) });
  }

  if (req.method === 'GET' && cleanUrl === '/api/scheduler') {
    const user = getUserFromRequest(req);
    return sendJson(res, 200, { items: getScheduledPosts(user ? user.id : 'guest') });
  }

  if (req.method === 'POST' && cleanUrl === '/api/scheduler') {
    try {
      const user = getUserFromRequest(req);
      const ownerId = user ? user.id : 'guest';
      const body = await readBody(req);
      if (body.action === 'seed-launch-pack') {
        const items = seedLaunchPackPosts(ownerId, body.siteUrl);
        return sendJson(res, 200, { items });
      }
      if (body.action === 'status' && body.id) {
        const items = updateScheduledPostStatus(ownerId, body.id, body.status);
        return sendJson(res, 200, { items });
      }
      const items = addScheduledPost(ownerId, body);
      return sendJson(res, 200, { items });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (req.method === 'DELETE' && cleanUrl === '/api/scheduler') {
    const user = getUserFromRequest(req);
    const ownerId = user ? user.id : 'guest';
    const id = parsedUrl.searchParams.get('id');
    if (!id) return sendJson(res, 400, { error: 'Missing post id' });
    return sendJson(res, 200, { items: deleteScheduledPost(ownerId, id) });
  }

  if (req.method === 'POST' && cleanUrl === '/api/generate') {
    return handleGenerate(req, res);
  }

  if (req.method === 'POST' && cleanUrl === '/api/render-video') {
    try {
      const body = await readBody(req, 12_000_000);
      const rendered = await renderReelMp4(body);
      res.writeHead(200, {
        'Content-Type': 'video/mp4',
        'Content-Length': rendered.buffer.length,
        'Content-Disposition': 'attachment; filename="vyapar-reel.mp4"',
        'X-Render-Duration': String(rendered.durationSec),
        'X-Voice-Used': rendered.voiceUsed || 'none',
      });
      return res.end(rendered.buffer);
    } catch (err) {
      return sendJson(res, 500, { error: err.message || 'Video render failed' });
    }
  }

  if (req.method === 'GET') {
    return serveStatic(req, res);
  }

  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Method not allowed');
});

server.listen(PORT, () => {
  console.log(`VyaparStudio AI running at http://localhost:${PORT}`);
});
