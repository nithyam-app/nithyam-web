/* Nithyam web: Profile, Friends and Inbox screens */
const SCREENS = {};

/* ---------------- Profile ---------------- */
SCREENS.profile = function (root) {
  const p = S.profile;
  root.innerHTML =
    '<h1>Profile 👤</h1>' +
    '<div class="card"><div class="row">' + avatar(p.avatar_kind, p.avatar_value, 84) +
    '<div class="grow" style="margin-left:14px"><div class="h2 bold" style="font-size:22px">' + esc(p.name) + '</div>' +
    '<div class="accent bold">ID: ' + esc(p.profile_id) + '</div></div></div>' +
    '<div class="row gap" style="margin-top:10px"><button class="btn ghost small" data-a="copy">Copy ID</button>' +
    '<button class="btn ghost small" data-a="share">Share ID</button></div></div>' +
    '<div class="card"><div class="bold">Display name</div><div class="row gap">' +
    '<input id="pname" value="' + esc(p.name) + '" maxlength="40"><button class="btn" data-a="savename">Save</button></div></div>' +
    '<div class="card"><div class="bold">Picture</div><div class="muted small">Choose an animal or upload your own photo.</div>' +
    '<div class="animals">' + ANIMALS.map((a) =>
      '<button class="animal ' + (p.avatar_kind === 'animal' && p.avatar_value === a ? 'sel' : '') + '" data-animal="' + a + '">' + a + '</button>').join('') +
    '</div><button class="btn" data-a="photo">📷 Upload photo</button><input id="pfile" type="file" accept="image/*" hidden></div>' +
    '<div class="card"><button class="btn ghost" data-a="signout">Sign out</button></div><div id="pmsg" class="err small"></div>';

  const fail = (e) => { root.querySelector('#pmsg').textContent = e.message; };
  const done = (res) => { S.profile = res; saveSession(); SCREENS.profile(root); };

  root.onclick = async (ev) => {
    const t = ev.target.closest('[data-a],[data-animal]');
    if (!t) return;
    try {
      if (t.dataset.animal) {
        done(await api('/me', { method: 'PUT', body: { avatar_animal: t.dataset.animal } }));
      } else if (t.dataset.a === 'savename') {
        const name = root.querySelector('#pname').value.trim();
        if (name && name !== p.name) { done(await api('/me', { method: 'PUT', body: { name } })); toast('Name saved'); }
      } else if (t.dataset.a === 'photo') {
        root.querySelector('#pfile').click();
      } else if (t.dataset.a === 'copy') {
        await navigator.clipboard.writeText(p.profile_id); toast('Profile ID copied');
      } else if (t.dataset.a === 'share') {
        const text = 'Add me on Nithyam! My profile ID is ' + p.profile_id;
        if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Copied'); }
      } else if (t.dataset.a === 'signout') {
        if (await confirmSheet('Sign out?', 'You can sign in again any time.', 'Sign out')) {
          try { await api('/auth/logout', { method: 'POST', body: {} }); } catch (e) { /* ignore */ }
          signOutLocal();
        }
      }
    } catch (e) { if (e.name !== 'AbortError') fail(e); }
  };
  root.querySelector('#pfile').onchange = async (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    try {
      const blob = await shrink(f, 1024);
      const form = new FormData();
      form.append('file', blob, 'photo.jpg');
      done(await api('/me/photo', { method: 'POST', form }));
    } catch (e) { fail(e); }
  };
};

/* ---------------- Friends ---------------- */
SCREENS.friends = function (root, args, sc) {
  root.innerHTML =
    '<h1>Friends 👥</h1>' +
    '<div class="card"><div class="muted small">Your ID</div><div class="big accent">' + esc(S.profile.profile_id) + '</div>' +
    '<div class="muted small">Share it so friends can add you.</div></div>' +
    '<div class="card"><div class="bold">Add a friend</div><div class="row gap">' +
    '<input id="fq" placeholder="Profile ID, like NTH-123456" autocapitalize="characters" autocomplete="off"><button class="btn" id="ffind">Find</button></div>' +
    '<div id="fresult"></div></div>' +
    '<div id="flists"></div><div id="fmsg" class="small"></div>';
  const msg = (t, ok) => { const m = root.querySelector('#fmsg'); m.textContent = t || ''; m.className = 'small ' + (ok ? 'ok' : 'err'); };
  let data = { friends: [], incoming: [], outgoing: [] };

  function drawLists() {
    const h = [];
    if (data.incoming.length) {
      h.push('<div class="card"><div class="bold">Requests (' + data.incoming.length + ')</div>' +
        data.incoming.map((p) => personRow(p, '<button class="btn ghost small" data-no="' + esc(p.profile_id) + '">No</button> <button class="btn small" data-yes="' + esc(p.profile_id) + '">Accept</button>')).join('') + '</div>');
    }
    if (data.outgoing.length) {
      h.push('<div class="card"><div class="bold">Sent requests (' + data.outgoing.length + ')</div>' +
        data.outgoing.map((p) => personRow(p, '<button class="link" data-cancel="' + esc(p.profile_id) + '">Cancel</button>')).join('') + '</div>');
    }
    h.push('<div class="card"><div class="bold">My friends (' + data.friends.length + ')</div>' +
      (data.friends.length ? '' : '<div class="muted">No friends yet. Add someone with their profile ID.</div>') +
      data.friends.map((p) => personRow(p,
        '<button class="btn ghost small" data-msg="' + esc(p.profile_id) + '">💬</button> ' +
        '<button class="btn ghost small" data-task="' + esc(p.profile_id) + '" data-name="' + esc(p.name) + '">📝</button> ' +
        '<button class="link" data-rm="' + esc(p.profile_id) + '" data-name="' + esc(p.name) + '">✕</button>')).join('') + '</div>');
    root.querySelector('#flists').innerHTML = h.join('');
  }
  async function reload() {
    try { data = await api('/friends'); drawLists(); } catch (e) { /* keep old */ }
  }
  reload();
  sc.every(reload, 30000);

  root.querySelector('#ffind').onclick = async () => {
    const id = root.querySelector('#fq').value.trim().toUpperCase();
    const out = root.querySelector('#fresult');
    out.innerHTML = '';
    msg('');
    if (id.length < 4) return;
    try {
      const p = await api('/friends/find/' + encodeURIComponent(id));
      const action = { none: '<button class="btn small" data-add="' + esc(p.profile_id) + '">Add</button>', sent: '<span class="muted">Request sent</span>',
        received: '<button class="btn small" data-yes="' + esc(p.profile_id) + '">Accept</button>', friends: '<span class="muted">Already friends</span>' }[p.relation] || '';
      out.innerHTML = personRow(p, action);
    } catch (e) { msg(e.message); }
  };

  root.onclick = async (ev) => {
    const t = ev.target.closest('button');
    if (!t) return;
    const d = t.dataset;
    try {
      if (d.add) {
        const r = await api('/friends/request', { method: 'POST', body: { profile_id: d.add } });
        msg(r.status === 'friends' ? 'You are now friends ✓' : 'Request sent ✓', true);
        root.querySelector('#fresult').innerHTML = ''; root.querySelector('#fq').value = ''; reload();
      } else if (d.yes || d.no) {
        const accept = !!d.yes;
        await api('/friends/respond', { method: 'POST', body: { profile_id: d.yes || d.no, accept } });
        if (accept) msg('You are now friends ✓', true);
        root.querySelector('#fresult').innerHTML = ''; reload();
      } else if (d.cancel) {
        await api('/friends/' + encodeURIComponent(d.cancel), { method: 'DELETE' }); reload();
      } else if (d.msg) {
        const r = await api('/chats/dm', { method: 'POST', body: { profile_id: d.msg } });
        location.hash = '#/chat/' + r.chat_id;
      } else if (d.task) {
        assignSheet(d.name, async (title, time, note) => {
          await api('/tasks/assign', { method: 'POST', body: { to_profile_id: d.task, title, time, note } });
          msg('Task sent to ' + d.name + '. They need to accept it ✓', true);
        });
      } else if (d.rm) {
        if (await confirmSheet('Remove ' + d.name + '?', 'You will no longer be friends. You can add them again later.', 'Remove')) {
          await api('/friends/' + encodeURIComponent(d.rm), { method: 'DELETE' }); reload();
        }
      }
    } catch (e) { msg(e.message); }
  };
};

/* ---------------- Inbox ---------------- */
SCREENS.inbox = function (root, args, sc) {
  root.innerHTML = '<h1>Inbox 📥</h1><div id="ibody"><div class="muted">Loading…</div></div><div id="imsg" class="small"></div>';
  const msg = (t, ok) => { const m = root.querySelector('#imsg'); m.textContent = t || ''; m.className = 'small ' + (ok ? 'ok' : 'err'); };

  function ring(label, pct, color) {
    return '<div style="text-align:center"><div class="ring" style="--p:' + pct + ';--c:' + color + '"><span>' + pct + '%</span></div><div class="muted small">' + label + '</div></div>';
  }

  async function draw() {
    let t, s;
    try { [t, s] = await Promise.all([api('/tasks/inbox'), api('/shares/inbox')]); } catch (e) { msg(e.message); return; }
    const h = [];
    h.push('<div class="card"><div class="bold">Task requests (' + t.incoming.length + ')</div>' +
      (t.incoming.length ? '' : '<div class="muted">Nothing waiting.</div>') +
      t.incoming.map((o) => '<div style="padding:8px 0">' + personRow(o.from) +
        '<div class="bold">' + esc(o.title) + '</div><div class="muted small">' + esc(prettyTime(o.time)) + (o.note ? ' · ' + esc(o.note) : '') + '</div>' +
        '<div class="row gap" style="margin-top:6px"><button class="btn small" data-acc="' + o.id + '">Accept</button>' +
        '<button class="btn ghost small" data-dec="' + o.id + '">Decline</button></div></div>').join('') + '</div>');
    h.push('<div class="card"><div class="bold">Shared with me</div>' +
      (s.shares.length ? '' : '<div class="muted">No one has shared progress yet.</div>') +
      s.shares.map((x) => '<div style="padding:8px 0">' + personRow(x.from, '<span class="muted small">' + esc(ago(x.created_at)) + '</span>') +
        '<div class="rings">' + ring('Tasks', x.data.tasks || 0, 'var(--accent)') + ring('Food', x.data.food || 0, '#ffa726') + ring('Workout', x.data.workout || 0, '#26c6da') + '</div>' +
        '<div class="muted small">🔥 ' + (x.data.streak || 0) + ' day streak · ' + (x.data.kcal || 0) + ' kcal · ' + (x.data.protein || 0) + ' g protein<br>💧 ' +
        ((x.data.water || 0) / 1000).toFixed(1) + ' L · 👟 ' + (x.data.steps || 0) + ' steps · 😴 ' + Math.floor((x.data.sleep || 0) / 60) + 'h ' + ((x.data.sleep || 0) % 60) + 'm</div></div>').join('') + '</div>');
    h.push('<div class="card"><div class="bold">Tasks I sent</div>' +
      (t.sent.length ? '' : '<div class="muted">You haven\'t assigned any tasks.</div>') +
      t.sent.map((o) => personRow(o.to, '<span class="small">' + ({ accepted: '✅ Accepted', declined: '❌ Declined' }[o.status] || '⏳ Waiting') + '</span>') +
        '<div class="muted small" style="margin:-4px 0 6px 58px">' + esc(o.title) + ' · ' + esc(prettyTime(o.time)) + '</div>').join('') + '</div>');
    h.push('<div class="card"><div class="bold">My tasks</div><div class="muted small">Tasks you accepted from friends are saved on this device.</div>' +
      (D.tasks.length ? '' : '<div class="muted" style="margin-top:6px">None yet.</div>') +
      D.tasks.map((k) => '<div class="row" style="padding:6px 0"><div class="grow"><div>' + esc(k.title) + '</div><div class="muted small">' + esc(prettyTime(k.time)) + '</div></div>' +
        '<button class="link" data-del="' + k.id + '">✕</button></div>').join('') + '</div>');
    root.querySelector('#ibody').innerHTML = h.join('');
    window._offers = t.incoming;
  }
  draw();
  sc.every(draw, 30000);

  root.onclick = async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    try {
      if (b.dataset.acc) {
        const o = (window._offers || []).find((x) => String(x.id) === b.dataset.acc);
        await api('/tasks/respond', { method: 'POST', body: { offer_id: Number(b.dataset.acc), accept: true } });
        if (o) { D.tasks.push({ id: uid(), title: o.title + ' · from ' + o.from.name, time: o.time, remind: true }); saveD(); }
        msg('Added to your tasks ✓', true); draw();
      } else if (b.dataset.dec) {
        await api('/tasks/respond', { method: 'POST', body: { offer_id: Number(b.dataset.dec), accept: false } });
        draw();
      } else if (b.dataset.del) {
        D.tasks = D.tasks.filter((k) => String(k.id) !== b.dataset.del); saveD(); draw();
      }
    } catch (e) { msg(e.message); }
  };
};
