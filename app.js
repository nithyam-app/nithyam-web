/* Nithyam web: router, sign-in, settings and start-up */
let scope = null;

/* ---------------- Settings ---------------- */
SCREENS.settings = function (root) {
  const about = [['App', 'Nithyam'], ['Tagline', 'Daily wellness & tracking'], ['Version', N.VERSION],
    ['Developer', 'Yaswanth Killada'], ['Built with', 'HTML, CSS and JavaScript'],
    ['Your data', 'Profile and chats are on the Nithyam server. Tasks stay on this device.']];
  root.innerHTML =
    '<h1>Settings ⚙️</h1>' +
    '<div class="card"><div class="bold">Mode</div><div style="margin-top:8px">' +
    '<button class="chip ' + (D.dark ? 'on' : '') + '" data-mode="dark">🌙 Dark</button>' +
    '<button class="chip ' + (!D.dark ? 'on' : '') + '" data-mode="light">☀️ Light</button></div></div>' +
    '<div class="card"><div class="bold">Accent colour</div><div class="muted small">Drag to pick any colour</div>' +
    '<input id="hue" class="hue" type="range" min="0" max="360" value="' + D.hue + '"></div>' +
    '<div class="card"><div class="bold">Login code</div><div class="muted small">Sign in another browser or the Home Screen app. Valid for 5 minutes.</div>' +
    '<button class="btn" id="mkcode" style="margin-top:8px">Get a login code</button><div id="codebox"></div></div>' +
    '<div class="card"><div class="bold">Install on your iPhone</div><p class="muted small" style="margin:6px 0 0">In Safari tap the Share button, then "Add to Home Screen". Open Nithyam from the new icon.</p></div>' +
    '<div class="card"><div class="bold" style="font-size:18px;margin-bottom:6px">About</div>' +
    about.map(([k, v]) => '<div class="row between" style="padding:3px 0;gap:12px"><span class="muted">' + esc(k) + '</span><span class="bold" style="text-align:right">' + esc(v) + '</span></div>').join('') + '</div>';

  root.querySelectorAll('[data-mode]').forEach((b) => {
    b.onclick = () => { D.dark = b.dataset.mode === 'dark'; saveD(); applyTheme(); SCREENS.settings(root); };
  });
  root.querySelector('#hue').oninput = (e) => { D.hue = Number(e.target.value); saveD(); applyTheme(); };
  root.querySelector('#mkcode').onclick = async () => {
    const box = root.querySelector('#codebox');
    try {
      const r = await api('/auth/pair', { method: 'POST', body: {} });
      box.innerHTML = '<div class="code">' + esc(r.code) + '</div><div class="muted small" style="text-align:center">Type this code on the sign-in screen. It works once.</div>';
    } catch (e) { box.innerHTML = '<div class="err small">' + esc(e.message) + '</div>'; }
  };
};

/* ---------------- Sign-in ---------------- */
function finishLogin(res) {
  S.token = res.token;
  S.profile = res.profile;
  saveSession();
  location.hash = '#/chats';
  route();
}

function renderSignIn(app) {
  app.innerHTML =
    '<main><div class="signin"><img src="icons/icon-192.png" alt=""><h1>Nithyam</h1><p class="muted">Daily wellness &amp; tracking</p>' +
    '<div id="gbtn" style="display:flex;justify-content:center;min-height:44px;margin:18px 0"></div><div id="smsg" class="err small"></div>' +
    '<div class="card" style="text-align:left;margin-top:20px"><div class="bold">Using the Home Screen app?</div>' +
    '<p class="muted small">If Google sign-in does not work there, sign in in Safari first, open Settings, tap "Get a login code", then type it here.</p>' +
    '<input id="pcode" placeholder="Login code, like K7M2-9QXA" autocapitalize="characters" autocomplete="off">' +
    '<button class="btn" id="pgo" style="margin-top:6px">Sign in with code</button></div>' +
    '<p class="muted small">While the app is being tested, only approved Gmail addresses can sign in.</p></div></main>';
  const msg = (t) => { const m = document.getElementById('smsg'); if (m) m.textContent = t || ''; };

  async function onGoogle(resp) {
    msg('');
    try { finishLogin(await api('/auth/google', { method: 'POST', body: { id_token: resp.credential }, auth: false })); }
    catch (e) { msg(e.message); }
  }
  (function initGoogle() {
    if (S.token) return;
    if (!(window.google && google.accounts && google.accounts.id)) { setTimeout(initGoogle, 300); return; }
    const el = document.getElementById('gbtn');
    if (!el) return;
    google.accounts.id.initialize({ client_id: N.WEB_CLIENT_ID, callback: onGoogle, ux_mode: 'popup' });
    google.accounts.id.renderButton(el, { theme: 'filled_blue', size: 'large', shape: 'pill', text: 'signin_with', width: 260 });
  })();

  document.getElementById('pgo').onclick = async () => {
    const code = document.getElementById('pcode').value.trim();
    if (code.length < 8) { msg('Type the full code'); return; }
    try { finishLogin(await api('/auth/pair/redeem', { method: 'POST', body: { code }, auth: false })); }
    catch (e) { msg(e.message); }
  };
}

/* ---------------- Router ---------------- */
function tabsHtml(active) {
  const t = [['chats', '💬', 'Chats'], ['friends', '👥', 'Friends'], ['inbox', '📥', 'Inbox'], ['profile', '👤', 'Profile'], ['settings', '⚙️', 'Settings']];
  return '<nav class="tabs">' + t.map(([k, i, l]) =>
    '<a href="#/' + k + '" class="' + (k === active ? 'on' : '') + '">' + i + '<small>' + l + '</small></a>').join('') + '</nav>';
}

function route() {
  if (scope) scope.clear();
  scope = newScope();
  const app = document.getElementById('app');
  if (!S.token) { renderSignIn(app); return; }
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  let name = parts[0] || 'chats';
  if (!SCREENS[name]) name = 'chats';
  const full = name === 'chat';
  app.innerHTML = '<main id="main" class="' + (full ? 'full' : '') + '"></main>' + (full ? '' : tabsHtml(name));
  SCREENS[name](document.getElementById('main'), parts.slice(1), scope);
}
window.addEventListener('hashchange', route);

/* ---------------- Start-up ---------------- */
function fitViewport() {
  const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  document.getElementById('app').style.height = h + 'px';
  window.scrollTo(0, 0);
}
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', fitViewport);
  window.visualViewport.addEventListener('scroll', fitViewport);
}
window.addEventListener('resize', fitViewport);

applyTheme();
fitViewport();
route();
refreshServer();
setInterval(refreshServer, 5 * 60 * 1000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* offline mode is optional */ });
