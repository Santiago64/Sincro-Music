'use strict';
/* Sincro Music - cliente. Sin frameworks ni build: se edita y se recarga. */

/* ------------------------------ utilidades ------------------------------ */
const $ = (s, r = document) => r.querySelector(s);
function el(tag, opts = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(opts)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids) if (kid != null) e.append(kid);
  return e;
}
const store = {
  get(k, d) { try { const v = localStorage.getItem('sincro.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('sincro.' + k, JSON.stringify(v)); } catch {} },
};
function toast(text, kind) {
  const t = el('div', { class: 'toast' + (kind === 'error' ? ' error' : ''), text });
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 4500);
}
const fmt = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'c' + Math.random().toString(36).slice(2) + Date.now().toString(36));

const EMOJIS = ['🔥', '❤️', '😂', '💀', '👏', '😭', '🤯', '👎'];
const PRESETS = {
  Medianoche: { bg: '#0f1117', panel: '#181b24', text: '#e8eaf0', accent: '#7c5cff', accent2: '#ff5c8a' },
  Neón: { bg: '#0a0a14', panel: '#13132a', text: '#f2f2ff', accent: '#00f0ff', accent2: '#ff2fd6' },
  Atardecer: { bg: '#1b1020', panel: '#2a1730', text: '#fff1e6', accent: '#ff8a3d', accent2: '#ff3d81' },
  Bosque: { bg: '#0e1512', panel: '#16211c', text: '#e7f3ec', accent: '#3ddc97', accent2: '#b8e84a' },
  Océano: { bg: '#0a141f', panel: '#102233', text: '#e6f1fb', accent: '#3da5ff', accent2: '#6df0e0' },
  Claro: { bg: '#f3f4f8', panel: '#ffffff', text: '#1c1f2a', accent: '#6a4cff', accent2: '#e5457a' },
};
function lum(hex) {
  const ch = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
const hex2 = (n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
function mixHex(a, b, k) {
  const c = (h, i) => parseInt(h.slice(i, i + 2), 16);
  return '#' + [1, 3, 5].map((i) => hex2(c(a, i) + (c(b, i) - c(a, i)) * k)).join('');
}
/** Devuelve el color pedido; si no se lee sobre el fondo, lo aclara u oscurece lo justo (en vez de ignorarlo). */
function fitColor(color, bg, min = 3) {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color) || !bg) return null;
  if (contrast(color, bg) >= min) return color;
  const target = lum(bg) < 0.4 ? '#ffffff' : '#000000';
  for (let k = 0.1; k <= 1.001; k += 0.1) {
    const c = mixHex(color, target, k);
    if (contrast(c, bg) >= min) return c;
  }
  return target;
}
const lowContrast = (t) => contrast(t.text, t.bg) < 3 || contrast(t.text, t.panel) < 3;
const DRIFT = 1.2; // segundos de diferencia tolerados antes de resincronizar

/* -------------------------------- estado -------------------------------- */
const S = {
  clientId: store.get('cid', null) || uuid(),
  nick: store.get('nick', ''),
  ws: null,
  intent: null,
  joined: false,
  closing: false,
  retry: 0,
  you: null,
  room: null,
  offset: 0,
  bestRtt: Infinity,
  pingTimer: null,
  ytReady: false,
  player: null,
  playerReady: false,
  curItemId: null,
  lastSeekAt: 0,
  endReported: false,
  errReported: false,
  stuck: 0,
  seeking: false,
  volume: store.get('vol', 80),
  myTheme: store.get('theme', null),
  useMine: store.get('useMine', false),
  themeDraft: null,
  chatColor: store.get('chatColor', null),
  textColor: store.get('textColor', null),
  fsChat: store.get('fsChat', true),
  kbOn: false,
  syncOkAt: 0,
  lastJumpAt: 0,
  nativeControls: store.get('nativeControls', false),
  searchEnabled: false,
  needsCode: false,
  searchCode: store.get('searchCode', null),
  pendingQuery: null,
  chat: [],
  emoteDraft: null,
  packs: { sounds: [], backgrounds: [], fonts: [] },
  muteSounds: store.get('muteSounds', false),
  sentThemeAt: 0,
};
store.set('cid', S.clientId);

/* -------------------------------- vistas -------------------------------- */
function showView(name) {
  $('#view-lobby').classList.toggle('hidden', name !== 'lobby');
  $('#view-room').classList.toggle('hidden', name !== 'room');
}

/** Fondo y tipografía que vienen de la carpeta packs (opcionales dentro del tema). */
function applyPackTheme(t) {
  const root = document.documentElement.style;
  const bg = t.bgImage && S.packs.backgrounds.find((b) => b.name === t.bgImage);
  if (bg) root.setProperty('--bgimg', `url("/packs/backgrounds/${bg.name}.${bg.ext}?v=${encodeURIComponent(bg.v)}")`);
  else root.removeProperty('--bgimg');
  // capa propia para el fondo: no depende de que style.css esté actualizado
  let layer = document.getElementById('pack-bg');
  if (!layer) {
    layer = document.createElement('div'); layer.id = 'pack-bg';
    layer.style.cssText = 'position:fixed;inset:0;z-index:-1;pointer-events:none;background:center/cover no-repeat';
    document.body.prepend(layer);
  }
  layer.style.backgroundImage = bg ? `url("/packs/backgrounds/${bg.name}.${bg.ext}?v=${encodeURIComponent(bg.v)}")` : 'none';
  const f = t.font && S.packs.fonts.find((x) => x.name === t.font);
  let st = document.getElementById('pack-font-style');
  if (f) {
    if (!st) { st = document.createElement('style'); st.id = 'pack-font-style'; document.head.append(st); }
    const css = `@font-face { font-family: "PackFont"; src: url("/packs/fonts/${f.name}.${f.ext}?v=${encodeURIComponent(f.v)}"); font-display: swap; }`;
    if (st.textContent !== css) st.textContent = css;
    root.setProperty('--pack-font', '"PackFont"');
  } else {
    root.removeProperty('--pack-font');
    if (st) st.textContent = '';
  }
}
function applyTheme(t) {
  const root = document.documentElement.style;
  applyPackTheme(t);
  for (const k of ['bg', 'panel', 'text', 'accent', 'accent2']) root.setProperty('--' + k, t[k]);
  // salvavidas: si el texto no se lee sobre el fondo, se usa blanco o negro según corresponda
  if (lowContrast(t)) {
    const darkBg = (lum(t.bg) + lum(t.panel)) / 2 < 0.4;
    root.setProperty('--text', darkBg ? '#ffffff' : '#111111');
  }
}
function effectiveTheme() {
  if (S.useMine && S.myTheme) return S.myTheme;
  if (S.room) return S.room.theme;
  return PRESETS.Medianoche;
}

/* ------------------------------- conexión ------------------------------- */
function wsUrl() {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

function connect(intent) {
  S.closing = false;
  S.intent = intent;
  S.joined = false;
  openSocket();
}

function openSocket() {
  let ws;
  try { ws = new WebSocket(wsUrl()); } catch { return toast(t('room.noConnect'), 'error'); }
  S.ws = ws;
  ws.onopen = () => {
    S.retry = 0;
    hideBanner();
    const i = S.intent;
    if (i.action === 'create') send({ type: 'create', clientId: S.clientId, nick: S.nick, name: i.name, public: i.isPublic, color: S.chatColor, tcolor: S.textColor });
    else send({ type: 'join', clientId: S.clientId, nick: S.nick, code: i.code, color: S.chatColor, tcolor: S.textColor });
    startClockSync();
  };
  ws.onmessage = (e) => {
    let m;
    try { m = JSON.parse(e.data); } catch { return; }
    onMessage(m);
  };
  ws.onclose = () => {
    if (S.ws !== ws) return;
    stopClockSync();
    if (S.closing) return;
    if (!S.joined) {
      toast(t('room.noConnectRoom'), 'error');
      return backToLobby();
    }
    showBanner(t('room.reconnecting'));
    const wait = Math.min(1000 * 2 ** S.retry++, 8000);
    setTimeout(() => {
      if (S.closing || S.ws !== ws) return;
      S.intent = { action: 'join', code: S.room.code };
      openSocket();
    }, wait);
  };
}

function send(obj) {
  if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(obj));
}

function startClockSync() {
  stopClockSync();
  S.bestRtt = Infinity;
  let n = 0;
  const tick = () => {
    send({ type: 'ping', t: Date.now() });
    n++;
  };
  tick();
  S.pingTimer = setInterval(() => { tick(); if (n > 4) { clearInterval(S.pingTimer); S.pingTimer = setInterval(tick, 15000); } }, 300);
}
function stopClockSync() { clearInterval(S.pingTimer); S.pingTimer = null; }

function showBanner(t) { const b = $('#conn-banner'); b.textContent = t; b.classList.remove('hidden'); }
function hideBanner() { $('#conn-banner').classList.add('hidden'); }

function backToLobby() {
  S.closing = true;
  if (S.ws) { try { S.ws.close(); } catch {} }
  S.ws = null; S.room = null; S.you = null; S.joined = false; S.curItemId = null;
  if (S.playerReady) { try { S.player.stopVideo(); } catch {} }
  history.replaceState(null, '', location.pathname);
  applyTheme(PRESETS.Medianoche);
  S.chat = [];
  $('#chat-log').replaceChildren();
  $('#fs-chat-log').replaceChildren();
  $('#emote-picker').classList.add('hidden');
  hideResults();
  showView('lobby');
  refreshPublicRooms();
}

/* ------------------------------- mensajes ------------------------------- */
function onMessage(m) {
  switch (m.type) {
    case 'pong': {
      const t1 = Date.now();
      const rtt = t1 - m.t;
      if (rtt <= S.bestRtt) { S.bestRtt = rtt; S.offset = m.s + rtt / 2 - t1; }
      break;
    }
    case 'room': {
      const first = !S.joined;
      const prevTheme = S.room && JSON.stringify(S.room.theme);
      S.joined = true;
      S.room = m.room;
      if (!first && prevTheme && prevTheme !== JSON.stringify(m.room.theme)) {
        if (Date.now() - S.sentThemeAt > 3000) toast(S.useMine ? t('room.themeChangedMine') : t('room.themeChanged'));
      }
      S.you = m.you;
      if (first) enterRoomView();
      renderRoom();
      syncPlayer();
      break;
    }
    case 'history':
      S.chat = [];
      $('#chat-log').replaceChildren();
      $('#fs-chat-log').replaceChildren();
      (m.chat || []).forEach(addChat);
      break;
    case 'chat': addChat(m.msg); break;
    case 'sound': playSound(m); break;
    case 'reaction':
      floatEmoji(m.emoji, m.nick);
      if (S.room) { S.room.reactions = m.counts; renderReactions(); }
      break;
    case 'error':
      toast(m.key ? t('err.' + m.key) : (m.message || t('err.generic')), 'error');
      if (!S.joined && ['notfound', 'banned', 'full', 'nick', 'rate'].includes(m.code)) backToLobby();
      break;
    case 'kicked':
      toast(t('room.kicked'), 'error');
      backToLobby();
      break;
  }
}

function enterRoomView() {
  history.replaceState(null, '', '#' + S.room.code);
  showView('room');
  initPlayer();
  setTimeout(() => { if (!S.ytReady) showBanner(t('room.noPlayer')); }, 9000);
}

/* ------------------------------ permisos ------------------------------- */
const me = () => S.room && S.room.members.find((x) => x.id === S.you);
const isHost = () => me() && me().role === 'host';
const canControl = () => me() && (me().role === 'host' || me().role === 'admin');
const canQueue = () => canControl() || (S.room && S.room.settings.everyoneQueue);

/* ------------------------------- render -------------------------------- */
function renderRoom() {
  const r = S.room;
  $('#room-title').textContent = r.name;
  $('#room-badge').textContent = r.isPublic ? t('room.public') : t('room.private');
  $('#room-code').textContent = r.code;
  $('#btn-settings').classList.toggle('hidden', !isHost());
  $('#set-everyone').checked = !!r.settings.everyoneQueue;
  $('#set-emotes').checked = !!r.settings.everyoneEmotes;
  if (!S.themeDraft) applyTheme(effectiveTheme());
  renderMembers();
  renderQueue();
  renderHistory();
  renderNowPlaying();
  buildReactBar();
  renderReactions();
  renderEmotes();
  if (S.player && S.nativeControls && S.kbOn !== kbEnabled()) recreatePlayer(); // cambió su rol: el teclado de YouTube se activa o desactiva
}

function roleBadge(role) { return role === 'host' ? '👑' : role === 'admin' ? '⭐' : ''; }

function renderMembers() {
  const r = S.room;
  const list = $('#member-list');
  list.replaceChildren();
  const order = { host: 0, admin: 1, member: 2 };
  const sorted = [...r.members].sort((a, b) => order[a.role] - order[b.role]);
  $('#member-count').textContent = `(${r.members.filter((m) => m.online).length})`;
  const myRole = me() && me().role;
  for (const m of sorted) {
    const acts = el('div', { class: 'acts' });
    if (m.id !== S.you && m.role !== 'host') {
      if (myRole === 'host') {
        acts.append(
          el('button', { class: 'mini', title: m.role === 'admin' ? t('members.removeAdmin') : t('members.makeAdmin'), text: m.role === 'admin' ? '⭐−' : '⭐+', onclick: () => send({ type: 'setRole', target: m.id, admin: m.role !== 'admin' }) }),
          el('button', { class: 'mini', title: t('members.giveHost'), text: '👑', onclick: () => confirm(t('members.confirmHost', { nick: m.nick })) && send({ type: 'transferHost', target: m.id }) }),
        );
      }
      if (myRole === 'host' || (myRole === 'admin' && m.role === 'member')) {
        acts.append(el('button', { class: 'mini danger', title: t('members.kick'), text: '🚫', onclick: () => confirm(t('members.confirmKick', { nick: m.nick })) && send({ type: 'kick', target: m.id }) }));
      }
    }
    const col = fitColor(m.color, effectiveTheme().panel);
    const n = el('div', { class: 'n', style: col ? `color:${col}` : null }, document.createTextNode(m.nick + (m.id === S.you ? ' ' + t('room.you') : '')), el('i', { text: roleBadge(m.role) }));
    list.append(el('li', { class: m.online ? '' : 'offline' }, n, acts));
  }
}

function renderQueue() {
  const r = S.room;
  const list = $('#queue-list');
  list.replaceChildren();
  $('#queue-count').textContent = r.queue.length ? `(${r.queue.length})` : '';
  const ctl = canControl();
  r.queue.forEach((it, i) => {
    const li = el('li', { draggable: ctl ? 'true' : null },
      ctl ? el('span', { class: 'grip', title: t('queue.drag'), text: '⋮⋮' }) : null,
      el('img', { src: `https://i.ytimg.com/vi/${encodeURIComponent(it.videoId)}/default.jpg`, alt: '', loading: 'lazy', draggable: 'false' }),
      el('div', { class: 't' }, el('div', { text: it.title }), el('div', { text: t('np.addedBy', { nick: it.by }) })),
    );
    if (ctl) {
      li.append(
        el('button', { class: 'mini', title: t('queue.moveNext'), text: '⏫', onclick: () => send({ type: 'move', itemId: it.id, index: 0 }) }),
        el('button', { class: 'mini', title: t('queue.playNow'), text: '▶', onclick: () => send({ type: 'playNow', itemId: it.id }) }),
        el('button', { class: 'mini danger', title: t('queue.remove'), text: '✕', onclick: () => send({ type: 'remove', itemId: it.id }) }),
      );
      // arrastrar y soltar para reordenar
      const isAfter = (e) => { const b = li.getBoundingClientRect(); return e.clientY > b.top + b.height / 2; };
      li.addEventListener('dragstart', (e) => {
        S.dragId = it.id;
        li.classList.add('dragging');
        if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', it.id); } catch {} }
      });
      li.addEventListener('dragend', () => { S.dragId = null; clearDropMarks(); li.classList.remove('dragging'); });
      li.addEventListener('dragover', (e) => {
        if (!S.dragId) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        clearDropMarks();
        li.classList.add(isAfter(e) ? 'drop-after' : 'drop-before');
      });
      li.addEventListener('drop', (e) => {
        if (!S.dragId) return;
        e.preventDefault();
        const from = S.room.queue.findIndex((x) => x.id === S.dragId);
        let target = i + (isAfter(e) ? 1 : 0);
        if (from >= 0 && from < target) target--; // al sacar el original, los de abajo suben un lugar
        clearDropMarks();
        if (from >= 0 && target !== from) send({ type: 'move', itemId: S.dragId, index: target });
        S.dragId = null;
      });
    }
    list.append(li);
  });
  if (!r.queue.length) list.append(el('li', { class: 'muted', text: t('queue.empty') }));
  const form = $('#add-form');
  const note = $('#add-note');
  form.classList.toggle('hidden', !canQueue());
  note.classList.toggle('hidden', canQueue());
  note.textContent = t('queue.noPerm');
  $('#idle-hint').textContent = canQueue() ? t('room.hintCanQueue') : t('room.hintWait');
}

function clearDropMarks() {
  document.querySelectorAll('#queue-list .drop-before, #queue-list .drop-after').forEach((n) => n.classList.remove('drop-before', 'drop-after'));
}

function renderHistory() {
  const r = S.room;
  const list = $('#history-list');
  list.replaceChildren();
  const playing = r.current && r.current.videoId;
  const items = (r.history || []).filter((h) => h.videoId !== playing);
  $('#history-count').textContent = items.length ? `(${items.length})` : '';
  for (const h of items) {
    const li = el('li', {},
      el('img', { src: `https://i.ytimg.com/vi/${encodeURIComponent(h.videoId)}/default.jpg`, alt: '', loading: 'lazy' }),
      el('div', { class: 't' }, el('div', { text: h.title }), el('div', { text: t('np.addedBy', { nick: h.by }) })),
    );
    if (canControl()) li.append(el('button', { class: 'mini', title: t('queue.playNow'), text: '▶', onclick: () => send({ type: 'playFromHistory', itemId: h.id }) }));
    if (canQueue()) {
      li.append(
        el('button', { class: 'mini', title: t('queue.addEnd'), text: t('queue.btnEnd'), onclick: () => send({ type: 'queueFromHistory', itemId: h.id }) }),
        el('button', { class: 'mini', title: t('queue.addNext'), text: t('queue.btnNext'), onclick: () => send({ type: 'queueFromHistory', itemId: h.id, next: true }) }),
      );
    }
    list.append(li);
  }
  if (!items.length) list.append(el('li', { class: 'muted', text: t('history.empty') }));
}

function renderNowPlaying() {
  const r = S.room;
  const cur = r.current;
  $('#np-title').textContent = cur ? cur.title : '—';
  $('#fs-title').textContent = cur ? cur.title : '';
  $('#np-by').textContent = cur ? t('np.addedBy', { nick: cur.by }) : '';
  $('#idle').classList.toggle('hidden', !!cur);
  const ctl = canControl();
  const pp = $('#btn-playpause');
  pp.textContent = r.playing ? '⏸' : '▶';
  pp.disabled = !ctl || !cur;
  $('#btn-next').disabled = !ctl || !cur;
  $('#seek').disabled = !ctl || !cur;
  pp.title = ctl ? t('np.playPause') : t('np.onlyCtl');
}

const emoteByKey = (key) => {
  const m = typeof key === 'string' && key.match(/^:([a-z0-9_]{2,20}):$/);
  return m && S.room ? (S.room.emotes || []).find((e) => e.name === m[1]) : null;
};
function reactionNode(key, extraClass) {
  const e = emoteByKey(key);
  if (e) return el('img', { class: 'emote' + (extraClass ? ' ' + extraClass : ''), src: emoteUrl(e), alt: key });
  return document.createTextNode(key);
}

function renderReactions() {
  const box = $('#react-counts');
  box.replaceChildren();
  const rc = (S.room && S.room.reactions) || {};
  const keys = [...EMOJIS, ...Object.keys(rc).filter((k) => !EMOJIS.includes(k)).sort()];
  for (const k of keys) {
    if (!rc[k]) continue;
    if (!EMOJIS.includes(k) && !emoteByKey(k)) continue;
    box.append(el('span', {}, reactionNode(k), document.createTextNode(' ' + rc[k])));
  }
}

let reactLast = 0;
let reactSig = null;
/** Botones de reacción: los emojis de siempre + los emotes de la sala. Se rearma solo si cambian los emotes. */
function buildReactBar() {
  const list = (S.room && S.room.emotes) || [];
  const sig = list.map((e) => e.name + e.v).join('|');
  if (sig === reactSig) return;
  reactSig = sig;
  for (const sel of ['#react-bar', '#fs-react']) {
    const bar = $(sel);
    bar.replaceChildren();
    const keys = [...EMOJIS, ...list.map((e) => ':' + e.name + ':')];
    for (const k of keys) {
      const b = el('button', { title: EMOJIS.includes(k) ? t('np.react') : k, onclick: () => {
        if (Date.now() - reactLast < 150) return;
        reactLast = Date.now();
        send({ type: 'react', emoji: k });
      } });
      b.append(reactionNode(k));
      bar.append(b);
    }
  }
}

function floatEmoji(emoji, nick) {
  const layer = $('#float-layer');
  const f = el('div', { class: 'float', style: `left:${8 + Math.random() * 80}%` }, reactionNode(emoji, 'float-emote'), el('small', { text: nick }));
  layer.append(f);
  setTimeout(() => f.remove(), 2600);
  while (layer.children.length > 40) layer.firstChild.remove();
}

/* --------------------------------- chat --------------------------------- */
function nickColor(nick) {
  let h = 0;
  for (const c of nick) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 70% 62%)`;
}
const hhmm = (ms) => {
  const d = new Date(ms || Date.now());
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
};
function sysText(msg) {
  if (!msg.key) return msg.text || '';
  const p = msg.params || {};
  let out = t('sys.' + msg.key, p);
  if (msg.key === 'playlist' && p.skipped) out += t('sys.playlistSkipped', p);
  return out;
}
const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Regex que reconoce @nick de la gente de la sala (y @todos). Los nicks más largos van primero. */
function mentionRegex() {
  const nicks = ((S.room && S.room.members) || []).map((m) => m.nick).filter(Boolean).sort((a, b) => b.length - a.length).map(escRe);
  return new RegExp('@(' + [...nicks, 'todos', 'all', 'everyone'].join('|') + ')(?![\\p{L}\\p{N}_])', 'giu');
}
const isMeMention = (name) => {
  const n = String(name).toLowerCase();
  return ['todos', 'all', 'everyone'].includes(n) || n === String((me() || {}).nick || '').toLowerCase();
};
/** ¿Este mensaje te menciona (y no lo escribiste vos)? */
function mentionsMe(msg) {
  if (!S.room || msg.system || msg.pid === S.you) return false;
  for (const m of String(msg.text || '').matchAll(mentionRegex())) if (isMeMention(m[1])) return true;
  return false;
}
/** Convierte :nombre: en la imagen del emote y @nick en mención; el resto va como texto (nunca como HTML). */
function richText(text) {
  const frag = document.createDocumentFragment();
  const emotes = new Map(((S.room && S.room.emotes) || []).map((e) => [e.name, e]));
  const parts = [];
  for (const m of text.matchAll(/:([a-z0-9_]{2,20}):/g)) {
    const e = emotes.get(m[1]);
    if (e) parts.push({ i: m.index, len: m[0].length, node: el('img', { class: 'emote', src: emoteUrl(e), alt: ':' + e.name + ':', title: ':' + e.name + ':' }) });
  }
  for (const m of text.matchAll(mentionRegex())) parts.push({ i: m.index, len: m[0].length, node: el('span', { class: 'at' + (isMeMention(m[1]) ? ' me' : ''), text: m[0] }) });
  parts.sort((a, b) => a.i - b.i);
  let last = 0;
  for (const p of parts) {
    if (p.i < last) continue;
    if (p.i > last) frag.append(document.createTextNode(text.slice(last, p.i)));
    frag.append(p.node);
    last = p.i + p.len;
  }
  if (last < text.length) frag.append(document.createTextNode(text.slice(last)));
  return frag;
}
const emoteUrl = (e) => `/emote/${S.room.code}/${e.name}.${['gif', 'webp'].includes(e.ext) ? e.ext : 'png'}?v=${encodeURIComponent(e.v)}`;

function appendTo(log, msg, mine) {
  const near = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  log.append(chatNode(msg));
  while (log.children.length > 200) log.firstChild.remove();
  if (near || mine) log.scrollTop = log.scrollHeight;
}
function addChat(msg) {
  if (S.joined && mentionsMe(msg)) pingMention();
  S.chat.push(msg);
  while (S.chat.length > 200) S.chat.shift();
  const mine = !!(S.room && msg.pid === S.you);
  appendTo($('#chat-log'), msg, mine);
  appendTo($('#fs-chat-log'), msg, mine); // el chat que se ve en pantalla completa
}
function chatNode(msg) {
  const time = el('span', { class: 'time', text: hhmm(msg.t) });
  if (msg.system) return el('div', { class: 'sys' }, time, document.createTextNode(sysText(msg)));
  // colores elegidos por la persona (nombre y texto por separado); si no se leen sobre el fondo, se ajustan
  const panel = effectiveTheme().panel;
  const nickCol = fitColor(msg.color, panel) || nickColor(msg.nick);
  const textCol = fitColor(msg.tcolor, panel);
  const body = el('span', { class: 'body', style: textCol ? `color:${textCol}` : null });
  body.append(richText(msg.text));
  return el('div', { class: 'msg' + (mentionsMe(msg) ? ' mention' : '') },
    time,
    el('b', { style: `color:${nickCol}`, text: msg.nick }),
    document.createTextNode(': '),
    body);
}
function rebuildChat() {
  for (const log of [$('#chat-log'), $('#fs-chat-log')]) {
    log.replaceChildren(...S.chat.map(chatNode));
    log.scrollTop = log.scrollHeight;
  }
}

/* ------------------------------- soundboard ------------------------------- */
function renderSoundPicker() {
  const box = $('#sound-picker');
  if (!box) return;
  box.replaceChildren();
  for (const snd of S.packs.sounds) {
    box.append(el('button', { type: 'button', class: 'mini', title: snd.name, text: snd.name.replace(/_/g, ' '), onclick: () => send({ type: 'sound', name: snd.name }) }));
  }
  if (!S.packs.sounds.length) box.append(el('div', { class: 'muted', text: t('sound.none') }));
  const sn = issuesNode(['sounds']);
  if (sn) box.append(sn);
  box.append(el('button', { type: 'button', class: 'mini ghost manage', text: S.muteSounds ? t('sound.unmute') : t('sound.mute'), onclick: () => {
    S.muteSounds = !S.muteSounds;
    store.set('muteSounds', S.muteSounds);
    renderSoundPicker();
  } }));
}
function playSound(m) {
  if (S.muteSounds) return;
  toast(t('sound.played', { nick: m.nick, name: String(m.name).replace(/_/g, ' ') }));
  try {
    const a = new Audio(`/packs/sounds/${encodeURIComponent(m.name)}.${encodeURIComponent(m.ext)}?v=${encodeURIComponent(m.v || '')}`);
    a.volume = 0.8;
    a.play().catch(() => {});
  } catch { /* el navegador bloqueó el audio */ }
}
/** Pitido corto cuando te mencionan (sin archivos; respeta "silenciar sonidos"). */
function pingMention() {
  if (S.muteSounds) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
    o.connect(g).connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + 0.27);
    o.onended = () => ctx.close();
  } catch { /* sin audio */ }
}

/* -------------------------------- emotes -------------------------------- */
const canEmote = () => canControl() || (S.room && S.room.settings.everyoneEmotes);

function renderEmotes() {
  const picker = $('#emote-picker');
  picker.replaceChildren();
  const list = (S.room && S.room.emotes) || [];
  for (const e of list) {
    picker.append(el('button', { type: 'button', class: 'emote-pick', title: ':' + e.name + ':', onclick: () => {
      const inp = $('#chat-input');
      inp.value = (inp.value + (inp.value && !/\s$/.test(inp.value) ? ' ' : '') + ':' + e.name + ': ').slice(0, 300);
      inp.focus();
    } }, el('img', { class: 'emote', src: emoteUrl(e), alt: ':' + e.name + ':' })));
  }
  if (!list.length) picker.append(el('div', { class: 'muted', text: t('emote.none') }));
  picker.append(el('button', { type: 'button', class: 'mini manage', text: t('emote.manage'), onclick: () => { picker.classList.add('hidden'); openEmoteDialog(); } }));
  // lista dentro del diálogo
  const ul = $('#emote-list');
  ul.replaceChildren();
  for (const e of list) {
    ul.append(el('li', {},
      el('img', { class: 'emote big', src: emoteUrl(e), alt: '' }),
      el('div', { class: 't' }, el('div', { text: ':' + e.name + ':' }), el('div', { class: 'muted', text: t('emote.byLabel', { nick: e.by }) })),
      canControl() ? el('button', { class: 'mini danger', title: t('emote.remove'), text: '✕', onclick: () => send({ type: 'removeEmote', name: e.name }) }) : null));
  }
  $('#emote-admin-form').classList.toggle('hidden', !canEmote());
  $('#emote-noperm').classList.toggle('hidden', !!canEmote());
}

function openEmoteDialog() {
  $('#emote-file').value = '';
  $('#emote-name').value = '';
  $('#emote-preview').classList.add('hidden');
  S.emoteDraft = null;
  renderEmotes();
  showPackIssues();
  $('#emote-dialog').showModal();
}

/** Achica el PNG en el navegador (máx. 96 px; si pesa mucho, 64 y 48) y devuelve el base64 sin el prefijo. */
function shrinkPng(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      for (const max of [96, 64, 48]) {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k));
        c.height = Math.max(1, Math.round(img.height * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const b64 = c.toDataURL('image/png').split(',')[1] || '';
        if (b64.length <= 54000) return resolve(b64);
      }
      reject(new Error(t('emote.tooBig')));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(t('emote.readFail'))); };
    img.src = url;
  });
}

const GIF_MAX = 300 * 1024; // igual que el servidor
const GIF_SIDE = 512;
/** Lee un GIF animado sin tocarlo (achicarlo en el navegador le sacaría la animación). Devuelve {data, fmt:'gif', src}. */
function readGif(file) {
  return new Promise((resolve, reject) => {
    if (file.size > GIF_MAX) return reject(new Error(t('emote.gifTooBig', { kb: Math.round(file.size / 1024) })));
    const fr = new FileReader();
    fr.onerror = () => reject(new Error(t('emote.readFail')));
    fr.onload = () => {
      const url = String(fr.result || '');
      const img = new Image();
      img.onload = () => {
        if (img.width > GIF_SIDE || img.height > GIF_SIDE) return reject(new Error(t('emote.gifSide', { w: img.width, h: img.height })));
        resolve({ data: url.split(',')[1] || '', fmt: 'gif', src: url });
      };
      img.onerror = () => reject(new Error(t('emote.readFail')));
      img.src = url;
    };
    fr.readAsDataURL(file);
  });
}

function buildEmoteUi() {
  $('#btn-emote').addEventListener('click', () => $('#emote-picker').classList.toggle('hidden'));
  $('#emote-close').addEventListener('click', () => $('#emote-dialog').close());
  $('#emote-file').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    S.emoteDraft = null;
    $('#emote-preview').classList.add('hidden');
    if (!f) return;
    if (f.type !== 'image/png' && f.type !== 'image/gif') { e.target.value = ''; return toast(t('emote.onlyPng'), 'error'); }
    if (!$('#emote-name').value) $('#emote-name').value = f.name.replace(/\.(png|gif)$/i, '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20);
    try {
      const p = $('#emote-preview');
      if (f.type === 'image/gif') {
        const g = await readGif(f);
        S.emoteDraft = { data: g.data, fmt: 'gif' };
        p.src = g.src;
      } else {
        S.emoteDraft = { data: await shrinkPng(f), fmt: 'png' };
        p.src = 'data:image/png;base64,' + S.emoteDraft.data;
      }
      p.classList.remove('hidden');
    } catch (err) { e.target.value = ''; toast(err.message, 'error'); }
  });
  $('#emote-upload').addEventListener('click', () => {
    const name = $('#emote-name').value.trim().toLowerCase();
    if (!/^[a-z0-9_]{2,20}$/.test(name)) return toast(t('emote.badName'), 'error');
    if (!S.emoteDraft) return toast(t('emote.onlyPng'), 'error');
    send({ type: 'addEmote', name, data: S.emoteDraft.data, fmt: S.emoteDraft.fmt });
    toast(t('emote.added', { name }));
    $('#emote-file').value = '';
    $('#emote-name').value = '';
    $('#emote-preview').classList.add('hidden');
    S.emoteDraft = null;
  });
  $('#set-emotes').addEventListener('change', (e) => send({ type: 'settings', everyoneEmotes: e.target.checked }));
  $('#btn-key').addEventListener('click', () => openCodeDialog());
  $('#access-ok').addEventListener('click', submitAccessCode);
  $('#access-code').addEventListener('keydown', (e) => e.key === 'Enter' && submitAccessCode());
  $('#access-copylink').addEventListener('click', async () => {
    if (!S.searchCode) return;
    const base = ['localhost', '127.0.0.1'].includes(location.hostname) && S.publicUrl ? S.publicUrl : location.origin;
    const link = base + '/#k=' + encodeURIComponent(S.searchCode);
    try { await navigator.clipboard.writeText(link); toast(t('access.linkCopied')); } catch { toast(link); }
  });
  $('#access-cancel').addEventListener('click', () => { S.pendingQuery = null; $('#code-dialog').close(); });
  $('#access-forget').addEventListener('click', () => {
    S.searchCode = null;
    store.set('searchCode', null);
    $('#code-dialog').close();
    updateAddPlaceholder();
    toast(t('access.forgot'));
  });
}

/* --------------------------------- idioma -------------------------------- */
function setLanguage(lang) {
  if (!DICT[lang]) return;
  LANG = lang;
  store.set('lang', lang);
  reactSig = null;
  applyStaticI18n();
  updateAddPlaceholder();
  if (S.room) { renderRoom(); rebuildChat(); }
  refreshPublicRooms();
  syncDiscordLang();
}

/* ------------------------- reproductor de YouTube ------------------------ */
window.onYouTubeIframeAPIReady = () => {
  S.ytReady = true;
  if (S.room) initPlayer();
};

// el teclado de YouTube (flechas, "Saltar adelante" de Premium, Enter) solo se activa para quien controla la sala:
// si adelanta el video, se adelanta para todos. Para el resto sigue desactivado.
const kbEnabled = () => S.nativeControls && canControl();

function initPlayer() {
  if (S.player || !S.ytReady || !window.YT || !YT.Player) return;
  S.kbOn = kbEnabled();
  // Cada reproductor sabe quién es: si llega un aviso de uno viejo (ya reemplazado), se ignora.
  const pl = new YT.Player('player', {
    width: '100%',
    height: '100%',
    playerVars: { controls: S.nativeControls ? 1 : 0, disablekb: S.kbOn ? 0 : 1, fs: 0, rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3, origin: location.origin },
    events: {
      onReady: () => { if (S.player !== pl) return; S.playerReady = true; S.syncOkAt = Date.now(); S.player.setVolume(S.volume); hideBanner(); syncPlayer(); },
      onStateChange: (e) => { if (S.player === pl) onPlayerState(e); },
      onError: (e) => { if (S.player === pl) onPlayerError(e); },
    },
  });
  S.player = pl;
}

function serverNow() { return Date.now() + S.offset; }
function targetPos() {
  const r = S.room;
  if (!r || !r.current) return 0;
  return r.playing ? r.pos + (serverNow() - r.at) / 1000 : r.pos;
}

function syncPlayer() {
  if (!S.playerReady || !S.room) return;
  const r = S.room;
  const p = S.player;
  if (!r.current) {
    if (S.curItemId) { try { p.stopVideo(); } catch {} S.curItemId = null; }
    $('#unlock').classList.add('hidden');
    return;
  }
  const t = targetPos();
  if (S.curItemId !== r.current.id) {
    S.curItemId = r.current.id;
    S.endReported = false;
    S.errReported = false;
    S.stuck = 0;
    S.syncOkAt = Date.now();
    const opts = { videoId: r.current.videoId, startSeconds: t };
    if (r.playing) p.loadVideoById(opts); else p.cueVideoById(opts);
    return;
  }
  const st = p.getPlayerState();
  const cur = p.getCurrentTime ? p.getCurrentTime() : 0;
  try { if (p.getPlaybackRate && p.getPlaybackRate() !== 1) p.setPlaybackRate(1); } catch {} // la velocidad rompería la sincronización
  if (r.playing) {
    if (st === 0) return; // terminó acá; esperamos que el servidor avance
    if (st === 2 && S.nativeControls) {
      p.playVideo(); // pausó con los controles de YouTube: la sala lo devuelve a su punto
    } else if (st === 2 || st === 5 || st === -1) {
      p.playVideo();
      S.stuck++;
    } else {
      S.stuck = 0;
    }
    if (Math.abs(cur - t) > DRIFT && Date.now() - S.lastSeekAt > 2500 && (st === 1 || st === 3 || st === 2)) {
      p.seekTo(t, true);
      S.lastSeekAt = Date.now();
    }
  } else {
    if (st === 1 || st === 3) p.pauseVideo();
    if (Math.abs(cur - t) > 0.8 && Date.now() - S.lastSeekAt > 800) {
      p.seekTo(t, true);
      S.lastSeekAt = Date.now();
    }
    S.stuck = 0;
  }
  $('#unlock').classList.toggle('hidden', !(r.playing && S.stuck >= 2));
}

function onPlayerState(e) {
  if (!S.room || !S.room.current) return;
  const PS = YT.PlayerState;
  if (e.data === PS.ENDED && !S.endReported) {
    S.endReported = true;
    send({ type: 'ended', itemId: S.curItemId });
  }
  if (e.data === PS.PLAYING) {
    S.stuck = 0;
    $('#unlock').classList.add('hidden');
    if (S.room.current.titleUnknown) {
      try {
        const title = S.player.getVideoData().title;
        if (title) send({ type: 'setTitle', itemId: S.curItemId, title });
      } catch {}
    }
  }
}

function onPlayerError(e) {
  if (!S.room || !S.room.current || S.errReported) return;
  S.errReported = true;
  toast(t('player.cantPlay'), 'error');
  send({ type: 'trackError', itemId: S.curItemId, code: e.data });
}

function updateProgress() {
  if (!S.room || !S.room.current) { $('#time').textContent = '0:00 / 0:00'; $('#seek').value = 0; return; }
  let dur = 0;
  try { dur = (S.playerReady && S.player.getDuration()) || 0; } catch {}
  const pos = Math.min(targetPos(), dur || Infinity);
  $('#time').textContent = `${fmt(pos)} / ${fmt(dur)}`;
  if (!S.seeking && dur) $('#seek').value = Math.round((pos / dur) * 1000);
}

/* ------------------- controles de YouTube (CC / calidad) ------------------- */
function applyNativeControlsUi() {
  $('#player-shield').classList.toggle('open', S.nativeControls);
  $('.player-wrap').classList.toggle('native', S.nativeControls);
  $('#btn-yt').classList.toggle('active', S.nativeControls);
}
function setNativeControls(on) {
  S.nativeControls = on;
  store.set('nativeControls', on);
  applyNativeControlsUi();
  if (!S.player) return;
  recreatePlayer();
  if (on) {
    toast(t('player.ytOn'));
    if (canControl()) toast(t('player.ytOnCtl'));
  }
}
/** Los controles y el teclado se definen al crear el reproductor: se vuelve a crear y la sala lo deja en el mismo punto. */
function recreatePlayer() {
  const old = S.player;
  S.player = null;
  S.playerReady = false;
  S.curItemId = null;
  // Mientras el reproductor carga, la API de YouTube todavía no tiene destroy(): fallaba en silencio y el iframe viejo quedaba
  // apilado encima del nuevo (controles que no responden, audio doble). Por eso, además, se saca del DOM a mano todo lo que haya.
  try { if (old && old.destroy) old.destroy(); } catch {}
  document.querySelectorAll('.player-wrap > iframe, .player-wrap > #player').forEach((n) => n.remove());
  $('.player-wrap').prepend(el('div', { id: 'player' }));
  initPlayer();
}

/** Quien controla la sala adelanta el video con los controles/teclado de YouTube (flechas, "Saltar adelante"): se avisa a la sala.
 *  Solo hacia adelante: un retroceso se confundiría con el lag de una pausa por buffering y atrasaría a todos. */
function checkJump() {
  if (!S.playerReady || !S.room || !S.room.current || !S.room.playing || !S.nativeControls || !canControl()) return;
  if (S.curItemId !== S.room.current.id || !isFinite(S.bestRtt)) return;
  const now = Date.now();
  if (now - S.syncOkAt < 6000 || now - S.lastJumpAt < 3000) return;
  let st, cur;
  try { st = S.player.getPlayerState(); cur = S.player.getCurrentTime(); } catch { return; }
  if (st !== 1) return;
  if (cur - targetPos() > 3) {
    S.lastJumpAt = now;
    S.lastSeekAt = now;
    send({ type: 'seek', pos: cur });
  }
}

/* ------------------------- agregar: links, playlists y búsqueda ------------------------- */
const looksLikeLink = (v) => /^(https?:\/\/|www\.|m\.youtube|music\.youtube|youtube\.com|youtu\.be)/i.test(v) || /^[\w-]{11}$/.test(v);

function parseListInfo(v) {
  let u;
  try { u = new URL(/^https?:\/\//i.test(v) ? v : 'https://' + v); } catch { return null; }
  const list = u.searchParams.get('list');
  if (!list || !/^[\w-]{10,64}$/.test(list)) return null;
  const hasVideo = !!u.searchParams.get('v') || /^\/(shorts|embed|live)\//.test(u.pathname) || (u.hostname === 'youtu.be' && u.pathname.length > 1);
  return { list, hasVideo, isMix: /^RD/.test(list) }; // los "Mix" automáticos no se pueden leer enteros
}

/** Lee los videos de una playlist con el propio reproductor de YouTube (sin API key ni cuota). */
function fetchPlaylistIds(listId) {
  return new Promise((resolve, reject) => {
    if (!S.ytReady || !window.YT || !YT.Player) return reject(new Error(t('add.ytNotReady')));
    const holder = el('div', { style: 'position:fixed;left:0;bottom:0;width:220px;height:220px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1' });
    const inner = el('div');
    holder.append(inner);
    document.body.append(holder);
    let done = false;
    let p = null;
    let timer = null;
    const finish = (fn, val) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { p && p.destroy(); } catch {}
      holder.remove();
      fn(val);
    };
    timer = setTimeout(() => finish(reject, new Error(t('add.listFail'))), 12000);
    p = new YT.Player(inner, {
      width: 220,
      height: 220,
      playerVars: { listType: 'playlist', list: listId, controls: 0, origin: location.origin },
      events: {
        onStateChange: (e) => {
          if (e.data !== 5 && e.data !== 1) return;
          let ids = [];
          try { ids = e.target.getPlaylist() || []; } catch {}
          if (ids.length) finish(resolve, ids);
        },
        onReady: (e) => {
          // algunos navegadores no avisan el cambio de estado: se sondea la lista unos segundos
          let tries = 0;
          const poll = setInterval(() => {
            if (done) return clearInterval(poll);
            let ids = [];
            try { ids = e.target.getPlaylist() || []; } catch {}
            if (ids.length) { clearInterval(poll); finish(resolve, ids); }
            else if (++tries > 20) clearInterval(poll);
          }, 500);
        },
        onError: () => finish(reject, new Error(t('add.listFail2'))),
      },
    });
  });
}

/** Pide los videos de la playlist al servidor (rápido y sin depender del reproductor). null si no pudo. */
async function fetchPlaylistFromServer(listId) {
  try {
    const j = await (await fetch('/api/playlist?list=' + encodeURIComponent(listId), { cache: 'no-store' })).json();
    return j && Array.isArray(j.ids) && j.ids.length ? j.ids : null;
  } catch { return null; }
}

async function addPlaylist(listId, next) {
  toast(t('add.reading'));
  try {
    const ids = (await fetchPlaylistFromServer(listId)) || (await fetchPlaylistIds(listId));
    send({ type: 'addMany', ids: ids.slice(0, 50), next });
    if (ids.length > 50) toast(t('add.listTrunc', { n: ids.length }));
  } catch (e) {
    toast(e.message, 'error');
  }
}

const resultsBox = () => $('#search-results');
function hideResults() { resultsBox().classList.add('hidden'); resultsBox().replaceChildren(); }

function showPlaylistChoice(url, listId, next) {
  const box = resultsBox();
  box.classList.remove('hidden');
  box.replaceChildren(el('div', { class: 'choice' },
    el('div', { text: t('add.choice') }),
    el('div', { class: 'row' },
      el('button', { class: 'primary', text: t('add.onlyVideo'), onclick: () => { send({ type: 'add', url, next }); $('#add-url').value = ''; hideResults(); } }),
      el('button', { text: t('add.wholeList'), onclick: () => { addPlaylist(listId, next); $('#add-url').value = ''; hideResults(); } }),
      el('button', { class: 'ghost', text: t('add.cancel'), onclick: hideResults }),
    ),
  ));
}

async function runSearch(q) {
  const box = resultsBox();
  box.classList.remove('hidden');
  box.replaceChildren(el('div', { class: 'head', text: t('search.searching') }));
  let data;
  try {
    const headers = S.searchCode ? { 'X-Access-Code': S.searchCode } : {};
    data = await (await fetch('/api/search?q=' + encodeURIComponent(q), { cache: 'no-store', headers })).json();
  } catch {
    data = { error: 'failed' };
  }
  if (data.error === 'auth') {
    hideResults();
    S.searchCode = null;
    store.set('searchCode', null);
    S.pendingQuery = q;
    return openCodeDialog(t('search.err.auth'));
  }
  if (data.error) {
    hideResults();
    return toast(t('search.err.' + (['quota', 'rate', 'short', 'disabled'].includes(data.error) ? data.error : 'failed')), 'error');
  }
  box.replaceChildren(el('div', { class: 'head' }, el('span', { text: t('search.results', { q }) }), el('button', { class: 'mini danger close-red', title: t('search.close'), text: '✕', onclick: hideResults })));
  if (!data.results.length) box.append(el('div', { class: 'muted', text: t('search.none') }));
  for (const v of data.results) {
    const url = 'https://youtu.be/' + v.videoId;
    box.append(el('div', { class: 'item' },
      el('img', { src: `https://i.ytimg.com/vi/${encodeURIComponent(v.videoId)}/default.jpg`, alt: '', loading: 'lazy' }),
      el('div', { class: 't' }, el('div', { text: v.title }), el('div', { text: v.channel })),
      el('button', { class: 'mini', title: t('queue.addEnd'), text: t('queue.btnEnd'), onclick: () => { send({ type: 'add', url }); toast(t('search.added', { title: v.title })); } }),
      el('button', { class: 'mini', title: t('queue.addNext'), text: t('queue.btnNext'), onclick: () => { send({ type: 'add', url, next: true }); toast(t('search.addedNext', { title: v.title })); } }),
    ));
  }
}

function onAddSubmit(e) {
  e.preventDefault();
  const v = $('#add-url').value.trim();
  if (!v) return;
  const next = $('#add-where').value === 'next';
  hideResults();
  if (looksLikeLink(v)) {
    const li = parseListInfo(v);
    if (li && !li.isMix && !li.hasVideo) { $('#add-url').value = ''; return addPlaylist(li.list, next); }
    if (li && !li.isMix && li.hasVideo) return showPlaylistChoice(v, li.list, next);
    if (li && li.isMix && !li.hasVideo) return toast(t('add.mix'), 'error');
    send({ type: 'add', url: v, next });
    $('#add-url').value = '';
    return;
  }
  if (!S.searchEnabled) return toast(t('add.noSearch'), 'error');
  if (S.needsCode && !S.searchCode) {
    // quizá el dueño abrió el buscador a los invitados después de que cargué la página
    loadConfig().then(() => { if (S.needsCode && !S.searchCode) { S.pendingQuery = v; openCodeDialog(); } else runSearch(v); });
    return;
  }
  runSearch(v);
}

/** El dueño le avisa al servidor su idioma para que la actividad de Discord salga en ese idioma. */
function syncDiscordLang() {
  if (S.discordCan) fetch('/api/discord-lang?lang=' + LANG, { method: 'POST', cache: 'no-store' }).catch(() => {});
}

async function loadConfig() {
  try {
    const c = await (await fetch('/api/config', { cache: 'no-store' })).json();
    S.searchEnabled = !!c.search;
    S.needsCode = !!c.needsCode;
    S.ownerCanToggle = !!c.ownerCanToggle;
    S.guestsOpen = !!c.guestsOpen;
    S.publicUrl = c.publicUrl || '';
    S.discordCan = !!c.discordCanToggle;
    S.discordOn = !!c.discordOn;
    S.discordConnected = !!c.discordConnected;
  } catch { S.searchEnabled = false; S.needsCode = false; }
  updateAddPlaceholder();
  $('#owner-search').classList.toggle('hidden', !S.ownerCanToggle);
  $('#set-guest-search').checked = !!S.guestsOpen;
  $('#owner-discord').classList.toggle('hidden', !S.discordCan);
  syncDiscordLang();
  $('#set-discord').checked = !!S.discordOn;
  $('#discord-note').textContent = t(S.discordOn && !S.discordConnected ? 'settings.discordWaiting' : 'settings.discordNote');
  await applyHashKey();
}
/** Si llegó un código en el link (#k=...), lo valida y lo guarda como si lo hubiera escrito. */
async function applyHashKey() {
  const code = S.pendingHashKey;
  S.pendingHashKey = null;
  if (!code || !S.needsCode) return;
  let r = { ok: false };
  try { r = await (await fetch('/api/search-auth', { cache: 'no-store', headers: { 'X-Access-Code': code } })).json(); } catch {}
  if (!r.ok) return toast(t('access.bad'), 'error');
  S.searchCode = code;
  store.set('searchCode', code);
  updateAddPlaceholder();
  toast(t('access.good', { label: r.label || '' }));
}
function updateAddPlaceholder() {
  $('#add-url').placeholder = S.searchEnabled ? t('add.phSearch') : t('add.phLink');
  $('#btn-key').classList.toggle('hidden', !S.needsCode);
  $('#btn-key').classList.toggle('active', !!S.searchCode);
}

/* ---------------- código de acceso a la búsqueda ---------------- */
function openCodeDialog(msg) {
  const m = $('#access-msg');
  m.textContent = msg || '';
  m.classList.toggle('hidden', !msg);
  $('#access-code').value = '';
  $('#access-forget').classList.toggle('hidden', !S.searchCode);
  $('#access-copylink').classList.toggle('hidden', !S.searchCode);
  $('#code-dialog').showModal();
}
async function submitAccessCode() {
  const code = $('#access-code').value.trim();
  if (!code) return;
  let r = { ok: false };
  try { r = await (await fetch('/api/search-auth', { cache: 'no-store', headers: { 'X-Access-Code': code } })).json(); } catch {}
  if (!r.ok) {
    $('#access-msg').textContent = t('access.bad');
    $('#access-msg').classList.remove('hidden');
    return;
  }
  S.searchCode = code;
  store.set('searchCode', code);
  $('#code-dialog').close();
  updateAddPlaceholder();
  toast(t('access.good', { label: r.label || '' }));
  if (S.pendingQuery) { const q = S.pendingQuery; S.pendingQuery = null; runSearch(q); }
}

/* --------------------------------- lobby --------------------------------- */
function requireNick() {
  const v = $('#nick').value.replace(/\s+/g, ' ').trim().slice(0, 20);
  if (!v) {
    toast(t('lobby.needNick'), 'error');
    $('#nick').focus();
    return null;
  }
  S.nick = v;
  store.set('nick', v);
  return v;
}

async function refreshPublicRooms() {
  if ($('#view-lobby').classList.contains('hidden')) return;
  const box = $('#public-rooms');
  try {
    const res = await fetch('/api/rooms', { cache: 'no-store' });
    const list = await res.json();
    box.replaceChildren();
    if (!list.length) box.append(el('div', { class: 'empty', text: t('lobby.noPublic') }));
    for (const r of list) {
      box.append(el('div', { class: 'room-item' },
        el('div', { class: 'info' },
          el('div', { class: 'name', text: r.name }),
          el('div', { class: 'now', text: `👥 ${r.listeners}  ·  ${r.now ? (r.playing ? '▶ ' : '⏸ ') + r.now : t('lobby.noMusic')}` }),
        ),
        el('button', { class: 'primary', text: t('lobby.enter'), onclick: () => { if (requireNick()) connect({ action: 'join', code: r.code }); } }),
      ));
    }
  } catch { /* sin conexión: reintenta solo */ }
}

/* ------------------------------ temas / estilo --------------------------- */
/** Avisos de archivos de packs/ que se ignoraron y por qué (así sabés por qué algo no aparece). */
const issuesNode = (kinds) => {
  const list = ((S.packs && S.packs.issues) || []).filter((x) => kinds.includes(x.kind));
  return list.length ? el('div', { class: 'warn pack-issues' }, ...list.map((x) => el('div', { text: `${x.file}: ${x.why}` }))) : null;
};
async function refreshPacks() {
  try { S.packs = await (await fetch('/api/packs', { cache: 'no-store' })).json(); } catch { /* sin conexión */ }
}
async function showPackIssues() {
  await refreshPacks();
  const box = $('#pack-issues');
  const n = issuesNode(['emotes']);
  box.replaceChildren(...(n ? [...n.childNodes] : []));
  box.classList.toggle('hidden', !n);
}
async function loadPacks() {
  await refreshPacks();
  renderSoundPicker();
}
function fillPackSelect(sel, list, cur) {
  sel.replaceChildren(el('option', { value: '', text: t('theme.none') }), ...list.map((x) => el('option', { value: x.name, text: x.name })));
  sel.value = list.some((x) => x.name === cur) ? cur : '';
}
/** Rellena fondo/tipografía del diálogo de estilo con lo que hay en packs/ (y los avisos de archivos ignorados). */
function paintPackTheme() {
  if (!S.themeDraft) return;
  fillPackSelect($('#theme-bgimg'), S.packs.backgrounds, S.themeDraft.bgImage);
  fillPackSelect($('#theme-font'), S.packs.fonts, S.themeDraft.font);
  const bi = issuesNode(['backgrounds', 'fonts']);
  $('#pack-theme-issues').replaceChildren(...(bi ? [...bi.childNodes] : []));
  $('#pack-theme-issues').classList.toggle('hidden', !bi);
  $('#pack-theme').classList.toggle('hidden', !S.packs.backgrounds.length && !S.packs.fonts.length);
}
function openThemeDialog() {
  const dlg = $('#theme-dialog');
  S.themeDraft = { ...effectiveTheme() };
  paintPackTheme();
  $('#use-mine').checked = S.useMine;
  $('#theme-apply-room').disabled = !canControl();
  $('#theme-help').textContent = canControl() ? t('theme.helpCtl') : t('theme.helpMember');
  syncColorInputs();
  $('#chat-color').dataset.on = '';
  $('#text-color').dataset.on = '';
  updateChatPreview();
  dlg.showModal();
  refreshPacks().then(paintPackTheme); // por si agregaste archivos a packs/ con la app abierta
}
function syncColorInputs() {
  if ($('#theme-bgimg').options.length) { $('#theme-bgimg').value = S.themeDraft.bgImage || ''; $('#theme-font').value = S.themeDraft.font || ''; }
  document.querySelectorAll('#theme-dialog input[type=color][data-k]').forEach((i) => (i.value = S.themeDraft[i.dataset.k]));
  updateThemeWarning();
}
function updateThemeWarning() {
  const bad = !!S.themeDraft && lowContrast(S.themeDraft);
  $('#theme-warn').classList.toggle('hidden', !bad);
  $('#theme-apply-room').disabled = !canControl() || bad;
}
function updateChatPreview() {
  const panel = (S.themeDraft || effectiveTheme()).panel;
  const nickIn = $('#chat-color');
  const textIn = $('#text-color');
  const nick = S.nick || '…';
  const nc = fitColor(nickIn.dataset.on === '1' ? nickIn.value : S.chatColor, panel) || nickColor(nick);
  const tcol = fitColor(textIn.dataset.on === '1' ? textIn.value : S.textColor, panel);
  $('#cp-nick').textContent = nick;
  $('#cp-nick').style.color = nc;
  $('#cp-text').style.color = tcol || '';
}
function closeThemeDialog() {
  $('#theme-dialog').close();
}

function buildThemeDialog() {
  const box = $('#presets');
  for (const [name, t] of Object.entries(PRESETS)) {
    box.append(el('button', { class: 'preset', onclick: () => { S.themeDraft = { ...t, ...(S.themeDraft.bgImage ? { bgImage: S.themeDraft.bgImage } : {}), ...(S.themeDraft.font ? { font: S.themeDraft.font } : {}) }; syncColorInputs(); applyTheme(S.themeDraft); } },
      el('i', { style: `background:linear-gradient(135deg,${t.accent},${t.accent2})` }), document.createTextNode(name)));
  }
  document.querySelectorAll('#theme-dialog input[type=color][data-k]').forEach((i) => {
    i.addEventListener('input', () => { S.themeDraft[i.dataset.k] = i.value; applyTheme(S.themeDraft); updateThemeWarning(); });
  });
  for (const [id, key] of [['#theme-bgimg', 'bgImage'], ['#theme-font', 'font']]) {
    $(id).addEventListener('change', (e) => {
      if (!S.themeDraft) return;
      if (e.target.value) S.themeDraft[key] = e.target.value; else delete S.themeDraft[key];
      applyTheme(S.themeDraft);
    });
  }
  $('#use-mine').addEventListener('change', (e) => {
    S.useMine = e.target.checked;
    store.set('useMine', S.useMine);
    if (S.useMine && !S.myTheme) { S.myTheme = { ...S.themeDraft }; store.set('theme', S.myTheme); }
    S.themeDraft = { ...effectiveTheme() };
    syncColorInputs();
    applyTheme(S.themeDraft);
  });
  $('#theme-apply-room').addEventListener('click', () => {
    S.sentThemeAt = Date.now();
    send({ type: 'theme', theme: S.themeDraft });
    toast(t('theme.applied') + (S.useMine ? ' ' + t('theme.appliedMine') : ''));
    S.themeDraft = null;
    closeThemeDialog();
  });
  $('#theme-save-mine').addEventListener('click', () => {
    S.myTheme = { ...S.themeDraft };
    store.set('theme', S.myTheme);
    S.useMine = true;
    store.set('useMine', true);
    $('#use-mine').checked = true;
    toast(t('theme.savedMine'));
  });
  $('#theme-close').addEventListener('click', closeThemeDialog);
  $('#theme-dialog').addEventListener('close', () => {
    S.themeDraft = null;
    applyTheme(effectiveTheme());
  });
}

/* --------------------------------- init ---------------------------------- */
function init() {
  applyStaticI18n();
  $('#nick').value = S.nick;
  buildThemeDialog();
  buildEmoteUi();
  loadPacks();
  document.querySelectorAll('.lang-sel').forEach((sel) => sel.addEventListener('change', () => setLanguage(sel.value)));

  // link de invitación: /#CODIGO  (y opcional /#k=MI-CODIGO-DE-BUSQUEDA, o /#CODIGO&k=...)
  // El navegador guarda el código por dirección: con el túnel rápido la dirección cambia cada día, así que este link lo vuelve a cargar.
  const hashParts = location.hash.replace('#', '').split('&').filter(Boolean);
  const hashKey = (hashParts.find((x) => x.startsWith('k=')) || '').slice(2);
  const h = (hashParts.find((x) => !x.includes('=')) || '').toUpperCase();
  if (/^[A-Z0-9]{4,8}$/.test(h)) {
    $('#join-code').value = h;
    toast(t('lobby.invited'));
  }
  if (hashKey) {
    try { history.replaceState(null, '', location.pathname + (h ? '#' + h : '')); } catch {} // el código no queda a la vista en la barra
    S.pendingHashKey = decodeURIComponent(hashKey);
  }

  $('#btn-create').addEventListener('click', () => {
    if (!requireNick()) return;
    connect({ action: 'create', name: $('#room-name').value, isPublic: $('#room-public').checked });
  });
  $('#btn-join').addEventListener('click', () => {
    if (!requireNick()) return;
    const code = $('#join-code').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code) return toast(t('lobby.needCode'), 'error');
    connect({ action: 'join', code });
  });
  $('#join-code').addEventListener('keydown', (e) => e.key === 'Enter' && $('#btn-join').click());
  $('#nick').addEventListener('keydown', (e) => e.key === 'Enter' && ($('#join-code').value ? $('#btn-join') : $('#btn-create')).click());

  $('#btn-leave').addEventListener('click', () => { send({ type: 'leave' }); backToLobby(); });
  $('#btn-code').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(S.room.code); toast(t('room.codeCopied', { code: S.room.code })); }
    catch { toast(t('room.codeShow', { code: S.room.code })); }
  });
  $('#btn-link').addEventListener('click', async () => {
    const onLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
    if (onLocal && !S.publicUrl) return toast(t('room.localhost'), 'error');
    // desde localhost se copia la dirección pública del túnel (no "localhost", que solo funciona en tu PC)
    const link = `${onLocal ? S.publicUrl : location.origin}/#${S.room.code}`;
    try { await navigator.clipboard.writeText(link); toast(t('room.linkCopied')); }
    catch { toast(t('room.linkShow', { link })); }
  });
  $('#btn-fs').addEventListener('click', () => {
    const root = $('#fs-root');
    if (document.fullscreenElement) document.exitFullscreen();
    else if (root.requestFullscreen) root.requestFullscreen().catch(() => toast(t('room.fsDenied'), 'error'));
  });
  const applyFsChat = () => $('#fs-root').classList.toggle('nochat', !S.fsChat);
  applyFsChat();
  const toggleFsChat = () => { S.fsChat = !S.fsChat; store.set('fsChat', S.fsChat); applyFsChat(); };
  $('#btn-fs-chat').addEventListener('click', toggleFsChat);
  $('#fs-chat-tab').addEventListener('click', toggleFsChat);
  // el teclado de YouTube necesita el foco en el video: al pasar el mouse se lo damos (salvo que estés escribiendo)
  $('.player-wrap').addEventListener('mouseenter', () => {
    if (!S.kbOn) return;
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    const f = $('#player');
    if (f && f.tagName === 'IFRAME') { try { f.focus(); } catch {} }
  });
  $('#fs-chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#fs-chat-input').value.trim();
    if (!v) return;
    send({ type: 'chat', text: v });
    $('#fs-chat-input').value = '';
  });
  $('#btn-theme').addEventListener('click', openThemeDialog);
  $('#btn-settings').addEventListener('click', () => { $('#set-everyone').checked = !!S.room.settings.everyoneQueue; $('#settings-dialog').showModal(); });
  $('#settings-close').addEventListener('click', () => $('#settings-dialog').close());
  $('#set-guest-search').addEventListener('change', async (e) => {
    const want = e.target.checked;
    let r = { ok: false };
    try { r = await (await fetch('/api/search-open?open=' + (want ? 1 : 0), { method: 'POST', cache: 'no-store' })).json(); } catch {}
    if (!r.ok) { e.target.checked = !want; return toast(t('settings.guestSearchFail'), 'error'); }
    S.guestsOpen = r.guestsOpen;
    toast(t(r.guestsOpen ? 'settings.guestSearchOn' : 'settings.guestSearchOff'));
  });
  $('#set-discord').addEventListener('change', async (e) => {
    const want = e.target.checked;
    let r = { ok: false };
    try { r = await (await fetch('/api/discord?on=' + (want ? 1 : 0), { method: 'POST', cache: 'no-store' })).json(); } catch {}
    if (!r.ok) { e.target.checked = !want; return toast(t('settings.discordFail'), 'error'); }
    S.discordOn = r.on;
    toast(t(r.on ? 'settings.discordOn' : 'settings.discordOff'));
    setTimeout(loadConfig, 1500); // para mostrar si ya conectó con Discord
  });
  $('#btn-settings').addEventListener('click', () => loadConfig());
  $('#set-everyone').addEventListener('change', (e) => send({ type: 'settings', everyoneQueue: e.target.checked }));

  $('#add-form').addEventListener('submit', onAddSubmit);
  $('#btn-yt').addEventListener('click', () => setNativeControls(!S.nativeControls));
  applyNativeControlsUi();
  const cc = $('#chat-color');
  const tc = $('#text-color');
  if (S.chatColor) cc.value = S.chatColor;
  if (S.textColor) tc.value = S.textColor;
  cc.addEventListener('input', () => { cc.dataset.on = '1'; updateChatPreview(); });
  tc.addEventListener('input', () => { tc.dataset.on = '1'; updateChatPreview(); });
  cc.addEventListener('change', () => {
    S.chatColor = cc.value;
    store.set('chatColor', S.chatColor);
    send({ type: 'setColor', color: S.chatColor });
    updateChatPreview();
  });
  tc.addEventListener('change', () => {
    S.textColor = tc.value;
    store.set('textColor', S.textColor);
    send({ type: 'setColor', tcolor: S.textColor });
    updateChatPreview();
  });
  $('#chat-color-auto').addEventListener('click', () => {
    S.chatColor = null;
    store.set('chatColor', null);
    send({ type: 'setColor', color: null });
    $('#chat-color').dataset.on = '';
    updateChatPreview();
    toast(t('chat.autoDone'));
  });
  $('#text-color-auto').addEventListener('click', () => {
    S.textColor = null;
    store.set('textColor', null);
    send({ type: 'setColor', tcolor: null });
    $('#text-color').dataset.on = '';
    updateChatPreview();
    toast(t('chat.autoTextDone'));
  });
  const mlist = $('#mention-list');
  const inp = $('#chat-input');
  const mentionQuery = () => { const m = inp.value.slice(0, inp.selectionStart ?? inp.value.length).match(/(^|\s)@([^\s@]{0,20})$/); return m ? m[2].toLowerCase() : null; };
  const pickMention = (nick) => {
    const pos = inp.selectionStart ?? inp.value.length;
    const before = inp.value.slice(0, pos).replace(/@[^\s@]{0,20}$/, '@' + nick + ' ');
    inp.value = (before + inp.value.slice(pos)).slice(0, 300);
    mlist.classList.add('hidden');
    inp.focus();
  };
  inp.addEventListener('input', () => {
    const q = mentionQuery();
    const names = q === null || !S.room ? [] : [...S.room.members.map((x) => x.nick).filter((n) => n.toLowerCase().startsWith(q)), ...['todos'].filter((n) => n.startsWith(q))].slice(0, 8);
    mlist.replaceChildren(...names.map((n) => el('button', { type: 'button', class: 'mini', text: '@' + n, onclick: () => pickMention(n) })));
    mlist.classList.toggle('hidden', !names.length);
  });
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !mlist.classList.contains('hidden') && mlist.firstChild) { e.preventDefault(); pickMention(mlist.firstChild.textContent.slice(1)); }
    else if (e.key === 'Escape') mlist.classList.add('hidden');
  });
  $('#btn-sound').addEventListener('click', async () => { await refreshPacks(); renderSoundPicker(); $('#sound-picker').classList.toggle('hidden'); });
  $('#chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#chat-input').value.trim();
    if (!v) return;
    send({ type: 'chat', text: v });
    $('#chat-input').value = '';
    mlist.classList.add('hidden');
  });

  $('#btn-playpause').addEventListener('click', () => send({ type: S.room.playing ? 'pause' : 'play' }));
  $('#btn-next').addEventListener('click', () => send({ type: 'next' }));
  const seek = $('#seek');
  seek.addEventListener('pointerdown', () => (S.seeking = true));
  seek.addEventListener('change', () => {
    S.seeking = false;
    let dur = 0;
    try { dur = S.player.getDuration() || 0; } catch {}
    if (dur) send({ type: 'seek', pos: (seek.value / 1000) * dur });
  });
  seek.addEventListener('pointerup', () => setTimeout(() => (S.seeking = false), 300));

  const vol = $('#vol');
  vol.value = S.volume;
  vol.addEventListener('input', () => {
    S.volume = Number(vol.value);
    store.set('vol', S.volume);
    if (S.playerReady) S.player.setVolume(S.volume);
  });
  $('#unlock').addEventListener('click', () => {
    if (!S.playerReady) return;
    S.player.playVideo();
    S.stuck = 0;
    $('#unlock').classList.add('hidden');
    setTimeout(syncPlayer, 400);
  });

  setInterval(syncPlayer, 2000);
  setInterval(updateProgress, 500);
  setInterval(checkJump, 500);
  setInterval(refreshPublicRooms, 5000);
  document.addEventListener('visibilitychange', () => !document.hidden && syncPlayer());
  window.addEventListener('beforeunload', () => { S.closing = true; });

  refreshPublicRooms();
  loadConfig();
}

init();
