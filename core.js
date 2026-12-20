/* Nithyam web: helpers, saved data, server finder and API client */
const N = window.NITHYAM;
const LS = window.localStorage;

function safeJson(text, fallback) {
  try { return text ? JSON.parse(text) : fallback; } catch (e) { return fallback; }
}

const S = {
  serverUrl: LS.getItem('n_url') || '',
  token: LS.getItem('n_token') || '',
  profile: safeJson(LS.getItem('n_profile'), null),
};
const D = Object.assign({ tasks: [], dark: true, hue: 261 }, safeJson(LS.getItem('n_data'), {}));

function saveSession() {
  LS.setItem('n_url', S.serverUrl);
  LS.setItem('n_token', S.token);
  LS.setItem('n_profile', JSON.stringify(S.profile));
}
function saveD() { LS.setItem('n_data', JSON.stringify(D)); }
function uid() { return Date.now() * 1000 + Math.floor(Math.random() * 1000); }

const ANIMALS = ['🦁', '🐯', '🐼', '🦊', '🐨', '🐸', '🦉', '🐧', '🐬', '🦄', '🐙', '🐢'];
const EMOJIS = ['😀', '😂', '🤣', '😊', '😍', '🥰', '😎', '🤩', '🥳', '😅', '😉', '🙂', '🤗', '🤔', '😴', '😢', '😭', '😡', '🙏', '👍', '👏', '💪', '🙌', '🤝', '👌', '✌️', '🔥', '💯', '⭐', '🌟', '❤️', '💙', '🎉', '🏆', '🥇', '🏋️', '🏃', '🚴', '🧘', '⚽', '🏏', '🏸', '🎳', '🥗', '🍗', '🍌', '🥛', '💧', '👟', '🚀', '✅', '❌'];
const STICKERS = ['💪', '🔥', '🏆', '🎉', '👏', '🥳', '😂', '😍', '🙏', '👍', '❤️', '🤝', '💯', '😎', '🤩', '😴', '🍗', '🥗', '💧', '👟', '🏋️', '🏃', '🚀', '🌟'];

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function ago(ts) {
  const m = Math.floor((Date.now() / 1000 - ts) / 60);
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  if (m < 1440) return Math.floor(m / 60) + ' h ago';
  return Math.floor(m / 1440) + ' d ago';
}
function timeLabel(ts) {
  return new Date(ts * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
function prettyTime(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(); d.setHours(h, m, 0, 0);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function toast(msg, bad) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

function sheet(html) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = '<div class="sheet-bg"></div><div class="sheet">' + html + '</div>';
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.querySelector('.sheet-bg').onclick = close;
  return { el: wrap.querySelector('.sheet'), close };
}

function confirmSheet(title, text, okLabel) {
  return new Promise((resolve) => {
    const s = sheet('<h2>' + esc(title) + '</h2><p class="muted">' + esc(text) + '</p>' +
      '<div class="row gap end"><button class="btn ghost" id="cx">Cancel</button><button class="btn" id="co">' + esc(okLabel || 'OK') + '</button></div>');
    s.el.querySelector('#cx').onclick = () => { s.close(); resolve(false); };
    s.el.querySelector('#co').onclick = () => { s.close(); resolve(true); };
  });
}

/* ---------- screen scope: timers are cleared when you leave a screen ---------- */
function newScope() {
  const timers = [];
  return {
    every(fn, ms) { timers.push(setInterval(() => { if (!document.hidden) fn(); }, ms)); },
    clear() { timers.forEach(clearInterval); timers.length = 0; this.dead = true; },
    dead: false,
  };
}

/* ---------- theme ---------- */
function applyTheme() {
  const r = document.documentElement;
  r.classList.toggle('light', !D.dark);
  r.style.setProperty('--h', String(D.hue));
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = getComputedStyle(document.body).backgroundColor;
}

/* ---------- finding the server ---------- */
async function refreshServer() {
  if (!/^https:\/\/gist\.githubusercontent\.com\//.test(N.ADDRESS_URL)) return false;
  try {
    const r = await fetch(N.ADDRESS_URL + '?t=' + Date.now(), { cache: 'no-store' });
    const t = (await r.text()).trim();
    if (/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(t)) {
      if (t !== S.serverUrl) { S.serverUrl = t; saveSession(); }
      return true;
    }
  } catch (e) { /* ignore */ }
  return false;
}

/* ---------- API client ---------- */
class ApiError extends Error {
  constructor(message, status, network) { super(message); this.status = status; this.network = !!network; }
}
const UNREACHABLE = "Can't reach Nithyam right now. Please try again in a few minutes.";

async function rawFetch(base, path, opts) {
  if (!base) throw new ApiError(UNREACHABLE, 0, true);
  const headers = {};
  if (opts.auth !== false && S.token) headers.Authorization = 'Bearer ' + S.token;
  let body;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opts.body); }
  let r;
  try {
    r = await fetch(base + path, { method: opts.method || 'GET', headers, body });
  } catch (e) {
    throw new ApiError(UNREACHABLE, 0, true);
  }
  const text = await r.text();
  const data = safeJson(text, null);
  if (!r.ok) {
    if (r.status === 401 && S.token && opts.auth !== false) signOutLocal();
    const msg = data && typeof data.detail === 'string' ? data.detail : 'Server error (' + r.status + ')';
    throw new ApiError(msg, r.status, r.status >= 520 && !data);
  }
  return data;
}

async function api(path, opts) {
  opts = opts || {};
  if (!S.serverUrl) await refreshServer();
  try {
    return await rawFetch(S.serverUrl, path, opts);
  } catch (e) {
    if (e instanceof ApiError && e.network && (await refreshServer())) {
      return await rawFetch(S.serverUrl, path, opts);
    }
    throw e;
  }
}

function signOutLocal() {
  S.token = '';
  S.profile = null;
  saveSession();
  if (typeof route === 'function') route();
}

/* ---------- images ---------- */
const blobCache = new Map();
async function authBlob(path) {
  if (blobCache.has(path)) return blobCache.get(path);
  const r = await fetch(S.serverUrl + path, { headers: { Authorization: 'Bearer ' + S.token } });
  if (!r.ok) throw new Error('photo');
  const url = URL.createObjectURL(await r.blob());
  blobCache.set(path, url);
  return url;
}

function avatar(kind, value, px) {
  const s = 'width:' + px + 'px;height:' + px + 'px;font-size:' + Math.round(px / 2) + 'px';
  if (kind === 'photo') return '<span class="av" style="' + s + '"><img src="' + esc(S.serverUrl + value) + '" alt=""></span>';
  return '<span class="av" style="' + s + '">' + esc(value) + '</span>';
}

/** Shrinks a photo in the browser so uploads are small. */
async function shrink(file, max) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const w = Math.round(img.width * k), h = Math.round(img.height * k);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    return await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function personRow(p, trailing) {
  return '<div class="person">' + avatar(p.avatar_kind, p.avatar_value, 46) +
    '<div class="grow"><div class="name">' + esc(p.name) + '</div><div class="muted small">' + esc(p.profile_id) + '</div></div>' +
    (trailing || '') + '</div>';
}

function assignSheet(whoLabel, onSend) {
  const s = sheet('<h2>Assign a task to ' + esc(whoLabel) + '</h2>' +
    '<input id="at" placeholder="Task" maxlength="80"><input id="atime" type="time" value="18:00">' +
    '<input id="anote" placeholder="Note (optional)" maxlength="200">' +
    '<p class="muted small">' + esc(whoLabel) + ' can accept or decline. If they accept, it is added to their daily tasks.</p>' +
    '<div class="row gap end"><button class="btn ghost" id="ax">Cancel</button><button class="btn" id="ao">Send</button></div>');
  s.el.querySelector('#ax').onclick = s.close;
  s.el.querySelector('#ao').onclick = async () => {
    const title = s.el.querySelector('#at').value.trim();
    const time = s.el.querySelector('#atime').value || '18:00';
    const note = s.el.querySelector('#anote').value.trim();
    if (!title) { toast('Enter a task first', true); return; }
    try { await onSend(title, time, note); s.close(); } catch (e) { toast(e.message, true); }
  };
}
