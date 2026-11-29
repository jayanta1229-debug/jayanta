import crypto from 'node:crypto';
import { db, getSetting, setSetting } from './db.mjs';
import { seedStarterBrandForUser } from './storage.mjs';

export const PLANS = {
  topup_25: {
    id: 'topup_25',
    name: '25 Credits Top-Up',
    amountInr: 99,
    creditsAdd: 25,
    targetPlan: null,
  },
  starter_199: {
    id: 'starter_199',
    name: 'Starter Monthly',
    amountInr: 199,
    creditsAdd: 100,
    targetPlan: 'starter',
  },
  pro_499: {
    id: 'pro_499',
    name: 'Business Pro Monthly',
    amountInr: 499,
    creditsAdd: 0,
    targetPlan: 'pro',
  },
};

function getSessionSecret() {
  if (process.env.SESSION_SECRET?.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  let secret = getSetting('session_secret');
  if (!secret) {
    secret = crypto.randomBytes(32).toString('hex');
    setSetting('session_secret', secret);
  }
  return secret;
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

export function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    identifier: user.identifier,
    plan: user.plan,
    credits: Number(user.credits),
    referralCode: user.referral_code || '',
    referralCount: Number(user.referral_count || 0),
    createdAt: user.created_at || user.createdAt,
  };
}

export function createSessionToken(userId) {
  const payload = Buffer.from(JSON.stringify({ uid: userId, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed?.uid || null;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

export function getUserFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie);
  const uid = verifySessionToken(cookies.vs_session);
  if (!uid) return null;
  return db.prepare('SELECT * FROM users WHERE id = ?').get(uid) || null;
}

export function registerUser({ name, identifier, password, referralCode }) {
  const cleanName = String(name || '').trim().slice(0, 60);
  const cleanId = String(identifier || '').trim().toLowerCase().slice(0, 80);
  const cleanPass = String(password || '');
  const cleanRef = String(referralCode || '').trim().toUpperCase().slice(0, 24);

  if (!cleanName || cleanId.length < 3 || cleanPass.length < 4) {
    throw new Error('Naam, Email/Phone aur kam se kam 4-digit password zaroori hai.');
  }

  const existing = db.prepare('SELECT id FROM users WHERE identifier = ?').get(cleanId);
  if (existing) {
    throw new Error('Yeh Email/Phone pehle se registered hai — Login karein.');
  }

  let referrer = null;
  if (cleanRef) {
    referrer = db.prepare('SELECT id, name FROM users WHERE UPPER(referral_code) = ?').get(cleanRef) || null;
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(cleanPass, salt);
  const id = `usr_${crypto.randomBytes(8).toString('hex')}`;
  const ownRefCode = `VYAPAR-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const startingCredits = referrer ? 20 : 10;
  const createdAt = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO users (id, name, identifier, salt, password_hash, plan, credits, active_brand_id, referral_code, referred_by, referral_count, created_at)
      VALUES (?, ?, ?, ?, ?, 'free', ?, '', ?, ?, 0, ?)
    `).run(id, cleanName, cleanId, salt, passwordHash, startingCredits, ownRefCode, referrer ? referrer.id : '', createdAt);

    if (referrer) {
      db.prepare('UPDATE users SET credits = credits + 10, referral_count = referral_count + 1 WHERE id = ?').run(referrer.id);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  seedStarterBrandForUser(id, cleanName);

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  return {
    user: sanitizeUser(user),
    token: createSessionToken(id),
    referralApplied: Boolean(referrer),
    referrerName: referrer?.name || null,
  };
}

export function loginUser({ identifier, password }) {
  const cleanId = String(identifier || '').trim().toLowerCase();
  const cleanPass = String(password || '');
  const user = db.prepare('SELECT * FROM users WHERE identifier = ?').get(cleanId);
  if (!user) {
    throw new Error('Account nahi mila — pehle Sign Up karein.');
  }
  const candidate = hashPassword(cleanPass, user.salt);
  if (!crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(user.password_hash))) {
    throw new Error('Password galat hai.');
  }
  seedStarterBrandForUser(user.id, user.name);
  return { user: sanitizeUser(user), token: createSessionToken(user.id) };
}

export function consumeUserCredit(userId) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) throw new Error('User not found');
  if (user.plan === 'pro') {
    return sanitizeUser(user);
  }
  if (user.credits <= 0) {
    const err = new Error('Credits khatam ho gaye hain — plan upgrade ya top-up karein.');
    err.statusCode = 402;
    throw err;
  }
  db.prepare('UPDATE users SET credits = credits - 1 WHERE id = ?').run(userId);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  return sanitizeUser(updated);
}

function mapOrderRow(o) {
  return {
    orderId: o.order_id,
    userId: o.user_id,
    planId: o.plan_id,
    planName: o.plan_name,
    amountInr: o.amount_inr,
    creditsAdd: o.credits_add,
    targetPlan: o.target_plan,
    status: o.status,
    gatewayMode: o.gateway_mode,
    paymentMethod: o.payment_method,
    paymentId: o.payment_id,
    createdAt: o.created_at,
    paidAt: o.paid_at,
  };
}

export function getUserOrders(userId) {
  const rows = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 15')
    .all(userId);
  return rows.map(mapOrderRow);
}

export async function createCheckoutOrder(userId, planId) {
  const plan = PLANS[planId];
  if (!plan) throw new Error('Invalid plan selected');

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) throw new Error('Checkout ke liye pehle Login / Sign Up karein.');

  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const amountPaise = plan.amountInr * 100;

  let razorpayOrderId = `order_demo_${crypto.randomBytes(6).toString('hex')}`;
  let gatewayMode = 'sandbox-upi';

  if (keyId && keySecret) {
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: `vs_${Date.now()}`,
        notes: { userId, planId },
      }),
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`Razorpay Order error: ${text.slice(0, 160)}`);
    }
    const rzpData = await resp.json();
    razorpayOrderId = rzpData.id;
    gatewayMode = 'live-razorpay';
  }

  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO orders (order_id, user_id, plan_id, plan_name, amount_inr, credits_add, target_plan, status, gateway_mode, payment_method, payment_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'created', ?, '', '', ?)
  `).run(razorpayOrderId, userId, plan.id, plan.name, plan.amountInr, plan.creditsAdd, plan.targetPlan, gatewayMode, createdAt);

  const row = db.prepare('SELECT * FROM orders WHERE order_id = ?').get(razorpayOrderId);
  return {
    order: mapOrderRow(row),
    razorpayKeyId: keyId || null,
    user: sanitizeUser(user),
  };
}

export function verifyCheckoutPayment(userId, { orderId, paymentId, signature, paymentMethod, skipClientSignature = false }) {
  const order = db.prepare('SELECT * FROM orders WHERE order_id = ? AND user_id = ?').get(orderId, userId);
  if (!order) throw new Error('Order not found');

  if (order.status === 'paid') {
    const existingUser = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    return { order: mapOrderRow(order), user: sanitizeUser(existingUser), orders: getUserOrders(userId) };
  }

  if (order.gateway_mode === 'live-razorpay' && !skipClientSignature) {
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    const expectedSig = crypto
      .createHmac('sha256', keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    if (signature !== expectedSig) {
      throw new Error('Payment signature verification failed');
    }
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) throw new Error('User not found');

  let nextPlan = user.plan;
  if (order.target_plan === 'pro') {
    nextPlan = 'pro';
  } else if (order.target_plan === 'starter' && user.plan !== 'pro') {
    nextPlan = 'starter';
  }
  const nextCredits = user.credits + (order.credits_add || 0);

  const paidAt = new Date().toISOString();
  const cleanMethod = String(paymentMethod || 'UPI').slice(0, 40);
  const cleanPaymentId = String(paymentId || `pay_upi_${crypto.randomBytes(5).toString('hex')}`);

  db.exec('BEGIN');
  try {
    db.prepare('UPDATE users SET plan = ?, credits = ? WHERE id = ?').run(nextPlan, nextCredits, userId);
    db.prepare("UPDATE orders SET status = 'paid', payment_method = ?, payment_id = ?, paid_at = ? WHERE order_id = ?").run(
      cleanMethod,
      cleanPaymentId,
      paidAt,
      orderId
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const updatedOrder = db.prepare('SELECT * FROM orders WHERE order_id = ?').get(orderId);
  return {
    order: mapOrderRow(updatedOrder),
    user: sanitizeUser(updatedUser),
    orders: getUserOrders(userId),
  };
}

export function verifyRazorpayWebhook(rawBody, signatureHeader) {
  const secret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  if (!secret) throw new Error('RAZORPAY_WEBHOOK_SECRET is not configured');

  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  if (!signatureHeader || signatureHeader.length !== expected.length) {
    throw new Error('Invalid webhook signature');
  }
  if (!crypto.timingSafeEqual(Buffer.from(signatureHeader), Buffer.from(expected))) {
    throw new Error('Webhook signature mismatch');
  }

  const event = JSON.parse(rawBody);
  const paymentEntity = event?.payload?.payment?.entity;
  const orderId = paymentEntity?.order_id || event?.payload?.order?.entity?.id;
  if (!orderId) return { ignored: true };

  const orderRow = db.prepare('SELECT * FROM orders WHERE order_id = ?').get(orderId);
  if (!orderRow) return { ignored: true };

  const result = verifyCheckoutPayment(orderRow.user_id, {
    orderId,
    paymentId: paymentEntity?.id || `wh_${Date.now()}`,
    signature: '',
    paymentMethod: paymentEntity?.method || 'Razorpay Webhook',
    skipClientSignature: true,
  });
  return { fulfilled: true, orderId: result.order.orderId };
}
