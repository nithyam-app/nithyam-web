/* Nithyam web: chats, groups, stickers, emoji and photos */

/* ---------------- Chats list ---------------- */
SCREENS.chats = function (root, args, sc) {
  root.innerHTML =
    '<div class="row between"><h1>Chats 💬</h1><button class="btn small" id="newgroup">+ Group</button></div>' +
    '<div id="clist"><div class="muted">Loading…</div></div><div id="cmsg" class="err small"></div>';

  async function draw() {
    try {
      const r = await api('/chats');
      const list = root.querySelector('#clist');
      if (!r.chats.length) {
        list.innerHTML = '<div class="muted">No chats yet. Open Friends and tap 💬, or create a group of up to 10 people.</div>';
        return;
      }
      list.innerHTML = r.chats.map((c) =>
        '<a class="chatrow" href="#/chat/' + c.id + '">' + avatar(c.avatar_kind, c.avatar_value, 50) +
        '<div class="grow"><div class="bold">' + esc(c.title) + '</div><div class="prev">' + esc(c.preview || 'No messages yet') + '</div></div>' +
        '<div style="text-align:right">' + (c.at ? '<div class="muted small">' + esc(ago(c.at)) + '</div>' : '') +
        (c.unread ? '<span class="badge">' + c.unread + '</span>' : '') + '</div></a>').join('');
    } catch (e) { root.querySelector('#cmsg').textContent = e.message; }
  }
  draw();
  sc.every(draw, 10000);

  root.querySelector('#newgroup').onclick = async () => {
    let friends = [];
    try { friends = (await api('/friends')).friends; } catch (e) { toast(e.message, true); return; }
    const s = sheet('<h2>New group</h2><input id="gname" placeholder="Group name" maxlength="40">' +
      '<div class="muted small">Pick friends (up to 9, plus you)</div>' +
      (friends.length ? '' : '<div class="muted">No friends to add yet.</div>') +
      friends.map((p) => '<label class="person"><input type="checkbox" value="' + esc(p.profile_id) + '">' + avatar(p.avatar_kind, p.avatar_value, 36) + '<span>' + esc(p.name) + '</span></label>').join('') +
      '<div id="gerr" class="err small"></div><div class="row gap end"><button class="btn ghost" id="gx">Cancel</button><button class="btn" id="go">Create</button></div>');
    s.el.querySelector('#gx').onclick = s.close;
    s.el.querySelector('#go').onclick = async () => {
      const name = s.el.querySelector('#gname').value.trim();
      const members = [...s.el.querySelectorAll('input[type=checkbox]:checked')].map((c) => c.value);
      if (!name || !members.length) { s.el.querySelector('#gerr').textContent = 'Enter a name and pick at least one friend'; return; }
      if (members.length > 9) { s.el.querySelector('#gerr').textContent = 'Pick at most 9 friends'; return; }
      try {
        const r = await api('/groups', { method: 'POST', body: { name, members } });
        s.close(); location.hash = '#/chat/' + r.chat_id;
      } catch (e) { s.el.querySelector('#gerr').textContent = e.message; }
    };
  };
};

/* ---------------- One conversation ---------------- */
SCREENS.chat = async function (root, args, sc) {
  const chatId = parseInt(args[0], 10);
  let meta = null;
  try { meta = (await api('/chats')).chats.find((c) => c.id === chatId); } catch (e) { /* handled below */ }
  if (sc.dead) return;
  if (!meta) { root.innerHTML = '<div style="padding:16px"><a href="#/chats">‹ Back</a><p class="err">Chat not found.</p></div>'; return; }
  const isGroup = meta.kind === 'group';

  root.innerHTML =
    '<div class="chat"><div class="chat-h"><a class="back" href="#/chats">‹</a>' + avatar(meta.avatar_kind, meta.avatar_value, 38) +
    '<div class="title">' + esc(meta.title) + '</div>' +
    (isGroup ? '<button class="link" id="cinfo" style="font-size:22px">ⓘ</button>' : '<button class="link" id="ctask" style="font-size:22px">📝</button>') + '</div>' +
    '<div class="msgs" id="msgs"></div><div id="cerr" class="err small" style="padding:0 12px"></div><div id="sending" class="muted small" style="padding:0 12px" hidden>Sending photo…</div>' +
    '<div class="panel" id="panel" hidden></div>' +
    '<div class="inputbar"><button class="ib" id="bEmoji">😊</button><button class="ib" id="bSticker">🎉</button><button class="ib" id="bAttach">📎</button>' +
    '<textarea id="ctext" rows="1" placeholder="Message"></textarea><button class="btn" id="bSend">Send</button></div>' +
    '<input type="file" id="fCam" accept="image/*" capture="environment" hidden><input type="file" id="fLib" accept="image/*" hidden></div>';

  const $ = (id) => root.querySelector('#' + id);
  const box = $('msgs');
  let lastId = 0, busy = false, panelKind = '';

  function bubble(m) {
    if (m.kind === 'system') return '<div class="sys">' + esc(m.body) + '</div>';
    const mine = m.from.profile_id === S.profile.profile_id;
    let inner;
    if (m.kind === 'sticker') inner = '<div class="sticker">' + esc(m.body) + '</div>';
    else if (m.kind === 'image') inner = '<img class="photo" data-photo="' + esc(m.body) + '" alt="Photo">';
    else inner = '<div class="bub">' + esc(m.body) + '</div>';
    return '<div class="msg ' + (mine ? 'mine' : 'theirs') + '">' + (mine ? '' : avatar(m.from.avatar_kind, m.from.avatar_value, 28)) +
      '<div class="col">' + (!mine && isGroup ? '<div class="sname">' + esc(m.from.name) + '</div>' : '') + inner +
      '<div class="mtime">' + esc(timeLabel(m.at)) + '</div></div></div>';
  }

  function loadPhotos() {
    box.querySelectorAll('img[data-photo]:not([data-done])').forEach((img) => {
      img.dataset.done = '1';
      authBlob('/chats/' + chatId + '/photo/' + img.dataset.photo).then((u) => {
        img.src = u;
        img.onclick = () => {
          const v = document.createElement('div');
          v.className = 'viewer'; v.innerHTML = '<img src="' + u + '" alt="">';
          v.onclick = () => v.remove();
          document.body.appendChild(v);
        };
      }).catch(() => { img.alt = 'Photo unavailable'; });
    });
  }

  async function refresh() {
    if (busy || sc.dead) return;
    busy = true;
    try {
      const r = await api('/chats/' + chatId + '/messages?after=' + lastId);
      if (sc.dead) return;
      if (r.messages.length) {
        const near = box.scrollHeight - box.scrollTop - box.clientHeight < 120 || lastId === 0;
        box.insertAdjacentHTML('beforeend', r.messages.map(bubble).join(''));
        lastId = r.messages[r.messages.length - 1].id;
        loadPhotos();
        if (near) box.scrollTop = box.scrollHeight;
      }
      $('cerr').textContent = '';
    } catch (e) { $('cerr').textContent = e.message; }
    busy = false;
  }
  refresh();
  sc.every(refresh, 3000);

  async function send(kind, body) {
    try {
      await api('/chats/' + chatId + '/messages', { method: 'POST', body: { kind, body } });
      refresh();
    } catch (e) { $('cerr').textContent = e.message; }
  }

  async function sendPhoto(file) {
    if (!file) return;
    $('sending').hidden = false;
    try {
      const blob = await shrink(file, 1600);
      const form = new FormData();
      form.append('file', blob, 'photo.jpg');
      await api('/chats/' + chatId + '/photo', { method: 'POST', form });
      refresh();
    } catch (e) { $('cerr').textContent = e.message; }
    $('sending').hidden = true;
  }

  function showPanel(kind) {
    const p = $('panel');
    if (panelKind === kind) { p.hidden = true; panelKind = ''; return; }
    panelKind = kind;
    const list = kind === 'emoji' ? EMOJIS : STICKERS;
    p.className = 'panel' + (kind === 'sticker' ? ' big' : '');
    p.innerHTML = list.map((e) => '<button data-e="' + e + '">' + e + '</button>').join('');
    p.hidden = false;
  }
  $('panel').onclick = (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (panelKind === 'emoji') { $('ctext').value += b.dataset.e; }
    else { send('sticker', b.dataset.e); $('panel').hidden = true; panelKind = ''; }
  };
  $('bEmoji').onclick = () => showPanel('emoji');
  $('bSticker').onclick = () => showPanel('sticker');
  $('bAttach').onclick = () => {
    const s = sheet('<h2>Send a photo</h2><div class="row gap"><button class="btn grow" id="ac">📷 Camera</button><button class="btn ghost grow" id="al">🖼️ Photo library</button></div>');
    s.el.querySelector('#ac').onclick = () => { s.close(); $('fCam').click(); };
    s.el.querySelector('#al').onclick = () => { s.close(); $('fLib').click(); };
  };
  $('fCam').onchange = (e) => { sendPhoto(e.target.files[0]); e.target.value = ''; };
  $('fLib').onchange = (e) => { sendPhoto(e.target.files[0]); e.target.value = ''; };
  $('bSend').onclick = () => {
    const t = $('ctext').value.trim();
    if (!t) return;
    $('ctext').value = ''; $('ctext').style.height = '';
    send('text', t);
  };
  $('ctext').oninput = (e) => { e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 110) + 'px'; };

  if (!isGroup) {
    $('ctask').onclick = () => assignSheet(meta.title, async (title, time, note) => {
      await api('/tasks/assign', { method: 'POST', body: { to_profile_id: meta.profile_id, title, time, note } });
      await send('text', '📝 New task for you: ' + title + ' at ' + prettyTime(time) + '. Check your Inbox to accept it.');
    });
  } else {
    $('cinfo').onclick = () => groupInfo(chatId, meta);
  }
};

/* ---------------- Group info ---------------- */
async function groupInfo(chatId, meta) {
  const s = sheet('<div class="muted">Loading…</div>');
  async function draw() {
    let g, friends = [];
    try { g = await api('/groups/' + chatId); } catch (e) { s.el.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; return; }
    const admin = g.role === 'admin';
    if (admin) { try { friends = (await api('/friends')).friends; } catch (e) { /* ignore */ } }
    const inside = new Set(g.members.map((m) => m.profile_id));
    const cand = friends.filter((f) => !inside.has(f.profile_id));
    s.el.innerHTML = '<h2>' + esc(g.name) + '</h2><div class="muted small">Members (' + g.members.length + ' of 10)</div>' +
      g.members.map((m) => personRow(m,
        (m.role === 'admin' ? '<span class="accent small">Admin</span>' : '') +
        (m.profile_id !== S.profile.profile_id ? ' <button class="btn ghost small" data-task="' + esc(m.profile_id) + '" data-name="' + esc(m.name) + '">Task</button>' : '') +
        (admin && m.profile_id !== S.profile.profile_id ? ' <button class="link" data-rm="' + esc(m.profile_id) + '">✕</button>' : ''))).join('') +
      (admin && g.members.length < 10 ? '<div class="bold" style="margin-top:10px">Add a friend</div>' +
        (cand.length ? '' : '<div class="muted small">No more friends to add.</div>') +
        cand.map((f) => personRow(f, '<button class="btn small" data-add="' + esc(f.profile_id) + '">Add</button>')).join('') : '') +
      '<div class="row gap" style="margin-top:14px"><button class="btn" id="gall">📝 Task for everyone</button>' +
      '<button class="btn ghost" id="gleave">Leave group</button></div><div id="gm" class="err small"></div>';
    s.el.onclick = async (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      const d = b.dataset;
      try {
        if (d.rm) { await api('/groups/' + chatId + '/members/' + encodeURIComponent(d.rm), { method: 'DELETE' }); draw(); }
        else if (d.add) { await api('/groups/' + chatId + '/members', { method: 'POST', body: { profile_id: d.add } }); draw(); }
        else if (d.task) {
          assignSheet(d.name, async (title, time, note) => {
            await api('/groups/' + chatId + '/assign', { method: 'POST', body: { to_profile_id: d.task, title, time, note } });
            toast('Task sent to ' + d.name);
          });
        } else if (b.id === 'gall') {
          assignSheet('Everyone', async (title, time, note) => {
            await api('/groups/' + chatId + '/assign', { method: 'POST', body: { title, time, note } });
            toast('Task sent to the group');
          });
        } else if (b.id === 'gleave') {
          if (await confirmSheet('Leave this group?', 'You will stop receiving its messages.', 'Leave')) {
            await api('/groups/' + chatId + '/members/' + encodeURIComponent(S.profile.profile_id), { method: 'DELETE' });
            s.close(); location.hash = '#/chats';
          }
        }
      } catch (e) { const m = s.el.querySelector('#gm'); if (m) m.textContent = e.message; }
    };
  }
  draw();
}
