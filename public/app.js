const state = {
  credits: Number(localStorage.getItem('vs_credits') ?? 10),
  isPro: localStorage.getItem('vs_pro') === 'true',
  user: null,
  orders: [],
  authMode: 'login',
  pendingOrder: null,
  selectedPayMethod: 'UPI • GPay / PhonePe',
  apiKey: localStorage.getItem('vs_gemini_key') || '',
  hasEnvKey: false,
  brandKits: [],
  activeBrandId: '',
  editingLogoDataUrl: '',
  historyItems: [],
  lastReelData: null,
  lastReelInput: null,
  lastReelText: '',
  lastWaBroadcast: '',
  posterLogoImg: null,
  videoImages: [],
  videoAnimId: null,
  isPlayingPreview: false,
  isExportingVideo: false,
  lastSpokenSceneIdx: -1,
  calendarDays: [],
  calendarFilter: 'all',
  scheduledPosts: [],
  schedFilter: 'all',
  shop3dDataUrls: [],
  shop3dImgs: [],
  s3dAnimId: null,
  tpScrollId: null,
  tpCameraStream: null,
};

const POSTER_PRESETS = {
  diwali: {
    brand: 'Shreeji Ethnic Boutique',
    badge: 'FLAT 40% OFF',
    headline: 'Shubh Diwali Mega Festive Sale!',
    subtext: 'Designer Kurtis, Sarees & Lehengas starting at ₹799 only',
    theme: 'royal',
  },
  weekend: {
    brand: 'Chai & Chill Cafe',
    badge: 'BUY 1 GET 1',
    headline: 'Weekend Dhamaka Combo Offer',
    subtext: 'Cold Coffee + Peri-Peri Fries sirf ₹199 mein — Fri to Sun!',
    theme: 'saffron',
  },
  opening: {
    brand: 'GlowUp Unisex Salon',
    badge: 'GRAND OPENING',
    headline: 'Aapke Shehar Mein Naya Luxury Salon!',
    subtext: 'First 50 Customers ko milega FREE Hair Spa & Styling Consult',
    theme: 'midnight',
  },
  newarrival: {
    brand: 'UrbanFit Activewear',
    badge: 'NEW ARRIVAL',
    headline: 'Fresh Summer Gym Collection Out Now',
    subtext: 'Breathable dry-fit tees & joggers — order karein WhatsApp par',
    theme: 'emerald',
  },
};

const POSTER_THEMES = {
  royal: {
    bg1: '#3b071e',
    bg2: '#16040d',
    accent: '#fbbf24',
    accentText: '#1f0812',
    card: 'rgba(255, 255, 255, 0.08)',
    text: '#fff8eb',
    muted: '#f3d3b8',
  },
  saffron: {
    bg1: '#7c2d12',
    bg2: '#1c0a04',
    accent: '#fb923c',
    accentText: '#1c0a04',
    card: 'rgba(255, 255, 255, 0.09)',
    text: '#fff7ed',
    muted: '#fed7aa',
  },
  midnight: {
    bg1: '#1e1b4b',
    bg2: '#09090b',
    accent: '#38bdf8',
    accentText: '#082f49',
    card: 'rgba(255, 255, 255, 0.08)',
    text: '#f8fafc',
    muted: '#cbd5e1',
  },
  emerald: {
    bg1: '#064e3b',
    bg2: '#022c22',
    accent: '#34d399',
    accentText: '#022c22',
    card: 'rgba(255, 255, 255, 0.08)',
    text: '#ecfdf5',
    muted: '#a7f3d0',
  },
};

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.remove('show'), 2600);
}

function updateTopbar() {
  const creditsEl = document.getElementById('creditsCount');
  const badgeEl = document.getElementById('modeBadge');
  const accountBtn = document.getElementById('accountBtn');
  const planPillTag = document.getElementById('planPillTag');

  if (state.user) {
    state.isPro = state.user.plan === 'pro';
    state.credits = state.user.credits;
    creditsEl.textContent = state.isPro ? '∞ Pro' : String(state.user.credits);
    planPillTag.textContent = state.user.plan === 'pro' ? 'PRO' : state.user.plan === 'starter' ? 'STARTER' : 'Upgrade ₹199';
    accountBtn.textContent = `👤 ${state.user.name.split(' ')[0]}`;
  } else {
    creditsEl.textContent = state.isPro ? '∞ Pro' : String(state.credits);
    planPillTag.textContent = 'Upgrade ₹199';
    accountBtn.textContent = '👤 Sign In';
  }

  if (state.apiKey || state.hasEnvKey) {
    badgeEl.textContent = '● Live Gemini AI';
    badgeEl.className = 'badge badge-live';
  } else {
    badgeEl.textContent = '● Instant Demo Mode';
    badgeEl.className = 'badge badge-demo';
  }
}

async function consumeCredit() {
  if (state.user) {
    try {
      const res = await fetch('/api/credits/consume', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        openPricingModal();
        showToast(data.error || 'Credits khatam ho gaye — upgrade karein!');
        return false;
      }
      if (data.user) {
        state.user = data.user;
        updateTopbar();
      }
      return true;
    } catch {
      return true;
    }
  }

  if (state.isPro) return true;
  if (state.credits <= 0) {
    openPricingModal();
    showToast('Free demo credits khatam ho gaye — Login karke upgrade karein!');
    return false;
  }
  state.credits -= 1;
  localStorage.setItem('vs_credits', String(state.credits));
  updateTopbar();
  return true;
}

async function copyText(text, label = 'Copied!') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(label);
  } catch {
    showToast('Copy failed — please select and copy manually.');
  }
}

function switchTab(tab) {
  document.querySelectorAll('.tab-btn, .mnav-btn').forEach((b) => {
    const active = b.dataset.tab === tab;
    b.classList.toggle('active', active);
    if (b.hasAttribute('aria-selected')) b.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.studio-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `tab-${tab}`);
  });
  if (tab === 'poster') {
    renderPoster();
  }
  if (tab === 'video' && !state.isPlayingPreview) {
    drawVideoFrame(0.35);
  }
  if (tab !== 'video' && state.isPlayingPreview) {
    stopVideoPreview();
  }
}

document.querySelectorAll('.tab-btn, .mnav-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// Reels Script Generator
document.getElementById('reelForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!(await consumeCredit())) return;

  const submitBtn = document.getElementById('reelSubmitBtn');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Generating Script...';

  const formData = new FormData(e.target);
  const payload = Object.fromEntries(formData.entries());

  try {
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'reel', payload, apiKey: state.apiKey }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to generate');

    state.lastReelData = data;
    state.lastReelInput = payload;
    renderReelResult(data);
    saveToHistory({
      type: 'reel',
      brandName: payload.businessName,
      title: `${payload.businessName} — ${payload.offer} (${payload.language})`,
      input: payload,
      output: data,
    });
    showToast(data.warning ? 'Live key error — Demo fallback used' : 'Reel script ready & saved to History!');
  } catch (err) {
    showToast(err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = '⚡ Generate Viral Reel Script';
  }
});

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderReelResult(data) {
  const container = document.getElementById('reelResultBody');
  container.className = 'result-stack';

  const scenesHtml = (data.scenes || [])
    .map(
      (s) => `
      <div class="scene-item">
        <div class="scene-time">${escapeHtml(s.time)}</div>
        <div class="scene-line">${escapeHtml(s.line)}</div>
        <div class="scene-visual">🎥 Shot: ${escapeHtml(s.visual)}</div>
      </div>`
    )
    .join('');

  state.lastReelText = [
    `HOOK:\n${data.hook}`,
    `\nSCRIPT:\n${(data.scenes || []).map((s) => `[${s.time}] ${s.line} (Visual: ${s.visual})`).join('\n')}`,
    `\nCAPTION:\n${data.caption}`,
    `\nHASHTAGS:\n${data.hashtags}`,
  ].join('\n');

  document.getElementById('copyAllReelBtn').disabled = false;
  document.getElementById('sendToVideoBtn').disabled = false;
  document.getElementById('openTeleprompterBtn').disabled = false;
  document.getElementById('scheduleReelBtn').disabled = false;

  container.innerHTML = `
    <div class="result-block">
      <div class="result-block-head">
        <span>🔥 3-Second Viral Hook</span>
        <button class="copy-mini" type="button" data-copy="hook">Copy</button>
      </div>
      <div class="pre-wrap">${escapeHtml(data.hook)}</div>
    </div>
    <div class="result-block">
      <div class="result-block-head">
        <span>🎬 Scene-by-Scene Script</span>
      </div>
      ${scenesHtml}
    </div>
    <div class="result-block">
      <div class="result-block-head">
        <span>📝 Instagram Caption &amp; Hashtags</span>
        <button class="copy-mini" type="button" data-copy="caption">Copy</button>
      </div>
      <div class="pre-wrap">${escapeHtml(data.caption)}\n\n${escapeHtml(data.hashtags)}</div>
    </div>
    <div class="result-block">
      <div class="result-block-head"><span>💡 Pro Growth Tip</span></div>
      <div class="pre-wrap">${escapeHtml(data.proTip || '')}</div>
    </div>
  `;

  container.querySelector('[data-copy="hook"]')?.addEventListener('click', () => copyText(data.hook, 'Hook copied!'));
  container.querySelector('[data-copy="caption"]')?.addEventListener('click', () =>
    copyText(`${data.caption}\n\n${data.hashtags}`, 'Caption copied!')
  );
}

document.getElementById('copyAllReelBtn').addEventListener('click', () => {
  if (state.lastReelText) copyText(state.lastReelText, 'Full script copied!');
});

// Send Script directly to Reel Video Maker
document.getElementById('sendToVideoBtn').addEventListener('click', () => {
  if (!state.lastReelData) return;
  const scenes = state.lastReelData.scenes || [];
  const input = state.lastReelInput || {};

  document.getElementById('vBrand').value = input.businessName || document.getElementById('vBrand').value;
  const rawOffer = (input.offer || 'SPECIAL OFFER').trim();
  const shortOffer = rawOffer.length > 20 ? rawOffer.split(/\s+/).slice(0, 3).join(' ') : rawOffer;
  document.getElementById('vBadge').value = shortOffer.toUpperCase();
  document.getElementById('vHook').value = (state.lastReelData.hook || '').replace(/^"|"$/g, '');
  document.getElementById('vBody').value = scenes[1]?.line || '';
  document.getElementById('vOfferLine').value = scenes[2]?.line || '';
  document.getElementById('vCta').value = scenes[3]?.line || '';
  if (input.city) {
    document.getElementById('vContact').value = `+91 98765 43210 • ${input.city}`;
  }

  switchTab('video');
  startVideoPreview();
  showToast('Script loaded into Reel Video Maker!');
});

// Canvas Helpers
function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  let line = '';
  let currentY = y;

  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawImageCover(ctx, img, x, y, w, h, zoom = 1) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let drawW;
  let drawH;
  if (imgRatio > boxRatio) {
    drawH = h * zoom;
    drawW = drawH * imgRatio;
  } else {
    drawW = w * zoom;
    drawH = drawW / imgRatio;
  }
  const dx = x + (w - drawW) / 2;
  const dy = y + (h - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

// ==================== AUTO REEL VIDEO MAKER ====================
function getVideoScenes() {
  return [
    {
      label: 'SCENE 1 • HOOK',
      headline: document.getElementById('vHook').value.trim() || 'Stop Scrolling!',
      sub: document.getElementById('vBrand').value.trim() || 'VyaparStudio Brand',
    },
    {
      label: 'SCENE 2 • WHY US',
      headline: document.getElementById('vBody').value.trim() || 'Best quality in your city',
      sub: 'Trusted by 500+ happy local customers',
    },
    {
      label: 'SCENE 3 • OFFER',
      headline: document.getElementById('vOfferLine').value.trim() || 'Limited time festive offer!',
      sub: document.getElementById('vBadge').value.trim() || 'SPECIAL OFFER',
    },
    {
      label: 'SCENE 4 • BOOK NOW',
      headline: document.getElementById('vCta').value.trim() || 'DM us or WhatsApp today!',
      sub: document.getElementById('vContact').value.trim() || '+91 98765 43210',
    },
  ];
}

function drawVideoFrame(elapsedSec) {
  const canvas = document.getElementById('videoCanvas');
  const ctx = canvas.getContext('2d');
  const w = canvas.width; // 720
  const h = canvas.height; // 1280

  const secPerScene = Number(document.getElementById('vSceneSec').value) || 3;
  const scenes = getVideoScenes();
  const totalSec = secPerScene * scenes.length;
  const t = ((elapsedSec % totalSec) + totalSec) % totalSec;
  const sceneIdx = Math.min(scenes.length - 1, Math.floor(t / secPerScene));
  const localProgress = (t - sceneIdx * secPerScene) / secPerScene; // 0..1

  document.getElementById('videoSceneIndicator').textContent = `Scene ${sceneIdx + 1} / ${scenes.length} • 720×1280`;

  if (state.isPlayingPreview && sceneIdx !== state.lastSpokenSceneIdx) {
    state.lastSpokenSceneIdx = sceneIdx;
    if (document.getElementById('vVoiceover').checked) {
      speakLine(scenes[sceneIdx].headline);
    }
  }

  const theme = POSTER_THEMES[document.getElementById('vTheme').value] || POSTER_THEMES.royal;
  const brand = document.getElementById('vBrand').value.trim() || 'Your Brand';
  const badge = document.getElementById('vBadge').value.trim() || 'SPECIAL OFFER';
  const scene = scenes[sceneIdx];

  // Background (uploaded image with Ken Burns zoom OR rich animated gradient)
  const photo = state.videoImages.length > 0 ? state.videoImages[sceneIdx % state.videoImages.length] : null;
  if (photo) {
    drawImageCover(ctx, photo, 0, 0, w, h, 1.04 + localProgress * 0.1);
    ctx.fillStyle = 'rgba(10, 12, 18, 0.56)';
    ctx.fillRect(0, 0, w, h);
  } else {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, theme.bg1);
    grad.addColorStop(1, theme.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Animated ambient glow rings
    ctx.save();
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 3;
    const pulse = Math.sin(t * 2.2) * 24;
    for (let r = 130; r <= 460; r += 85) {
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.45, r + pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Instagram-style top story progress bars
  const barGap = 10;
  const barTotalW = w - 64;
  const barW = (barTotalW - barGap * (scenes.length - 1)) / scenes.length;
  for (let i = 0; i < scenes.length; i += 1) {
    const bx = 32 + i * (barW + barGap);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    drawRoundedRect(ctx, bx, 34, barW, 8, 4);
    ctx.fill();

    let fillRatio = 0;
    if (i < sceneIdx) fillRatio = 1;
    else if (i === sceneIdx) fillRatio = localProgress;

    if (fillRatio > 0) {
      ctx.fillStyle = theme.accent;
      drawRoundedRect(ctx, bx, 34, Math.max(8, barW * fillRatio), 8, 4);
      ctx.fill();
    }
  }

  // Top Brand & Offer Pill
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  drawRoundedRect(ctx, 44, 72, w - 88, 72, 36);
  ctx.fill();
  ctx.fillStyle = theme.text;
  ctx.textAlign = 'center';
  ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(brand.toUpperCase(), w / 2, 118);

  // Floating Offer Badge (auto-sized pill so long text never clips)
  const bobY = Math.sin(t * 4) * 6;
  const badgeText = badge.toUpperCase();
  ctx.font = '900 26px -apple-system, BlinkMacSystemFont, sans-serif';
  const badgePillW = Math.min(w - 96, Math.max(280, ctx.measureText(badgeText).width + 64));
  ctx.fillStyle = theme.accent;
  drawRoundedRect(ctx, (w - badgePillW) / 2, 195 + bobY, badgePillW, 66, 33);
  ctx.fill();
  ctx.fillStyle = theme.accentText;
  ctx.fillText(badgeText, w / 2, 237 + bobY, badgePillW - 36);

  // Entry fade/slide animation for main caption card (visible even at t=0)
  const enter = elapsedSec <= 0.05 ? 1 : Math.min(1, localProgress * 4);
  const slideOffset = (1 - enter) * 40;
  ctx.save();
  ctx.globalAlpha = enter;

  ctx.fillStyle = 'rgba(12, 15, 24, 0.72)';
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 48, 370 + slideOffset, w - 96, 510, 32);
  ctx.fill();
  ctx.stroke();

  // Scene tag
  ctx.fillStyle = theme.accent;
  ctx.font = '700 24px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(scene.label, w / 2, 435 + slideOffset);

  // Main dynamic caption
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 48px -apple-system, BlinkMacSystemFont, sans-serif';
  const nextY = wrapCanvasText(ctx, scene.headline, w / 2, 525 + slideOffset, w - 160, 62);

  // Supporting line
  ctx.fillStyle = theme.muted;
  ctx.font = '600 28px -apple-system, BlinkMacSystemFont, sans-serif';
  wrapCanvasText(ctx, scene.sub, w / 2, Math.max(nextY + 26, 750 + slideOffset), w - 170, 40);

  ctx.restore();

  // Bottom CTA Bar
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  drawRoundedRect(ctx, 48, h - 185, w - 96, 108, 24);
  ctx.fill();
  ctx.fillStyle = theme.accent;
  ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('📲 DM or WhatsApp to Book Now', w / 2, h - 135);
  ctx.fillStyle = theme.text;
  ctx.font = '500 24px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(document.getElementById('vContact').value.trim() || 'India', w / 2, h - 98);

  if (!state.isPro) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 19px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('Made with VyaparStudio AI (Demo)', w / 2, h - 34);
  }
}

function stopVoiceover() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  state.lastSpokenSceneIdx = -1;
}

function getSelectedVoiceConfig() {
  const raw = document.getElementById('vVoiceLang').value || 'en-IN|Aman';
  const [lang, name] = raw.split('|');
  return { lang: lang || 'en-IN', name: name || 'Aman' };
}

function speakLine(text) {
  if (!('speechSynthesis' in window) || !text) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const { lang } = getSelectedVoiceConfig();
    const rate = Number(document.getElementById('vVoiceRate').value) || 1;
    utter.lang = lang;
    utter.rate = rate;
    const voices = window.speechSynthesis.getVoices();
    const match = voices.find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase())) ||
      voices.find((v) => v.lang.toLowerCase().includes('in'));
    if (match) utter.voice = match;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore if speech synthesis is blocked
  }
}

function stopVideoPreview() {
  if (state.videoAnimId) {
    cancelAnimationFrame(state.videoAnimId);
    state.videoAnimId = null;
  }
  state.isPlayingPreview = false;
  stopVoiceover();
  document.getElementById('playVideoBtn').textContent = '▶️ Play Preview';
}

function startVideoPreview() {
  stopVideoPreview();
  state.isPlayingPreview = true;
  state.lastSpokenSceneIdx = -1;
  document.getElementById('playVideoBtn').textContent = '⏸️ Pause Preview';
  const startMs = performance.now();

  function tick(now) {
    if (!state.isPlayingPreview) return;
    drawVideoFrame((now - startMs) / 1000);
    state.videoAnimId = requestAnimationFrame(tick);
  }
  state.videoAnimId = requestAnimationFrame(tick);
}

document.getElementById('testVoiceBtn').addEventListener('click', () => {
  const sample = document.getElementById('vHook').value.trim() || 'Namaste! Aaj ka special offer check karein.';
  speakLine(sample);
  showToast('Playing AI voiceover sample...');
});

document.getElementById('playVideoBtn').addEventListener('click', () => {
  if (state.isPlayingPreview) {
    stopVideoPreview();
  } else {
    startVideoPreview();
  }
});

document.querySelectorAll('#videoForm input[type="text"], #videoForm select').forEach((el) => {
  el.addEventListener('input', () => {
    if (!state.isPlayingPreview) drawVideoFrame(0);
  });
  el.addEventListener('change', () => {
    if (!state.isPlayingPreview) drawVideoFrame(0);
  });
});

document.getElementById('vPhotos').addEventListener('change', (e) => {
  const files = Array.from(e.target.files || []).slice(0, 4);
  state.videoImages = [];
  if (files.length === 0) {
    drawVideoFrame(0);
    return;
  }
  let loaded = 0;
  files.forEach((file) => {
    const img = new Image();
    img.onload = () => {
      state.videoImages.push(img);
      loaded += 1;
      if (loaded === files.length) {
        drawVideoFrame(0);
        showToast(`${loaded} photo(s) added to Reel Video!`);
      }
    };
    img.src = URL.createObjectURL(file);
  });
});

function createUpbeatAudioTrack(durationSec) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();
  const notes = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63]; // upbeat C-major arpeggio
  const step = 0.35;
  const now = audioCtx.currentTime;

  for (let t = 0; t < durationSec; t += step) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = notes[Math.floor(t / step) % notes.length];

    gain.gain.setValueAtTime(0.001, now + t);
    gain.gain.exponentialRampToValueAtTime(0.08, now + t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + t + step * 0.9);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(now + t);
    osc.stop(now + t + step);
  }

  return { audioCtx, stream: dest.stream };
}

document.getElementById('exportVideoBtn').addEventListener('click', async () => {
  if (state.isExportingVideo) return;

  stopVideoPreview();
  state.isExportingVideo = true;

  const exportBtn = document.getElementById('exportVideoBtn');
  const statusEl = document.getElementById('videoRenderStatus');
  exportBtn.disabled = true;
  statusEl.hidden = false;
  statusEl.textContent = 'Preparing 4 HD 9:16 scenes & generating AI voiceover...';

  const secPerScene = Number(document.getElementById('vSceneSec').value) || 3;
  const scenes = getVideoScenes();
  const canvas = document.getElementById('videoCanvas');

  try {
    // Capture 4 crisp 720x1280 PNG scene frames cleanly
    const sceneImages = [];
    for (let i = 0; i < scenes.length; i += 1) {
      drawVideoFrame(i * secPerScene + Math.min(0.6, secPerScene * 0.3));
      sceneImages.push(canvas.toDataURL('image/png'));
    }
    drawVideoFrame(0.35);

    const { lang, name } = getSelectedVoiceConfig();
    const includeVoice = document.getElementById('vVoiceover').checked;
    const includeMusic = document.getElementById('vMusic').checked;
    const voiceRate = Number(document.getElementById('vVoiceRate').value) || 1;

    statusEl.textContent = `Rendering HD .MP4 with FFmpeg (${includeVoice ? `Voice: ${name}` : 'Music Only'})...`;

    const res = await fetch('/api/render-video', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sceneImages,
        sceneTexts: scenes.map((s) => s.headline),
        secPerScene,
        includeVoice,
        voiceName: name,
        voiceLang: lang,
        voiceRate,
        includeMusic,
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Server MP4 render failed');
    }

    const durHeader = res.headers.get('X-Render-Duration') || String(secPerScene * 4);
    const voiceHeader = res.headers.get('X-Voice-Used') || 'none';
    const mp4Blob = await res.blob();
    const url = URL.createObjectURL(mp4Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vyapar-reel-${Date.now()}.mp4`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);

    showToast(`HD .MP4 downloaded (${durHeader}s • Voice: ${voiceHeader})!`);
  } catch (err) {
    showToast(`MP4 Error: ${err.message}`);
  } finally {
    state.isExportingVideo = false;
    exportBtn.disabled = false;
    statusEl.hidden = true;
  }
});

// ==================== WHATSAPP COPY GENERATOR ====================
document.getElementById('waForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!(await consumeCredit())) return;

  const submitBtn = document.getElementById('waSubmitBtn');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Generating Copy...';

  const payload = Object.fromEntries(new FormData(e.target).entries());

  try {
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'whatsapp', payload, apiKey: state.apiKey }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to generate');

    renderWaResult(data);
    saveToHistory({
      type: 'whatsapp',
      brandName: payload.businessName,
      title: `${payload.businessName} — ${payload.productName}`,
      input: payload,
      output: data,
    });
    showToast('WhatsApp copy ready & saved to History!');
  } catch (err) {
    showToast(err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = '💬 Generate WhatsApp Sales Copy';
  }
});

function renderWaResult(data) {
  const container = document.getElementById('waResultBody');
  container.className = 'result-stack';
  state.lastWaBroadcast = data.broadcast || '';
  document.getElementById('copyWaBtn').disabled = false;
  document.getElementById('shareWaDirectBtn').disabled = false;

  const followUpHtml = (data.followUps || [])
    .map(
      (msg, idx) => `
      <div class="scene-item">
        <div class="scene-time">Follow-up #${idx + 1}</div>
        <div class="scene-line">${escapeHtml(msg)}</div>
      </div>`
    )
    .join('');

  container.innerHTML = `
    <div class="result-block">
      <div class="result-block-head">
        <span>📣 WhatsApp Broadcast Message</span>
        <button class="copy-mini" type="button" id="copyBroadcastMini">Copy</button>
      </div>
      <div class="pre-wrap">${escapeHtml(data.broadcast)}</div>
    </div>
    <div class="result-block">
      <div class="result-block-head">
        <span>🛍️ Catalog Description</span>
        <button class="copy-mini" type="button" id="copyCatalogMini">Copy</button>
      </div>
      <div class="pre-wrap">${escapeHtml(data.catalogDesc)}</div>
    </div>
    <div class="result-block">
      <div class="result-block-head"><span>🔁 3 Quick Follow-Up Replies</span></div>
      ${followUpHtml}
    </div>
  `;

  document.getElementById('copyBroadcastMini')?.addEventListener('click', () => copyText(data.broadcast, 'Broadcast copied!'));
  document.getElementById('copyCatalogMini')?.addEventListener('click', () => copyText(data.catalogDesc, 'Catalog copy copied!'));
}

document.getElementById('copyWaBtn').addEventListener('click', () => {
  if (state.lastWaBroadcast) copyText(state.lastWaBroadcast, 'Broadcast copied!');
});

document.getElementById('shareWaDirectBtn').addEventListener('click', () => {
  if (!state.lastWaBroadcast) return;
  const waUrl = `https://wa.me/?text=${encodeURIComponent(state.lastWaBroadcast)}`;
  window.open(waUrl, '_blank', 'noopener,noreferrer');
});

// ==================== POSTER CANVAS ENGINE & STICKERS ====================
function drawStickerBadge(ctx, stickerType, cx, cy) {
  if (!stickerType || stickerType === 'none') return;
  ctx.save();
  ctx.translate(cx, cy);

  if (stickerType === 'sale') {
    ctx.rotate(-0.14);
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 4;
    ctx.beginPath();
    const spikes = 14;
    for (let i = 0; i < spikes * 2; i += 1) {
      const r = i % 2 === 0 ? 78 : 60;
      const a = (i * Math.PI) / spikes;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = '900 26px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('HOT', 0, -4);
    ctx.fillText('DEAL', 0, 26);
  } else if (stickerType === 'diya') {
    ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '56px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('🪔', 0, 12);
    ctx.fillStyle = '#fde68a';
    ctx.font = '800 18px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('FESTIVE', 0, 46);
  } else if (stickerType === 'fivestar') {
    ctx.fillStyle = '#111827';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, -90, -42, 180, 84, 20);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('★★★★★', 0, -2);
    ctx.fillStyle = '#fff';
    ctx.font = '700 20px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('TOP RATED', 0, 28);
  } else if (stickerType === 'verified') {
    ctx.fillStyle = '#065f46';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, -88, -40, 176, 80, 40);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ecfdf5';
    ctx.textAlign = 'center';
    ctx.font = '800 24px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('✓ VERIFIED', 0, -2);
    ctx.font = '600 18px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('TRUSTED SHOP', 0, 24);
  } else if (stickerType === 'launch') {
    ctx.rotate(0.12);
    ctx.fillStyle = '#7c3aed';
    ctx.strokeStyle = '#ddd6fe';
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, -85, -42, 170, 84, 24);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = '800 24px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('🎉 NEW', 0, -2);
    ctx.font = '700 20px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('LAUNCH', 0, 26);
  }
  ctx.restore();
}
function renderPoster() {
  const canvas = document.getElementById('posterCanvas');
  const format = document.getElementById('pFormat').value;
  const width = 1080;
  const height = format === 'story' ? 1920 : 1080;
  canvas.width = width;
  canvas.height = height;
  document.getElementById('posterDimLabel').textContent = `${width} × ${height} px`;

  const ctx = canvas.getContext('2d');
  const theme = POSTER_THEMES[document.getElementById('pTheme').value] || POSTER_THEMES.royal;
  const brand = document.getElementById('pBrand').value.trim() || 'Your Brand';
  const badge = document.getElementById('pBadge').value.trim() || 'SPECIAL OFFER';
  const headline = document.getElementById('pHeadline').value.trim() || 'Mega Festive Sale!';
  const subtext = document.getElementById('pSubtext').value.trim() || 'Limited time offer available now';
  const phone = document.getElementById('pPhone').value.trim();
  const address = document.getElementById('pAddress').value.trim();
  const showWatermark = document.getElementById('pWatermark').checked && !state.isPro;

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.bg1);
  grad.addColorStop(1, theme.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.strokeStyle = theme.accent;
  ctx.globalAlpha = 0.14;
  ctx.lineWidth = 3;
  for (let r = 180; r <= 680; r += 90) {
    ctx.beginPath();
    ctx.arc(width / 2, height * 0.42, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 6;
  drawRoundedRect(ctx, 44, 44, width - 88, height - 88, 36);
  ctx.stroke();

  const centerYOffset = format === 'story' ? 240 : 0;

  if (state.posterLogoImg) {
    const logoSize = 96;
    const lx = width / 2 - logoSize / 2;
    const ly = 72 + centerYOffset * 0.25;
    ctx.save();
    drawRoundedRect(ctx, lx, ly, logoSize, logoSize, 20);
    ctx.clip();
    drawImageCover(ctx, state.posterLogoImg, lx, ly, logoSize, logoSize, 1);
    ctx.restore();
  }

  const brandPillY = state.posterLogoImg ? 186 + centerYOffset * 0.35 : 110 + centerYOffset * 0.4;
  ctx.fillStyle = theme.card;
  drawRoundedRect(ctx, 140, brandPillY, width - 280, 76, 38);
  ctx.fill();
  ctx.fillStyle = theme.text;
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(brand.toUpperCase(), width / 2, brandPillY + 50);

  const badgeY = brandPillY + 120;
  ctx.fillStyle = theme.accent;
  drawRoundedRect(ctx, width / 2 - 230, badgeY, 460, 104, 52);
  ctx.fill();
  ctx.fillStyle = theme.accentText;
  ctx.font = '900 46px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(badge.toUpperCase(), width / 2, badgeY + 68);

  ctx.fillStyle = theme.text;
  ctx.font = '800 74px -apple-system, BlinkMacSystemFont, sans-serif';
  const nextY = wrapCanvasText(ctx, headline, width / 2, badgeY + 205, width - 180, 90);

  ctx.fillStyle = theme.muted;
  ctx.font = '500 38px -apple-system, BlinkMacSystemFont, sans-serif';
  wrapCanvasText(ctx, subtext, width / 2, nextY + 24, width - 210, 52);

  const footerY = height - 250;
  ctx.fillStyle = theme.card;
  drawRoundedRect(ctx, 90, footerY, width - 180, 140, 26);
  ctx.fill();

  ctx.fillStyle = theme.accent;
  ctx.font = 'bold 34px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(phone ? `📲 Order / Book on WhatsApp: ${phone}` : '📲 DM Us to Order Now', width / 2, footerY + 62);

  ctx.fillStyle = theme.text;
  ctx.font = '500 28px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(address || 'Limited Time Offer • T&C Apply', width / 2, footerY + 108);

  if (showWatermark) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '600 22px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('Made with VyaparStudio AI (Free Demo)', width / 2, height - 62);
  }

  const stickerType = document.getElementById('pSticker')?.value || 'none';
  drawStickerBadge(ctx, stickerType, width - 160, 155 + centerYOffset * 0.3);
}

document.getElementById('pLogo').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) {
    state.posterLogoImg = null;
    renderPoster();
    return;
  }
  const img = new Image();
  img.onload = () => {
    state.posterLogoImg = img;
    renderPoster();
    showToast('Logo added to poster!');
  };
  img.src = URL.createObjectURL(file);
});

document.querySelectorAll('#posterForm input[type="text"], #posterForm input[type="checkbox"], #posterForm select').forEach((el) => {
  el.addEventListener('input', renderPoster);
  el.addEventListener('change', renderPoster);
});

document.querySelectorAll('#posterPresets .chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('#posterPresets .chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    const p = POSTER_PRESETS[chip.dataset.preset];
    if (!p) return;
    document.getElementById('pBrand').value = p.brand;
    document.getElementById('pBadge').value = p.badge;
    document.getElementById('pHeadline').value = p.headline;
    document.getElementById('pSubtext').value = p.subtext;
    document.getElementById('pTheme').value = p.theme;
    renderPoster();
  });
});

document.getElementById('downloadPosterBtn').addEventListener('click', () => {
  renderPoster();
  const canvas = document.getElementById('posterCanvas');
  const link = document.createElement('a');
  link.download = 'vyapar-studio-poster.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
  showToast('HD PNG Poster downloaded!');
});

document.getElementById('sharePosterBtn').addEventListener('click', async () => {
  renderPoster();
  const canvas = document.getElementById('posterCanvas');
  const brand = document.getElementById('pBrand').value.trim() || 'Our Store';
  const headline = document.getElementById('pHeadline').value.trim() || 'Special Offer';
  const phone = document.getElementById('pPhone').value.trim();
  const shareText = `✨ *${brand}* — ${headline}${phone ? `\n📲 Order on WhatsApp: ${phone}` : ''}`;

  try {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const file = new File([blob], 'vyapar-poster.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: brand, text: shareText });
      showToast('Shared successfully!');
      return;
    }
  } catch {
    // Fallback to download + WhatsApp web link below
  }

  const link = document.createElement('a');
  link.download = 'vyapar-studio-poster.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
  window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer');
  showToast('Poster downloaded! WhatsApp par attach karke bhejein.');
});

// ==================== BRAND KIT & SAVED HISTORY ====================
function getActiveBrand() {
  return state.brandKits.find((b) => b.id === state.activeBrandId) || state.brandKits[0] || null;
}

function renderBrandSelector() {
  const select = document.getElementById('brandSelect');
  select.innerHTML = state.brandKits
    .map((b) => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.brandName)} (${escapeHtml(b.city || 'India')})</option>`)
    .join('');
  if (state.activeBrandId) {
    select.value = state.activeBrandId;
  }
}

function applyActiveBrandToStudio() {
  const kit = getActiveBrand();
  if (!kit) return;

  // Tab 1: Reels Script
  document.getElementById('rBrand').value = kit.brandName || '';
  document.getElementById('rCity').value = kit.city || '';
  document.getElementById('rCategory').value = kit.category || 'creator';
  document.getElementById('rLanguage').value = kit.language || 'Hinglish';
  if (kit.defaultOffer) document.getElementById('rOffer').value = kit.defaultOffer;

  // Tab 2: Reel Video Maker
  document.getElementById('vBrand').value = kit.brandName || '';
  document.getElementById('vTheme').value = kit.theme || 'royal';
  const contactParts = [kit.phone, kit.city].filter(Boolean);
  if (contactParts.length) document.getElementById('vContact').value = contactParts.join(' • ');

  // Tab 3: Poster Maker
  document.getElementById('pBrand').value = kit.brandName || '';
  if (kit.phone) document.getElementById('pPhone').value = kit.phone;
  if (kit.address) document.getElementById('pAddress').value = kit.address;
  if (kit.theme) document.getElementById('pTheme').value = kit.theme;

  // Tab 4: WhatsApp Copy
  document.getElementById('wBrand').value = kit.brandName || '';

  // Tab 7: 3D Shop View
  document.getElementById('s3dBrand').value = kit.brandName || '';
  if (kit.defaultOffer) document.getElementById('s3dOffer').value = kit.defaultOffer;
  if (kit.address) document.getElementById('s3dAddress').value = kit.address;
  if (kit.phone) document.getElementById('s3dPhone').value = kit.phone;
  render3dShowcase();

  // Brand Logo onto Poster Canvas
  if (kit.logoDataUrl) {
    const img = new Image();
    img.onload = () => {
      state.posterLogoImg = img;
      renderPoster();
    };
    img.src = kit.logoDataUrl;
  } else {
    state.posterLogoImg = null;
    renderPoster();
  }

  if (!state.isPlayingPreview) {
    drawVideoFrame(0.35);
  }
}

async function loadBrandKits(applyToForms = true) {
  try {
    const res = await fetch('/api/brand-kit');
    const data = await res.json();
    state.brandKits = data.brandKits || [];
    state.activeBrandId = data.activeBrandId || '';
    renderBrandSelector();
    if (applyToForms) applyActiveBrandToStudio();
  } catch {
    // Ignore offline edge case
  }
}

function openBrandModal(isNew = false) {
  const modal = document.getElementById('brandModal');
  const kit = isNew ? null : getActiveBrand();
  document.getElementById('brandModalTitle').textContent = isNew ? 'Create New Brand Kit' : 'Edit Saved Brand Kit';
  document.getElementById('bkId').value = kit?.id || '';
  document.getElementById('bkName').value = kit?.brandName || '';
  document.getElementById('bkCategory').value = kit?.category || 'salon';
  document.getElementById('bkCity').value = kit?.city || '';
  document.getElementById('bkPhone').value = kit?.phone || '';
  document.getElementById('bkAddress').value = kit?.address || '';
  document.getElementById('bkLanguage').value = kit?.language || 'Hinglish';
  document.getElementById('bkTheme').value = kit?.theme || 'royal';
  document.getElementById('bkOffer').value = kit?.defaultOffer || '';
  document.getElementById('bkLogoFile').value = '';
  document.getElementById('bkDeleteBtn').hidden = isNew || state.brandKits.length <= 1;

  state.editingLogoDataUrl = kit?.logoDataUrl || '';
  const previewWrap = document.getElementById('bkLogoPreviewWrap');
  if (state.editingLogoDataUrl) {
    document.getElementById('bkLogoPreview').src = state.editingLogoDataUrl;
    previewWrap.hidden = false;
  } else {
    previewWrap.hidden = true;
  }
  modal.showModal();
}

document.getElementById('brandSelect').addEventListener('change', async (e) => {
  const id = e.target.value;
  try {
    const res = await fetch('/api/brand-kit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'activate', id }),
    });
    const data = await res.json();
    state.brandKits = data.brandKits || state.brandKits;
    state.activeBrandId = data.activeBrandId || id;
    applyActiveBrandToStudio();
    showToast(`Switched to ${getActiveBrand()?.brandName || 'Brand Kit'}!`);
  } catch {
    showToast('Brand switch failed');
  }
});

document.getElementById('editBrandBtn').addEventListener('click', () => openBrandModal(false));
document.getElementById('newBrandBtn').addEventListener('click', () => openBrandModal(true));

document.getElementById('bkLogoFile').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    // Resize logo via offscreen canvas so base64 stays compact
    const img = new Image();
    img.onload = () => {
      const size = 256;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d');
      drawImageCover(ctx, img, 0, 0, size, size, 1);
      state.editingLogoDataUrl = c.toDataURL('image/png');
      document.getElementById('bkLogoPreview').src = state.editingLogoDataUrl;
      document.getElementById('bkLogoPreviewWrap').hidden = false;
    };
    img.src = String(reader.result);
  };
  reader.readAsDataURL(file);
});

document.getElementById('bkClearLogoBtn').addEventListener('click', () => {
  state.editingLogoDataUrl = '';
  document.getElementById('bkLogoPreviewWrap').hidden = true;
  document.getElementById('bkLogoFile').value = '';
});

document.getElementById('brandKitForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    id: document.getElementById('bkId').value.trim(),
    brandName: document.getElementById('bkName').value.trim(),
    category: document.getElementById('bkCategory').value,
    city: document.getElementById('bkCity').value.trim(),
    phone: document.getElementById('bkPhone').value.trim(),
    address: document.getElementById('bkAddress').value.trim(),
    language: document.getElementById('bkLanguage').value,
    theme: document.getElementById('bkTheme').value,
    defaultOffer: document.getElementById('bkOffer').value.trim(),
    logoDataUrl: state.editingLogoDataUrl,
  };

  try {
    const res = await fetch('/api/brand-kit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save Brand Kit');

    state.brandKits = data.brandKits || [];
    state.activeBrandId = data.activeBrandId || '';
    renderBrandSelector();
    applyActiveBrandToStudio();
    document.getElementById('brandModal').close();
    showToast('Brand Kit saved & applied to all tools!');
  } catch (err) {
    showToast(err.message);
  }
});

document.getElementById('bkDeleteBtn').addEventListener('click', async () => {
  const id = document.getElementById('bkId').value.trim();
  if (!id) return;
  try {
    const res = await fetch(`/api/brand-kit?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Delete failed');
    state.brandKits = data.brandKits || [];
    state.activeBrandId = data.activeBrandId || '';
    renderBrandSelector();
    applyActiveBrandToStudio();
    document.getElementById('brandModal').close();
    showToast('Brand Kit deleted');
  } catch (err) {
    showToast(err.message);
  }
});

function updateHistoryBadge() {
  document.getElementById('historyCount').textContent = String(state.historyItems.length);
}

async function loadHistory() {
  try {
    const res = await fetch('/api/history');
    const data = await res.json();
    state.historyItems = data.items || [];
    updateHistoryBadge();
  } catch {
    state.historyItems = [];
  }
}

async function saveToHistory(entry) {
  try {
    const res = await fetch('/api/history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
    const data = await res.json();
    if (res.ok && data.items) {
      state.historyItems = data.items;
      updateHistoryBadge();
    }
  } catch {
    // Non-blocking
  }
}

function renderHistoryModal() {
  const listEl = document.getElementById('historyList');
  if (state.historyItems.length === 0) {
    listEl.innerHTML = `<div class="empty-state"><p>Abhi tak koi saved item nahi hai. Koi bhi Reel Script ya WhatsApp Copy generate karein!</p></div>`;
    return;
  }

  listEl.innerHTML = state.historyItems
    .map((item) => {
      const dateStr = new Date(item.createdAt).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
      const icon = item.type === 'whatsapp' ? '💬 WhatsApp Copy' : '🎬 Reel Script';
      return `
        <div class="history-item">
          <div>
            <div class="history-meta">${icon} • ${escapeHtml(dateStr)}</div>
            <div class="history-title">${escapeHtml(item.title)}</div>
          </div>
          <div class="btn-inline">
            <button type="button" class="copy-mini" data-load-history="${escapeHtml(item.id)}">Load</button>
            <button type="button" class="copy-mini" data-del-history="${escapeHtml(item.id)}">✕</button>
          </div>
        </div>
      `;
    })
    .join('');

  listEl.querySelectorAll('[data-load-history]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = state.historyItems.find((x) => x.id === btn.dataset.loadHistory);
      if (!found) return;
      if (found.type === 'whatsapp') {
        renderWaResult(found.output);
        switchTab('whatsapp');
      } else {
        state.lastReelData = found.output;
        state.lastReelInput = found.input;
        renderReelResult(found.output);
        switchTab('reels');
      }
      document.getElementById('historyModal').close();
      showToast('Saved item loaded!');
    });
  });

  listEl.querySelectorAll('[data-del-history]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.delHistory;
      const res = await fetch(`/api/history?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        state.historyItems = data.items || [];
        updateHistoryBadge();
        renderHistoryModal();
      }
    });
  });
}

document.getElementById('historyBtn').addEventListener('click', async () => {
  await loadHistory();
  renderHistoryModal();
  document.getElementById('historyModal').showModal();
});

// ==================== TELEPROMPTER & 30-DAY CALENDAR ====================
function openTeleprompterWithText(scriptLines) {
  const modal = document.getElementById('teleprompterModal');
  const viewport = document.getElementById('tpViewport');
  const textEl = document.getElementById('tpText');
  textEl.textContent = scriptLines;
  viewport.scrollTop = 0;
  stopTpScroll();
  modal.showModal();
}

function stopTpScroll() {
  if (state.tpScrollId) {
    cancelAnimationFrame(state.tpScrollId);
    state.tpScrollId = null;
  }
  document.getElementById('tpPlayBtn').textContent = '▶️ Auto-Scroll';
}

function startTpScroll() {
  stopTpScroll();
  const viewport = document.getElementById('tpViewport');
  document.getElementById('tpPlayBtn').textContent = '⏸️ Pause Scroll';
  let last = performance.now();

  function step(now) {
    const dt = (now - last) / 1000;
    last = now;
    const speed = Number(document.getElementById('tpSpeed').value) || 3;
    viewport.scrollTop += speed * 26 * dt;
    if (viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 4) {
      stopTpScroll();
      return;
    }
    state.tpScrollId = requestAnimationFrame(step);
  }
  state.tpScrollId = requestAnimationFrame(step);
}

document.getElementById('openTeleprompterBtn').addEventListener('click', () => {
  if (!state.lastReelData) return;
  const lines = [
    state.lastReelData.hook,
    ...(state.lastReelData.scenes || []).slice(1).map((s) => s.line),
  ].join('\n\n');
  openTeleprompterWithText(lines);
});

document.getElementById('videoTeleprompterBtn').addEventListener('click', () => {
  const lines = getVideoScenes().map((s) => `${s.label}\n${s.headline}`).join('\n\n');
  openTeleprompterWithText(lines);
});

document.getElementById('tpPlayBtn').addEventListener('click', () => {
  if (state.tpScrollId) stopTpScroll();
  else startTpScroll();
});

document.getElementById('tpResetBtn').addEventListener('click', () => {
  stopTpScroll();
  document.getElementById('tpViewport').scrollTop = 0;
});

document.getElementById('tpFontSize').addEventListener('input', (e) => {
  document.getElementById('tpText').style.fontSize = `${e.target.value}px`;
});

document.getElementById('tpMirror').addEventListener('change', (e) => {
  document.getElementById('tpText').classList.toggle('mirrored', e.target.checked);
});

function stopTpCamera() {
  if (state.tpCameraStream) {
    state.tpCameraStream.getTracks().forEach((t) => t.stop());
    state.tpCameraStream = null;
  }
  const vid = document.getElementById('tpVideo');
  vid.srcObject = null;
  vid.hidden = true;
  document.getElementById('tpCamBtn').textContent = '📷 Camera Preview';
}

document.getElementById('tpCamBtn').addEventListener('click', async () => {
  if (state.tpCameraStream) {
    stopTpCamera();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    showToast('Camera preview is browser mein supported nahi hai.');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    state.tpCameraStream = stream;
    const vid = document.getElementById('tpVideo');
    vid.srcObject = stream;
    vid.hidden = false;
    document.getElementById('tpCamBtn').textContent = '🛑 Stop Camera';
  } catch {
    showToast('Camera permission denied or unavailable.');
  }
});

document.getElementById('teleprompterModal').addEventListener('close', () => {
  stopTpScroll();
  stopTpCamera();
});

// 30-Day Festival & Growth Calendar
function renderCalendarGrid() {
  const grid = document.getElementById('calendarGrid');
  const filtered = state.calendarDays.filter((d) =>
    state.calendarFilter === 'all' ? true : d.format === state.calendarFilter
  );

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="empty-state full-span"><p>Koi items nahi mile. <strong>Generate 30-Day Plan</strong> click karein.</p></div>`;
    return;
  }

  const formatLabels = {
    reel: { text: '🎬 Reel', cls: 'cal-reel', action: 'Make Reel Script →' },
    poster: { text: '🎨 Poster', cls: 'cal-poster', action: 'Open Poster Maker →' },
    whatsapp: { text: '💬 WhatsApp', cls: 'cal-whatsapp', action: 'Write WhatsApp Copy →' },
  };

  grid.innerHTML = filtered
    .map((item) => {
      const f = formatLabels[item.format] || formatLabels.reel;
      return `
        <div class="cal-card">
          <div>
            <div class="cal-top">
              <span class="cal-date">Day ${item.day} • ${escapeHtml(item.dateLabel)}</span>
              <span class="cal-format ${f.cls}">${f.text}</span>
            </div>
            <div class="cal-title">${escapeHtml(item.topic)}</div>
            <div class="cal-hook">${escapeHtml(item.hook)}</div>
          </div>
          <button type="button" class="ghost-btn full-w" data-cal-launch="${item.day}">${f.action}</button>
        </div>
      `;
    })
    .join('');

  grid.querySelectorAll('[data-cal-launch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dayNum = Number(btn.dataset.calLaunch);
      const item = state.calendarDays.find((x) => x.day === dayNum);
      if (!item) return;

      if (item.format === 'poster') {
        document.getElementById('pHeadline').value = item.topic;
        document.getElementById('pBadge').value = item.offer.slice(0, 18).toUpperCase();
        document.getElementById('pSubtext').value = item.hook.replace(/^"|"$/g, '');
        switchTab('poster');
        showToast(`Day ${item.day} loaded into Poster Maker!`);
      } else if (item.format === 'whatsapp') {
        document.querySelector('#waForm [name="productName"]').value = item.topic;
        document.querySelector('#waForm [name="benefit"]').value = item.offer;
        switchTab('whatsapp');
        showToast(`Day ${item.day} loaded into WhatsApp Copy!`);
      } else {
        document.getElementById('rOffer').value = `${item.topic} (${item.offer})`;
        switchTab('reels');
        showToast(`Day ${item.day} loaded into Reels Script!`);
      }
    });
  });
}

document.getElementById('calendarFilters').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-cal-filter]');
  if (!chip) return;
  document.querySelectorAll('#calendarFilters .chip').forEach((c) => c.classList.remove('active'));
  chip.classList.add('active');
  state.calendarFilter = chip.dataset.calFilter;
  if (state.calendarDays.length > 0) renderCalendarGrid();
});

document.getElementById('generateCalendarBtn').addEventListener('click', async () => {
  const btn = document.getElementById('generateCalendarBtn');
  btn.disabled = true;
  btn.textContent = 'Generating 30-Day Plan...';

  const kit = getActiveBrand();
  const payload = {
    businessName: kit?.brandName || document.getElementById('rBrand').value,
    category: kit?.category || document.getElementById('rCategory').value,
    city: kit?.city || document.getElementById('rCity').value,
    language: kit?.language || document.getElementById('rLanguage').value,
    offer: kit?.defaultOffer || document.getElementById('rOffer').value,
  };

  try {
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'calendar', payload, apiKey: state.apiKey }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to generate calendar');

    state.calendarDays = data.days || [];
    renderCalendarGrid();
    showToast('30-Day Content Calendar ready!');
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = '⚡ Generate 30-Day Plan';
  }
});

// ==================== AUTH, BILLING & INIT ====================
function openPricingModal() {
  document.getElementById('plansStep').hidden = false;
  document.getElementById('checkoutStep').hidden = true;
  document.getElementById('pricingModal').showModal();
}

function renderAuthModal() {
  const guestView = document.getElementById('authGuestView');
  const userView = document.getElementById('authUserView');

  if (state.user) {
    guestView.hidden = true;
    userView.hidden = false;
    document.getElementById('acctName').textContent = state.user.name;
    document.getElementById('acctId').textContent = state.user.identifier;
    document.getElementById('acctPlanBadge').textContent = state.user.plan.toUpperCase();
    document.getElementById('acctCredits').textContent =
      state.user.plan === 'pro' ? '∞ Unlimited Credits' : `${state.user.credits} Credits`;
    document.getElementById('acctRefCode').textContent = state.user.referralCode || 'VYAPAR-DEMO';
    document.getElementById('acctRefCount').textContent = `${state.user.referralCount || 0} Referrals`;

    const ordersList = document.getElementById('acctOrdersList');
    if (state.orders.length === 0) {
      ordersList.innerHTML = `<div class="empty-state" style="min-height: 90px;"><p>Abhi tak koi payment invoice nahi hai.</p></div>`;
    } else {
      ordersList.innerHTML = state.orders
        .map(
          (o) => `
          <div class="history-item">
            <div>
              <div class="history-meta">${escapeHtml(o.orderId)} • ${escapeHtml(o.paymentMethod || 'UPI')}</div>
              <div class="history-title">${escapeHtml(o.planName)} — ₹${o.amountInr} (${escapeHtml(o.status.toUpperCase())})</div>
            </div>
            <span class="badge badge-demo">PAID</span>
          </div>`
        )
        .join('');
    }
  } else {
    guestView.hidden = false;
    userView.hidden = true;
    const isReg = state.authMode === 'register';
    document.getElementById('authTabLogin').classList.toggle('active', !isReg);
    document.getElementById('authTabRegister').classList.toggle('active', isReg);
    document.getElementById('authNameWrap').hidden = !isReg;
    document.getElementById('authReferralWrap').hidden = !isReg;
    document.getElementById('authSubmitBtn').textContent = isReg ? 'Create Account (10+ Free Credits)' : 'Sign In';
  }
}

async function fetchSession() {
  try {
    const res = await fetch('/api/auth/me');
    const data = await res.json();
    state.user = data.user || null;
    state.orders = data.orders || [];
  } catch {
    state.user = null;
  }
  if (state.user && (state.user.plan === 'pro' || state.user.plan === 'starter')) {
    document.getElementById('pWatermark').checked = false;
  }
  updateTopbar();
}

document.getElementById('creditsBtn').addEventListener('click', openPricingModal);
document.getElementById('accountBtn').addEventListener('click', () => {
  renderAuthModal();
  document.getElementById('authModal').showModal();
});
document.getElementById('acctUpgradeBtn').addEventListener('click', () => {
  document.getElementById('authModal').close();
  openPricingModal();
});

document.getElementById('authTabLogin').addEventListener('click', () => {
  state.authMode = 'login';
  renderAuthModal();
});
document.getElementById('authTabRegister').addEventListener('click', () => {
  state.authMode = 'register';
  renderAuthModal();
});

document.getElementById('authDemoFillBtn').addEventListener('click', () => {
  state.authMode = 'register';
  renderAuthModal();
  document.getElementById('authName').value = 'Rahul Sharma';
  document.getElementById('authIdentifier').value = `rahul${Math.floor(100 + Math.random() * 900)}@vyapar.in`;
  document.getElementById('authPassword').value = '123456';
  showToast('Demo account details filled — Create Account click karein!');
});

document.getElementById('authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const isReg = state.authMode === 'register';
  const endpoint = isReg ? '/api/auth/register' : '/api/auth/login';
  const payload = {
    name: document.getElementById('authName').value.trim(),
    identifier: document.getElementById('authIdentifier').value.trim(),
    password: document.getElementById('authPassword').value,
    referralCode: document.getElementById('authReferral').value.trim(),
  };

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Authentication failed');

    state.user = data.user;
    state.orders = data.orders || [];
    await Promise.all([loadBrandKits(true), loadHistory(), loadScheduledPosts()]);
    updateTopbar();
    renderAuthModal();
    if (isReg) {
      showToast(
        data.referralApplied
          ? `Account created! Referral bonus applied — 20 Free Credits added 🎉`
          : 'Account created! 10 Free Credits added.'
      );
    } else {
      showToast(`Welcome back, ${state.user.name}!`);
    }
  } catch (err) {
    showToast(err.message);
  }
});

document.getElementById('logoutBtn').addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST' });
  state.user = null;
  state.orders = [];
  await Promise.all([loadBrandKits(true), loadHistory(), loadScheduledPosts()]);
  updateTopbar();
  renderAuthModal();
  showToast('Logged out');
});

function loadRazorpayScript() {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });
}

document.querySelectorAll('[data-buy-plan]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const planId = btn.dataset.buyPlan;
    if (!state.user) {
      document.getElementById('pricingModal').close();
      state.authMode = 'register';
      renderAuthModal();
      document.getElementById('authModal').showModal();
      showToast('Checkout se pehle apna Free Account banayein (10 sec)');
      return;
    }

    try {
      const res = await fetch('/api/billing/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order creation failed');

      if (data.order.gatewayMode === 'live-razorpay' && data.razorpayKeyId) {
        const loaded = await loadRazorpayScript();
        if (loaded && window.Razorpay) {
          document.getElementById('pricingModal').close();
          const rzp = new window.Razorpay({
            key: data.razorpayKeyId,
            amount: data.order.amountInr * 100,
            currency: 'INR',
            name: 'VyaparStudio AI',
            description: data.order.planName,
            order_id: data.order.orderId,
            prefill: { name: state.user.name },
            theme: { color: '#ff8a2b' },
            handler: async (response) => {
              const verRes = await fetch('/api/billing/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  orderId: response.razorpay_order_id,
                  paymentId: response.razorpay_payment_id,
                  signature: response.razorpay_signature,
                  paymentMethod: 'Razorpay Live',
                }),
              });
              const verData = await verRes.json();
              if (verRes.ok) {
                state.user = verData.user;
                state.orders = verData.orders || [];
                if (state.user.plan === 'pro' || state.user.plan === 'starter') {
                  document.getElementById('pWatermark').checked = false;
                }
                updateTopbar();
                renderPoster();
                drawVideoFrame(0.35);
                showToast(`Payment Success! ${data.order.planName} activated 🎉`);
              } else {
                showToast(verData.error || 'Verification failed');
              }
            },
          });
          rzp.open();
          return;
        }
      }

      state.pendingOrder = data.order;
      document.getElementById('coPlanName').textContent = data.order.planName;
      document.getElementById('coOrderId').textContent = `Order ID: ${data.order.orderId}`;
      document.getElementById('coAmount').textContent = `₹${data.order.amountInr}`;
      document.getElementById('coPayNowBtn').textContent = `🔒 Pay ₹${data.order.amountInr} Now`;

      document.getElementById('plansStep').hidden = true;
      document.getElementById('checkoutStep').hidden = false;
    } catch (err) {
      showToast(err.message);
    }
  });
});

document.getElementById('upiMethods').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-pay-method]');
  if (!chip) return;
  document.querySelectorAll('#upiMethods .chip').forEach((c) => c.classList.remove('active'));
  chip.classList.add('active');
  state.selectedPayMethod = chip.dataset.payMethod;
});

document.getElementById('coBackBtn').addEventListener('click', () => {
  document.getElementById('checkoutStep').hidden = true;
  document.getElementById('plansStep').hidden = false;
});

document.getElementById('coPayNowBtn').addEventListener('click', async () => {
  if (!state.pendingOrder) return;
  const btn = document.getElementById('coPayNowBtn');
  btn.disabled = true;
  btn.textContent = 'Verifying Payment...';

  try {
    const res = await fetch('/api/billing/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: state.pendingOrder.orderId,
        paymentMethod: state.selectedPayMethod,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Payment verification failed');

    state.user = data.user;
    state.orders = data.orders || [];
    if (state.user.plan === 'pro' || state.user.plan === 'starter') {
      document.getElementById('pWatermark').checked = false;
    }
    updateTopbar();
    renderPoster();
    drawVideoFrame(0.35);
    document.getElementById('pricingModal').close();
    showToast(`Payment Success! ${data.order.planName} activated 🎉`);
  } catch (err) {
    showToast(err.message);
  } finally {
    btn.disabled = false;
  }
});

document.getElementById('copyRefLinkBtn').addEventListener('click', () => {
  if (!state.user?.referralCode) return;
  const link = `${window.location.origin}/?ref=${encodeURIComponent(state.user.referralCode)}`;
  copyText(link, 'Referral invite link copied!');
});

document.getElementById('shareRefWaBtn').addEventListener('click', () => {
  if (!state.user?.referralCode) return;
  const link = `${window.location.origin}/?ref=${encodeURIComponent(state.user.referralCode)}`;
  const msg = `⚡ Apne business ke liye 30 sec mein Hinglish Reels, Posters & WhatsApp Copy banayein! Mere link se join karein aur +10 Extra Free Credits paayein (Code: ${state.user.referralCode}): ${link}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
});

document.getElementById('settingsBtn').addEventListener('click', () => {
  document.getElementById('geminiKeyInput').value = state.apiKey;
  document.getElementById('settingsModal').showModal();
});
document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => document.getElementById(btn.dataset.close).close());
});

document.getElementById('saveKeyBtn').addEventListener('click', () => {
  const key = document.getElementById('geminiKeyInput').value.trim();
  state.apiKey = key;
  localStorage.setItem('vs_gemini_key', key);
  updateTopbar();
  document.getElementById('settingsModal').close();
  showToast(key ? 'Gemini API key saved!' : 'Switched to Instant Demo Mode');
});

document.getElementById('clearKeyBtn').addEventListener('click', () => {
  state.apiKey = '';
  localStorage.removeItem('vs_gemini_key');
  document.getElementById('geminiKeyInput').value = '';
  updateTopbar();
  document.getElementById('settingsModal').close();
  showToast('Switched to Instant Demo Mode');
});

// ==================== SOCIAL MEDIA SCHEDULER ====================
function defaultScheduleInputValue() {
  const d = new Date(Date.now() + 2 * 3600_000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
}

function renderSchedulerList() {
  const listEl = document.getElementById('schedulerList');
  const filtered = state.scheduledPosts.filter((p) =>
    state.schedFilter === 'all' ? true : p.platform === state.schedFilter
  );
  document.getElementById('schedCount').textContent = String(state.scheduledPosts.length);

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="empty-state"><div class="empty-icon">📱</div><p>Queue abhi empty hai — Left side se post schedule karein ya <strong>⚡ Load 7-Day Launch Pack</strong> click karein!</p></div>`;
    return;
  }

  const pBadge = {
    instagram: '📸 Instagram',
    facebook: '📘 Facebook',
    youtube: '▶️ YouTube',
  };

  listEl.innerHTML = filtered
    .map((p) => {
      const statusCls = p.status === 'published' ? 'badge-demo' : 'badge-live';
      const timeLabel = String(p.scheduledFor || '').replace('T', ' • ');
      return `
        <div class="sched-card">
          <div class="sched-top">
            <span class="cal-date">${pBadge[p.platform] || p.platform} • ${escapeHtml(timeLabel)}</span>
            <span class="badge ${statusCls}">${escapeHtml(p.status.toUpperCase())}</span>
          </div>
          <div class="history-title">${escapeHtml(p.title)}</div>
          <div class="sched-caption">${escapeHtml(p.caption)}${p.hashtags ? `\n\n${escapeHtml(p.hashtags)}` : ''}</div>
          <div class="sched-actions">
            <div class="btn-inline">
              <button type="button" class="copy-mini" data-copy-sched="${escapeHtml(p.id)}">📋 Copy Post</button>
              ${
                p.status !== 'published'
                  ? `<button type="button" class="copy-mini" data-pub-sched="${escapeHtml(p.id)}">✅ Mark Published</button>`
                  : ''
              }
            </div>
            <button type="button" class="copy-mini" data-del-sched="${escapeHtml(p.id)}">✕</button>
          </div>
        </div>
      `;
    })
    .join('');

  listEl.querySelectorAll('[data-copy-sched]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = state.scheduledPosts.find((x) => x.id === btn.dataset.copySched);
      if (!p) return;
      const full = `${p.title}\n\n${p.caption}${p.hashtags ? `\n\n${p.hashtags}` : ''}`;
      copyText(full, 'Title, caption & hashtags copied!');
    });
  });

  listEl.querySelectorAll('[data-pub-sched]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const res = await fetch('/api/scheduler', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'status', id: btn.dataset.pubSched, status: 'published' }),
      });
      const data = await res.json();
      if (res.ok) {
        state.scheduledPosts = data.items || [];
        renderSchedulerList();
        showToast('Marked as Published!');
      }
    });
  });

  listEl.querySelectorAll('[data-del-sched]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const res = await fetch(`/api/scheduler?id=${encodeURIComponent(btn.dataset.delSched)}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        state.scheduledPosts = data.items || [];
        renderSchedulerList();
      }
    });
  });
}

async function loadScheduledPosts() {
  try {
    const res = await fetch('/api/scheduler');
    const data = await res.json();
    state.scheduledPosts = data.items || [];
  } catch {
    state.scheduledPosts = [];
  }
  renderSchedulerList();
}

document.getElementById('schedulerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    platform: document.getElementById('sPlatform').value,
    assetType: document.getElementById('sAssetType').value,
    title: document.getElementById('sTitle').value.trim(),
    caption: document.getElementById('sCaption').value.trim(),
    hashtags: document.getElementById('sHashtags').value.trim(),
    scheduledFor: document.getElementById('sDateTime').value,
  };

  try {
    const res = await fetch('/api/scheduler', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to schedule');
    state.scheduledPosts = data.items || [];
    renderSchedulerList();
    showToast('Post added to Publish Queue!');
  } catch (err) {
    showToast(err.message);
  }
});

document.getElementById('loadLaunchPackBtn').addEventListener('click', async () => {
  try {
    const res = await fetch('/api/scheduler', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'seed-launch-pack',
        siteUrl: window.location.origin,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load launch pack');
    state.scheduledPosts = data.items || [];
    renderSchedulerList();
    showToast('7-Day IG, FB & YouTube Launch Pack loaded!');
  } catch (err) {
    showToast(err.message);
  }
});

document.getElementById('schedFilters').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-sched-filter]');
  if (!chip) return;
  document.querySelectorAll('#schedFilters .chip').forEach((c) => c.classList.remove('active'));
  chip.classList.add('active');
  state.schedFilter = chip.dataset.schedFilter;
  renderSchedulerList();
});

document.getElementById('scheduleReelBtn').addEventListener('click', () => {
  if (!state.lastReelData) return;
  document.getElementById('sPlatform').value = 'instagram';
  document.getElementById('sAssetType').value = 'reel';
  document.getElementById('sTitle').value = (state.lastReelData.hook || '').replace(/^"|"$/g, '').slice(0, 120);
  document.getElementById('sCaption').value = state.lastReelData.caption || '';
  document.getElementById('sHashtags').value = state.lastReelData.hashtags || '';
  document.getElementById('sDateTime').value = defaultScheduleInputValue();
  switchTab('scheduler');
  showToast('Reel script loaded into Scheduler!');
});

document.getElementById('schedulePosterBtn').addEventListener('click', () => {
  const brand = document.getElementById('pBrand').value.trim() || 'Our Store';
  const headline = document.getElementById('pHeadline').value.trim() || 'Special Offer';
  const sub = document.getElementById('pSubtext').value.trim();
  const phone = document.getElementById('pPhone').value.trim();
  document.getElementById('sPlatform').value = 'facebook';
  document.getElementById('sAssetType').value = 'poster';
  document.getElementById('sTitle').value = `${brand} — ${headline}`.slice(0, 120);
  document.getElementById('sCaption').value = `${headline}\n${sub}${phone ? `\n📲 WhatsApp: ${phone}` : ''}`;
  document.getElementById('sHashtags').value = '#LocalBusinessIndia #FestiveSale #SupportLocal';
  document.getElementById('sDateTime').value = defaultScheduleInputValue();
  switchTab('scheduler');
  showToast('Poster details loaded into Scheduler!');
});

// ==================== 3D SHOP & BUSINESS SHOWCASE ====================
function createDefaultShopPhotoUrl(brand, subtitle, idx) {
  const palettes = [
    ['#4c1d95', '#1e1b4b', '#fbbf24'],
    ['#7c2d12', '#1c0a04', '#fb923c'],
    ['#064e3b', '#022c22', '#34d399'],
    ['#831843', '#1f0714', '#f472b6'],
  ];
  const [c1, c2, acc] = palettes[idx % palettes.length];
  const c = document.createElement('canvas');
  c.width = 720;
  c.height = 720;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 720, 720);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 720, 720);

  // Subtle architectural grid lines for 3D showroom depth
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  for (let i = 60; i < 720; i += 60) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 720);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(720, i);
    ctx.stroke();
  }

  ctx.strokeStyle = acc;
  ctx.lineWidth = 6;
  drawRoundedRect(ctx, 48, 48, 624, 624, 34);
  ctx.stroke();

  ctx.fillStyle = acc;
  ctx.textAlign = 'center';
  ctx.font = 'bold 28px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`3D SHOWROOM VIEW #${idx + 1}`, 360, 260);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 52px -apple-system, BlinkMacSystemFont, sans-serif';
  wrapCanvasText(ctx, brand, 360, 345, 540, 64);

  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '600 28px -apple-system, BlinkMacSystemFont, sans-serif';
  wrapCanvasText(ctx, subtitle, 360, 470, 520, 38);

  return c.toDataURL('image/png');
}

function getActive3dPhotos() {
  const brand = document.getElementById('s3dBrand')?.value.trim() || 'VyaparStudio Shop';
  const addr = document.getElementById('s3dAddress')?.value.trim() || 'Upload your shop photos';
  if (state.shop3dDataUrls.length > 0) {
    return state.shop3dDataUrls;
  }
  return [
    createDefaultShopPhotoUrl(brand, addr, 0),
    createDefaultShopPhotoUrl(brand, 'Best Quality & Offers', 1),
    createDefaultShopPhotoUrl(brand, 'Visit Today!', 2),
    createDefaultShopPhotoUrl(brand, addr, 3),
  ];
}

function render3dShowcase() {
  const container = document.getElementById('scene3dContainer');
  if (!container) return;

  const brand = document.getElementById('s3dBrand').value.trim() || 'Aapki Dukaan';
  const offer = document.getElementById('s3dOffer').value.trim() || 'SPECIAL OFFER';
  const address = document.getElementById('s3dAddress').value.trim() || 'India';
  const phone = document.getElementById('s3dPhone').value.trim() || '+91 98765 43210';
  const mode = document.getElementById('s3dMode').value;
  const autoSpin = document.getElementById('s3dAutoSpin').checked;
  const photos = getActive3dPhotos();

  if (mode === 'carousel') {
    const count = Math.max(4, photos.length);
    const radius = 210;
    const faces = Array.from({ length: count }, (_, idx) => {
      const src = photos[idx % photos.length];
      const deg = (360 / count) * idx;
      return `
        <div class="carousel-3d-face" style="transform: rotateY(${deg}deg) translateZ(${radius}px);">
          <img src="${src}" alt="Shop photo ${idx + 1}" />
          <div class="carousel-3d-label">${escapeHtml(brand)} • ${escapeHtml(offer)}</div>
        </div>`;
    }).join('');
    container.style.transform = 'rotateX(-6deg)';
    container.innerHTML = `<div class="carousel-3d ${autoSpin ? 'auto-spin' : ''}">${faces}</div>`;
    return;
  }

  if (mode === 'cube') {
    const half = 130;
    const angles = [0, 90, 180, 270];
    const faces = angles
      .map((deg, idx) => {
        const src = photos[idx % photos.length];
        return `
          <div class="cube-3d-face" style="transform: rotateY(${deg}deg) translateZ(${half}px);">
            <img src="${src}" alt="Shop cube side ${idx + 1}" />
            <div class="carousel-3d-label">${escapeHtml(brand)} • ${escapeHtml(address)}</div>
          </div>`;
      })
      .join('');
    container.style.transform = 'rotateX(-10deg)';
    container.innerHTML = `<div class="cube-3d ${autoSpin ? 'auto-spin' : ''}">${faces}</div>`;
    return;
  }

  // Default: 3D Floating Storefront Tilt
  container.innerHTML = `
    <div class="card-3d-storefront">
      <img src="${photos[0]}" alt="Shop 3D Storefront" />
      <div class="storefront-overlay">
        <div class="signboard-3d">${escapeHtml(brand.toUpperCase())}</div>
        <div class="badge-3d">${escapeHtml(offer.toUpperCase())}</div>
        <div class="cta-3d">
          <div class="cta-3d-addr">📍 ${escapeHtml(address)}</div>
          <div class="cta-3d-phone">📲 WhatsApp: ${escapeHtml(phone)}</div>
        </div>
      </div>
    </div>
  `;
}

// Interactive mouse/touch tilt + gentle auto-float on 3D Storefront
const stage3dEl = document.getElementById('stage3d');
stage3dEl.addEventListener('pointermove', (e) => {
  if (document.getElementById('s3dMode').value !== 'tilt') return;
  const rect = stage3dEl.getBoundingClientRect();
  const nx = (e.clientX - rect.left) / rect.width - 0.5;
  const ny = (e.clientY - rect.top) / rect.height - 0.5;
  const depth = Number(document.getElementById('s3dDepth').value) || 18;
  const rotY = nx * depth * 2;
  const rotX = -ny * depth * 1.4;
  document.getElementById('scene3dContainer').style.transform = `rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg)`;
});

stage3dEl.addEventListener('pointerleave', () => {
  if (document.getElementById('s3dMode').value === 'tilt') {
    document.getElementById('scene3dContainer').style.transform = 'rotateX(6deg) rotateY(-10deg)';
  }
});

let s3dAngle = 0;
setInterval(() => {
  const panelActive = document.getElementById('tab-3d')?.classList.contains('active');
  if (!panelActive) return;
  if (document.getElementById('s3dMode').value !== 'tilt') return;
  if (!document.getElementById('s3dAutoSpin').checked) return;
  s3dAngle += 0.05;
  const depth = Number(document.getElementById('s3dDepth').value) || 18;
  const rx = Math.sin(s3dAngle) * (depth * 0.45);
  const ry = Math.cos(s3dAngle * 0.8) * (depth * 0.85);
  document.getElementById('scene3dContainer').style.transform = `rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg)`;
}, 50);

document.getElementById('s3dPhotos').addEventListener('change', (e) => {
  const files = Array.from(e.target.files || []).slice(0, 4);
  state.shop3dDataUrls = [];
  state.shop3dImgs = [];
  if (files.length === 0) {
    render3dShowcase();
    return;
  }
  let done = 0;
  files.forEach((file) => {
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      state.shop3dDataUrls.push(url);
      const img = new Image();
      img.onload = () => {
        state.shop3dImgs.push(img);
        done += 1;
        if (done === files.length) {
          render3dShowcase();
          showToast(`${done} shop photo(s) loaded in 3D View!`);
        }
      };
      img.src = url;
    };
    reader.readAsDataURL(file);
  });
});

document.querySelectorAll('#showcase3dForm input[type="text"], #showcase3dForm select, #showcase3dForm input[type="checkbox"], #showcase3dForm input[type="range"]').forEach((el) => {
  el.addEventListener('input', render3dShowcase);
  el.addEventListener('change', render3dShowcase);
});

document.getElementById('s3dToVideoBtn').addEventListener('click', () => {
  const brand = document.getElementById('s3dBrand').value.trim() || 'Our Store';
  const offer = document.getElementById('s3dOffer').value.trim() || 'SPECIAL OFFER';
  const address = document.getElementById('s3dAddress').value.trim() || 'India';
  const phone = document.getElementById('s3dPhone').value.trim() || '+91 98765 43210';

  document.getElementById('vBrand').value = brand;
  document.getElementById('vBadge').value = offer.toUpperCase().slice(0, 22);
  document.getElementById('vHook').value = `${address} mein ${brand} ka naya 3D Showcase dekhein!`;
  document.getElementById('vBody').value = `Hamari dukaan par aayein — best quality aur trusted service ab aapke shehar mein.`;
  document.getElementById('vOfferLine').value = `${offer} — Aaj hi visit karein ya WhatsApp par book karein!`;
  document.getElementById('vCta').value = `Visit ${address} ya WhatsApp karein ${phone}!`;
  document.getElementById('vContact').value = `${phone} • ${address}`;

  if (state.shop3dImgs.length > 0) {
    state.videoImages = [...state.shop3dImgs];
  }
  switchTab('video');
  startVideoPreview();
  showToast('3D Shop Showcase loaded into Reel Video Maker!');
});

document.getElementById('s3dSnapshotBtn').addEventListener('click', () => {
  const brand = document.getElementById('s3dBrand').value.trim() || 'VyaparStudio Shop';
  const offer = document.getElementById('s3dOffer').value.trim() || 'SPECIAL OFFER';
  const address = document.getElementById('s3dAddress').value.trim() || 'India';
  const phone = document.getElementById('s3dPhone').value.trim() || '+91 98765 43210';

  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1080;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(540, 360, 40, 540, 540, 760);
  g.addColorStop(0, '#2a1f4d');
  g.addColorStop(1, '#07090f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1080, 1080);

  // Subtle perspective skew card
  ctx.save();
  ctx.translate(540, 530);
  ctx.transform(1, -0.05, 0.04, 0.96, 0, 0);
  drawRoundedRect(ctx, -350, -340, 700, 680, 36);
  ctx.fillStyle = '#131823';
  ctx.fill();
  ctx.save();
  ctx.clip();
  if (state.shop3dImgs[0]) {
    drawImageCover(ctx, state.shop3dImgs[0], -350, -340, 700, 680, 1);
  } else {
    const cg = ctx.createLinearGradient(-350, -340, 350, 340);
    cg.addColorStop(0, '#4c1d95');
    cg.addColorStop(1, '#0f172a');
    ctx.fillStyle = cg;
    ctx.fillRect(-350, -340, 700, 680);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(-350, 120, 700, 220);
  ctx.restore();

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 8;
  drawRoundedRect(ctx, -350, -340, 700, 680, 36);
  ctx.stroke();

  // Floating 3D Signboard
  ctx.fillStyle = '#ff6b2b';
  drawRoundedRect(ctx, -250, -380, 500, 82, 41);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = '900 34px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(brand.toUpperCase(), 0, -327);

  ctx.fillStyle = '#fbbf24';
  ctx.font = '900 38px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(offer.toUpperCase(), 0, 185);
  ctx.fillStyle = '#fff';
  ctx.font = '700 28px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`📍 ${address}`, 0, 240);
  ctx.fillStyle = '#86efac';
  ctx.font = '700 26px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(`📲 WhatsApp: ${phone}`, 0, 290);
  ctx.restore();

  const a = document.createElement('a');
  a.download = 'vyapar-3d-shop.png';
  a.href = c.toDataURL('image/png');
  a.click();
  showToast('3D Shop Showcase PNG downloaded!');
});

(async function init() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    state.hasEnvKey = Boolean(data.hasEnvKey);
  } catch {
    state.hasEnvKey = false;
  }
  document.getElementById('sDateTime').value = defaultScheduleInputValue();
  await Promise.all([fetchSession(), loadBrandKits(true), loadHistory(), loadScheduledPosts()]);
  const refParam = new URLSearchParams(window.location.search).get('ref');
  if (refParam && !state.user) {
    state.authMode = 'register';
    document.getElementById('authReferral').value = refParam.trim().toUpperCase();
    renderAuthModal();
    document.getElementById('authModal').showModal();
    showToast(`Referral code ${refParam.toUpperCase()} applied! Sign up for +10 Bonus Credits.`);
  }
  updateTopbar();
  renderPoster();
  drawVideoFrame(0.35);
  render3dShowcase();
})();
