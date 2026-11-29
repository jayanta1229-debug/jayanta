import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = process.env.DATA_DIR?.trim()
  ? path.resolve(process.env.DATA_DIR.trim())
  : path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'vyapar.db');
const LEGACY_JSON_PATH = path.join(DATA_DIR, 'store.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    identifier TEXT NOT NULL UNIQUE,
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    plan TEXT NOT NULL DEFAULT 'free',
    credits INTEGER NOT NULL DEFAULT 10,
    active_brand_id TEXT DEFAULT '',
    referral_code TEXT DEFAULT '',
    referred_by TEXT DEFAULT '',
    referral_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS brand_kits (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    brand_name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'creator',
    city TEXT NOT NULL DEFAULT 'India',
    phone TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    language TEXT NOT NULL DEFAULT 'Hinglish',
    theme TEXT NOT NULL DEFAULT 'royal',
    default_offer TEXT NOT NULL DEFAULT 'Special Festive Offer',
    logo_data_url TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_brand_kits_owner ON brand_kits(owner_id);

  CREATE TABLE IF NOT EXISTS history (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    type TEXT NOT NULL,
    brand_name TEXT NOT NULL,
    title TEXT NOT NULL,
    input_json TEXT NOT NULL,
    output_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_history_owner ON history(owner_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS orders (
    order_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    plan_name TEXT NOT NULL,
    amount_inr INTEGER NOT NULL,
    credits_add INTEGER NOT NULL DEFAULT 0,
    target_plan TEXT,
    status TEXT NOT NULL DEFAULT 'created',
    gateway_mode TEXT NOT NULL DEFAULT 'sandbox-upi',
    payment_method TEXT NOT NULL DEFAULT '',
    payment_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    paid_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS scheduled_posts (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    asset_type TEXT NOT NULL DEFAULT 'reel',
    title TEXT NOT NULL,
    caption TEXT NOT NULL,
    hashtags TEXT NOT NULL DEFAULT '',
    scheduled_for TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'scheduled',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_scheduler_owner ON scheduled_posts(owner_id, scheduled_for ASC);
`);

export function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : null;
}

export function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    key,
    String(value)
  );
}

function seedDefaultGuestBrands() {
  const countRow = db.prepare("SELECT COUNT(*) AS cnt FROM brand_kits WHERE owner_id = 'guest'").get();
  if (countRow.cnt > 0) return;

  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT INTO brand_kits (id, owner_id, brand_name, category, city, phone, address, language, theme, default_offer, logo_data_url, updated_at)
    VALUES (?, 'guest', ?, ?, ?, ?, ?, ?, ?, ?, '', ?)
  `);

  insert.run('guest-brand-glowup', 'GlowUp Unisex Salon', 'salon', 'Pune', '+91 98765 43210', 'FC Road, Pune', 'Hinglish', 'royal', 'Flat 40% Off Hair Spa + Keratin', now);
  insert.run('guest-brand-chai', 'Chai & Chill Cafe', 'cafe', 'Jaipur', '+91 98111 22334', 'Malviya Nagar, Jaipur', 'Hinglish', 'saffron', 'Buy 1 Get 1 Cold Coffee Combo', now);
  setSetting('guest_active_brand', 'guest-brand-glowup');
}

function migrateLegacyJsonIfNeeded() {
  if (getSetting('migrated_from_json') === '1') return;

  if (fs.existsSync(LEGACY_JSON_PATH)) {
    try {
      const legacy = JSON.parse(fs.readFileSync(LEGACY_JSON_PATH, 'utf8'));
      if (legacy.sessionSecret && !getSetting('session_secret')) {
        setSetting('session_secret', legacy.sessionSecret);
      }

      const insertUser = db.prepare(`
        INSERT OR IGNORE INTO users (id, name, identifier, salt, password_hash, plan, credits, active_brand_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, '', ?)
      `);
      for (const u of legacy.users || []) {
        insertUser.run(
          u.id,
          u.name,
          u.identifier,
          u.salt,
          u.passwordHash,
          u.plan || 'free',
          Number(u.credits ?? 10),
          u.createdAt || new Date().toISOString()
        );
      }

      const insertBrand = db.prepare(`
        INSERT OR IGNORE INTO brand_kits (id, owner_id, brand_name, category, city, phone, address, language, theme, default_offer, logo_data_url, updated_at)
        VALUES (?, 'guest', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const b of legacy.brandKits || []) {
        insertBrand.run(
          b.id,
          b.brandName || 'My Business',
          b.category || 'creator',
          b.city || 'India',
          b.phone || '',
          b.address || '',
          b.language || 'Hinglish',
          b.theme || 'royal',
          b.defaultOffer || 'Special Festive Offer',
          b.logoDataUrl || '',
          b.updatedAt || new Date().toISOString()
        );
      }
      if (legacy.activeBrandId) {
        setSetting('guest_active_brand', legacy.activeBrandId);
      }

      const insertHist = db.prepare(`
        INSERT OR IGNORE INTO history (id, owner_id, type, brand_name, title, input_json, output_json, created_at)
        VALUES (?, 'guest', ?, ?, ?, ?, ?, ?)
      `);
      for (const h of legacy.history || []) {
        insertHist.run(
          h.id,
          h.type || 'reel',
          h.brandName || 'Brand',
          h.title || 'Saved Asset',
          JSON.stringify(h.input || {}),
          JSON.stringify(h.output || {}),
          h.createdAt || new Date().toISOString()
        );
      }

      const insertOrder = db.prepare(`
        INSERT OR IGNORE INTO orders (order_id, user_id, plan_id, plan_name, amount_inr, credits_add, target_plan, status, gateway_mode, payment_method, payment_id, created_at, paid_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const o of legacy.orders || []) {
        insertOrder.run(
          o.orderId,
          o.userId,
          o.planId,
          o.planName,
          Number(o.amountInr || 0),
          Number(o.creditsAdd || 0),
          o.targetPlan || null,
          o.status || 'created',
          o.gatewayMode || 'sandbox-upi',
          o.paymentMethod || '',
          o.paymentId || '',
          o.createdAt || new Date().toISOString(),
          o.paidAt || null
        );
      }
    } catch {
      // Ignore malformed legacy file
    }
  }

  seedDefaultGuestBrands();
  setSetting('migrated_from_json', '1');
}

function ensureReferralColumns() {
  const cols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  if (!cols.includes('referral_code')) {
    db.exec("ALTER TABLE users ADD COLUMN referral_code TEXT DEFAULT ''");
  }
  if (!cols.includes('referred_by')) {
    db.exec("ALTER TABLE users ADD COLUMN referred_by TEXT DEFAULT ''");
  }
  if (!cols.includes('referral_count')) {
    db.exec('ALTER TABLE users ADD COLUMN referral_count INTEGER NOT NULL DEFAULT 0');
  }
  const missing = db.prepare("SELECT id FROM users WHERE referral_code IS NULL OR referral_code = ''").all();
  const upd = db.prepare('UPDATE users SET referral_code = ? WHERE id = ?');
  for (const row of missing) {
    const code = `VYAPAR-${row.id.slice(-4).toUpperCase()}`;
    upd.run(code, row.id);
  }
}

migrateLegacyJsonIfNeeded();
seedDefaultGuestBrands();
ensureReferralColumns();
