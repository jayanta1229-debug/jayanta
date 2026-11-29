import { db, getSetting, setSetting } from './db.mjs';

function mapBrandRow(row) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    brandName: row.brand_name,
    category: row.category,
    city: row.city,
    phone: row.phone,
    address: row.address,
    language: row.language,
    theme: row.theme,
    defaultOffer: row.default_offer,
    logoDataUrl: row.logo_data_url,
    updatedAt: row.updated_at,
  };
}

export function seedStarterBrandForUser(userId, userName) {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM brand_kits WHERE owner_id = ?').get(userId);
  if (existing.cnt > 0) return;

  const id = `brand-${userId.slice(-6)}-${Date.now()}`;
  const now = new Date().toISOString();
  const brandName = `${String(userName || 'My').split(' ')[0]}'s Business`;

  db.prepare(`
    INSERT INTO brand_kits (id, owner_id, brand_name, category, city, phone, address, language, theme, default_offer, logo_data_url, updated_at)
    VALUES (?, ?, ?, 'salon', 'Pune', '+91 98765 43210', 'Main Market', 'Hinglish', 'royal', 'Flat 30% Festive Offer', '', ?)
  `).run(id, userId, brandName, now);

  db.prepare('UPDATE users SET active_brand_id = ? WHERE id = ?').run(id, userId);
}

function getActiveBrandIdForOwner(ownerId, kits) {
  if (ownerId === 'guest') {
    const saved = getSetting('guest_active_brand');
    if (saved && kits.some((k) => k.id === saved)) return saved;
    return kits[0]?.id || '';
  }
  const userRow = db.prepare('SELECT active_brand_id FROM users WHERE id = ?').get(ownerId);
  const saved = userRow?.active_brand_id;
  if (saved && kits.some((k) => k.id === saved)) return saved;
  return kits[0]?.id || '';
}

function setActiveBrandIdForOwner(ownerId, brandId) {
  if (ownerId === 'guest') {
    setSetting('guest_active_brand', brandId);
  } else {
    db.prepare('UPDATE users SET active_brand_id = ? WHERE id = ?').run(brandId, ownerId);
  }
}

export function getBrandState(ownerId = 'guest') {
  let rows = db.prepare('SELECT * FROM brand_kits WHERE owner_id = ? ORDER BY updated_at DESC').all(ownerId);
  if (rows.length === 0 && ownerId !== 'guest') {
    const u = db.prepare('SELECT name FROM users WHERE id = ?').get(ownerId);
    if (u) {
      seedStarterBrandForUser(ownerId, u.name);
      rows = db.prepare('SELECT * FROM brand_kits WHERE owner_id = ? ORDER BY updated_at DESC').all(ownerId);
    }
  }
  const brandKits = rows.map(mapBrandRow);
  const activeBrandId = getActiveBrandIdForOwner(ownerId, brandKits);
  return { activeBrandId, brandKits };
}

export function upsertBrandKit(ownerId = 'guest', input = {}) {
  const requestedId = String(input.id || '').trim();
  const existing = requestedId
    ? db.prepare('SELECT * FROM brand_kits WHERE id = ? AND owner_id = ?').get(requestedId, ownerId)
    : null;

  const id = existing ? existing.id : `brand-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date().toISOString();
  const logoDataUrl =
    typeof input.logoDataUrl === 'string' && input.logoDataUrl.startsWith('data:image/')
      ? input.logoDataUrl.slice(0, 500_000)
      : input.logoDataUrl === ''
        ? ''
        : existing?.logo_data_url || '';

  const record = {
    id,
    ownerId,
    brandName: String(input.brandName || 'My Business').trim().slice(0, 80),
    category: String(input.category || 'creator').trim(),
    city: String(input.city || 'India').trim().slice(0, 60),
    phone: String(input.phone || '').trim().slice(0, 32),
    address: String(input.address || '').trim().slice(0, 100),
    language: String(input.language || 'Hinglish').trim(),
    theme: String(input.theme || 'royal').trim(),
    defaultOffer: String(input.defaultOffer || 'Special Festive Offer').trim().slice(0, 100),
    logoDataUrl,
    updatedAt: now,
  };

  if (existing) {
    db.prepare(`
      UPDATE brand_kits
      SET brand_name = ?, category = ?, city = ?, phone = ?, address = ?, language = ?, theme = ?, default_offer = ?, logo_data_url = ?, updated_at = ?
      WHERE id = ? AND owner_id = ?
    `).run(
      record.brandName,
      record.category,
      record.city,
      record.phone,
      record.address,
      record.language,
      record.theme,
      record.defaultOffer,
      record.logoDataUrl,
      record.updatedAt,
      record.id,
      ownerId
    );
  } else {
    db.prepare(`
      INSERT INTO brand_kits (id, owner_id, brand_name, category, city, phone, address, language, theme, default_offer, logo_data_url, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      record.id,
      ownerId,
      record.brandName,
      record.category,
      record.city,
      record.phone,
      record.address,
      record.language,
      record.theme,
      record.defaultOffer,
      record.logoDataUrl,
      record.updatedAt
    );
  }

  setActiveBrandIdForOwner(ownerId, record.id);
  return { ...getBrandState(ownerId), saved: record };
}

export function setActiveBrand(ownerId = 'guest', id) {
  const found = db.prepare('SELECT id FROM brand_kits WHERE id = ? AND owner_id = ?').get(id, ownerId);
  if (found) {
    setActiveBrandIdForOwner(ownerId, id);
  }
  return getBrandState(ownerId);
}

export function deleteBrandKit(ownerId = 'guest', id) {
  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM brand_kits WHERE owner_id = ?').get(ownerId);
  if (countRow.cnt <= 1) {
    throw new Error('Kam se kam 1 Brand Kit rakhna zaroori hai.');
  }
  db.prepare('DELETE FROM brand_kits WHERE id = ? AND owner_id = ?').run(id, ownerId);
  const state = getBrandState(ownerId);
  if (!state.brandKits.some((b) => b.id === state.activeBrandId) && state.brandKits[0]) {
    setActiveBrandIdForOwner(ownerId, state.brandKits[0].id);
  }
  return getBrandState(ownerId);
}

export function getHistoryList(ownerId = 'guest') {
  const rows = db
    .prepare('SELECT * FROM history WHERE owner_id = ? ORDER BY created_at DESC LIMIT 40')
    .all(ownerId);

  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    brandName: r.brand_name,
    title: r.title,
    input: JSON.parse(r.input_json || '{}'),
    output: JSON.parse(r.output_json || '{}'),
    createdAt: r.created_at,
  }));
}

export function addHistoryItem(ownerId = 'guest', entry = {}) {
  const id = `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const createdAt = new Date().toISOString();
  const brandName = String(entry.brandName || 'Brand').trim();
  const title = String(entry.title || 'Generated Asset').trim();
  const type = entry.type || 'reel';

  db.prepare(`
    INSERT INTO history (id, owner_id, type, brand_name, title, input_json, output_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, ownerId, type, brandName, title, JSON.stringify(entry.input || {}), JSON.stringify(entry.output || {}), createdAt);

  return {
    id,
    type,
    brandName,
    title,
    input: entry.input || {},
    output: entry.output || {},
    createdAt,
  };
}

export function deleteHistoryItem(ownerId = 'guest', id) {
  db.prepare('DELETE FROM history WHERE id = ? AND owner_id = ?').run(id, ownerId);
  return getHistoryList(ownerId);
}

function mapScheduledRow(r) {
  return {
    id: r.id,
    platform: r.platform,
    assetType: r.asset_type,
    title: r.title,
    caption: r.caption,
    hashtags: r.hashtags,
    scheduledFor: r.scheduled_for,
    status: r.status,
    createdAt: r.created_at,
  };
}

export function getScheduledPosts(ownerId = 'guest') {
  const rows = db
    .prepare('SELECT * FROM scheduled_posts WHERE owner_id = ? ORDER BY scheduled_for ASC, created_at DESC')
    .all(ownerId);
  return rows.map(mapScheduledRow);
}

export function addScheduledPost(ownerId = 'guest', entry = {}) {
  const id = `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const createdAt = new Date().toISOString();
  const platform = String(entry.platform || 'instagram').trim();
  const assetType = String(entry.assetType || 'reel').trim();
  const title = String(entry.title || 'New Campaign Post').trim().slice(0, 140);
  const caption = String(entry.caption || '').trim().slice(0, 2200);
  const hashtags = String(entry.hashtags || '').trim().slice(0, 400);
  const scheduledFor = String(entry.scheduledFor || new Date(Date.now() + 3600_000).toISOString().slice(0, 16));
  const status = String(entry.status || 'scheduled').trim();

  db.prepare(`
    INSERT INTO scheduled_posts (id, owner_id, platform, asset_type, title, caption, hashtags, scheduled_for, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, ownerId, platform, assetType, title, caption, hashtags, scheduledFor, status, createdAt);

  return getScheduledPosts(ownerId);
}

export function updateScheduledPostStatus(ownerId = 'guest', id, status) {
  const allowed = new Set(['draft', 'scheduled', 'published']);
  const nextStatus = allowed.has(status) ? status : 'published';
  db.prepare('UPDATE scheduled_posts SET status = ? WHERE id = ? AND owner_id = ?').run(nextStatus, id, ownerId);
  return getScheduledPosts(ownerId);
}

export function deleteScheduledPost(ownerId = 'guest', id) {
  db.prepare('DELETE FROM scheduled_posts WHERE id = ? AND owner_id = ?').run(id, ownerId);
  return getScheduledPosts(ownerId);
}

export function seedLaunchPackPosts(ownerId = 'guest', siteUrl = 'https://vyapar-studio-ai.onrender.com') {
  const baseDate = new Date();
  const fmt = (dayOffset, hour) => {
    const d = new Date(baseDate);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  };

  const pack = [
    {
      platform: 'instagram',
      assetType: 'reel',
      title: 'Day 1: Dukaandar Bhaiyon, Designer Ko ₹1,000 Dena Band Karo!',
      caption: `30 second mein apni shop ke liye Hinglish Reel Script, AI Voiceover Video aur Festive Poster khud banayein!\n\nFree try karein 👉 ${siteUrl}`,
      hashtags: '#SmallBusinessIndia #Dukaandar #AIForBusiness #ReelsIndia #VyaparStudioAI',
      scheduledFor: fmt(0, 19),
    },
    {
      platform: 'youtube',
      assetType: 'reel',
      title: 'Day 2: 30 Second Mein Salon / Cafe Ka Promo Reel Video Kaise Banayein (Free AI Tool)',
      caption: `Bina camera aur editing skill ke 9:16 HD MP4 Reel banayein Indian AI voice ke saath.\n\nTry Free: ${siteUrl}`,
      hashtags: '#YouTubeShorts #AIToolsIndia #SmallBusinessMarketing #ReelsTips',
      scheduledFor: fmt(1, 18),
    },
    {
      platform: 'facebook',
      assetType: 'poster',
      title: 'Day 3: Weekend Sale Poster 1 Click Mein — Salon, Boutique & Cafe Special',
      caption: `Apne WhatsApp Status aur Facebook Page ke liye festival & weekend sale posters 10 second mein download karein.\n\nLink: ${siteUrl}`,
      hashtags: '#LocalBusinessIndia #FestivalPoster #WhatsAppMarketing #VyaparStudioAI',
      scheduledFor: fmt(2, 11),
    },
    {
      platform: 'instagram',
      assetType: 'reel',
      title: 'Day 4: Hinglish Script + Teleprompter — Creators Ke Liye Secret Weapon',
      caption: `Camera par bolne mein atakte ho? Built-in Teleprompter + Viral Hook generator try karo!\n\nLink in bio: ${siteUrl}`,
      hashtags: '#ContentCreatorIndia #Teleprompter #InstagramGrowth #HinglishReels',
      scheduledFor: fmt(3, 19),
    },
    {
      platform: 'youtube',
      assetType: 'reel',
      title: 'Day 5: WhatsApp Par Sales Double Kaise Karein (Ready-to-Send Catalog Copy)',
      caption: `Customers ko boring text nahi, high-converting Hinglish WhatsApp broadcast bhejein.\n\nFree tool: ${siteUrl}`,
      hashtags: '#WhatsAppBusiness #DigitalDukaan #ShortsIndia #SmallBusinessTips',
      scheduledFor: fmt(4, 18),
    },
    {
      platform: 'facebook',
      assetType: 'poster',
      title: 'Day 6: 30 Din Ka Content Calendar — Ab Roz Sochna Band Kiya Kya Post Karein!',
      caption: `Ek click mein poore mahine ke Reels, Posters aur WhatsApp offers ka plan banayein.\n\nTry now: ${siteUrl}`,
      hashtags: '#SocialMediaPlanner #IndianEntrepreneurs #VyaparStudioAI',
      scheduledFor: fmt(5, 12),
    },
    {
      platform: 'instagram',
      assetType: 'reel',
      title: 'Day 7: Freelancers & Agencies — 10 Clients Ka Kaam 10 Minute Mein!',
      caption: `Har client ka alag Brand Kit (Logo + Colors + Phone) save karein aur 1 click mein switch karein.\n\nStart Free: ${siteUrl}`,
      hashtags: '#DigitalAgencyIndia #FreelancerIndia #MicroSaaS #MarketingAutomation',
      scheduledFor: fmt(6, 19),
    },
  ];

  const insert = db.prepare(`
    INSERT INTO scheduled_posts (id, owner_id, platform, asset_type, title, caption, hashtags, scheduled_for, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?)
  `);
  const now = new Date().toISOString();
  for (let i = 0; i < pack.length; i += 1) {
    const p = pack[i];
    insert.run(
      `post-launch-${Date.now()}-${i}`,
      ownerId,
      p.platform,
      p.assetType,
      p.title,
      p.caption,
      p.hashtags,
      p.scheduledFor,
      now
    );
  }
  return getScheduledPosts(ownerId);
}
