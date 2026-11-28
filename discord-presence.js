'use strict';
/**
 * Rich Presence de Discord SIN dependencias.
 *
 * Habla con el Discord de escritorio de ESTA PC por su canal local (IPC: un "named pipe" en Windows,
 * un socket en Linux/macOS). Un navegador no puede hacer esto, por eso lo hace el servidor.
 * Protocolo: https://docs.discord.com/developers/topics/rpc  (marcos de 8 bytes de cabecera: opcode + largo,
 * enteros de 32 bits little-endian, y un JSON).
 *
 * Uso:
 *   const rp = createDiscordPresence({ clientId: '123...', log: console.log });
 *   rp.update({ type: 2, details: '...', state: '...' });   // muestra la actividad
 *   rp.update(null);                                         // la quita
 *
 * - Reintenta solo si Discord todavía no está abierto.
 * - Respeta el límite de Discord (1 actualización cada 15 s): junta los cambios y manda el último.
 */
const net = require('net');
const fs = require('fs');
const path = require('path');

const OP = { HANDSHAKE: 0, FRAME: 1, CLOSE: 2, PING: 3, PONG: 4 };

/** Rutas posibles del canal de Discord (puede estar en discord-ipc-0 … discord-ipc-9). */
function socketPaths() {
  const out = [];
  if (process.platform === 'win32') {
    for (let i = 0; i < 10; i++) out.push(`\\\\?\\pipe\\discord-ipc-${i}`);
    return out;
  }
  const dirs = [process.env.XDG_RUNTIME_DIR, process.env.TMPDIR, process.env.TMP, process.env.TEMP, '/tmp'].filter(Boolean);
  const bases = [];
  for (const d of dirs) {
    bases.push(d);
    if (d === process.env.XDG_RUNTIME_DIR) bases.push(path.join(d, 'app', 'com.discordapp.Discord'), path.join(d, 'snap.discord'));
  }
  for (const b of [...new Set(bases)]) for (let i = 0; i < 10; i++) out.push(path.join(b, `discord-ipc-${i}`));
  return out.filter((p) => { try { return fs.existsSync(p); } catch { return false; } });
}

function encode(op, obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  const head = Buffer.alloc(8);
  head.writeInt32LE(op, 0);
  head.writeInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

/** ¿Dos actividades se ven igual? (la hora de inicio puede variar unos segundos sin que valga la pena reenviar) */
function sameActivity(a, b) {
  if (!a && !b) return true;
  if (!a || !b) return false;
  const sa = a.timestamps && a.timestamps.start;
  const sb = b.timestamps && b.timestamps.start;
  if (!!sa !== !!sb) return false;
  if (sa && Math.abs(sa - sb) > 5) return false;
  const strip = (x) => JSON.stringify({ ...x, timestamps: undefined });
  return strip(a) === strip(b);
}

function createDiscordPresence(opts) {
  const clientId = String(opts.clientId || '');
  const minGap = opts.minIntervalMs != null ? opts.minIntervalMs : 15000;
  const retryMs = opts.retryMs != null ? opts.retryMs : 15000;
  const log = opts.log || (() => {});

  let sock = null;
  let ready = false;
  let buf = Buffer.alloc(0);
  let closed = false;
  let fatal = false;
  let retryTimer = null;
  let sendTimer = null;
  let want = null; // lo que queremos mostrar
  let sent = null; // lo último que le mandamos a Discord
  let lastSentAt = 0;
  let nonce = 0;
  let announcedWaiting = false;
  let announcedLost = false;

  function write(op, obj) {
    if (sock && !sock.destroyed) sock.write(encode(op, obj));
  }

  function scheduleRetry() {
    if (closed || fatal || retryTimer) return;
    if (!announcedWaiting) {
      announcedWaiting = true;
      log(`Discord: no encuentro el programa de Discord abierto en esta PC. Lo sigo intentando cada ${Math.round(retryMs / 1000)} s.`);
    }
    retryTimer = setTimeout(() => { retryTimer = null; connect(); }, retryMs);
    retryTimer.unref();
  }

  function connect() {
    if (closed || fatal || sock) return;
    const paths = socketPaths();
    let i = 0;
    const tryNext = () => {
      if (closed || fatal) return;
      if (i >= paths.length) return scheduleRetry();
      const s = net.createConnection(paths[i++]);
      let opened = false;
      s.once('connect', () => {
        opened = true;
        sock = s;
        buf = Buffer.alloc(0);
        s.on('data', onData);
        write(OP.HANDSHAKE, { v: 1, client_id: clientId });
      });
      s.on('error', () => { if (!opened) { s.destroy(); tryNext(); } });
      s.on('close', () => { if (opened) onClosed(s); });
    };
    tryNext();
  }

  function onClosed(s) {
    if (sock !== s) return;
    sock = null;
    ready = false;
    sent = null; // al reconectar Discord no tiene nada nuestro: hay que reenviar
    if (!closed && !fatal) {
      if (!announcedLost) { announcedLost = true; log('Discord: se cortó la conexión con el programa de Discord. Reintento solo.'); }
      scheduleRetry();
    }
  }

  function onData(chunk) {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 8) {
      const op = buf.readInt32LE(0);
      const len = buf.readInt32LE(4);
      if (len < 0 || len > 1 << 20) { sock && sock.destroy(); return; }
      if (buf.length < 8 + len) return;
      let data = null;
      try { data = JSON.parse(buf.slice(8, 8 + len).toString('utf8')); } catch {}
      buf = buf.slice(8 + len);
      onFrame(op, data);
    }
  }

  function onFrame(op, data) {
    if (op === OP.PING) return write(OP.PONG, data || {});
    if (op === OP.CLOSE) {
      if (data && data.code === 4000) {
        fatal = true;
        log('Discord: rechazó el Application ID (DISCORD_CLIENT_ID). Revisá que sea el "Application ID" de tu aplicación en discord.com/developers/applications.');
      }
      return sock && sock.destroy();
    }
    if (op !== OP.FRAME || !data) return;
    if (data.evt === 'READY') {
      ready = true;
      sent = null;
      announcedWaiting = false;
      announcedLost = false;
      const u = data.data && data.data.user;
      log(`Discord: conectado${u && u.username ? ' como ' + u.username : ''}. Tu actividad se muestra cuando estés en una sala (abierta por localhost).`);
      schedule();
    } else if (data.evt === 'ERROR') {
      log(`Discord: error ${data.data && data.data.code}: ${data.data && data.data.message}`);
    }
  }

  function sendNow() {
    write(OP.FRAME, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity: want || null }, nonce: String(++nonce) });
    sent = want;
    lastSentAt = Date.now();
  }

  function schedule() {
    if (!ready || sameActivity(sent, want)) return;
    const wait = minGap - (Date.now() - lastSentAt);
    if (wait <= 0) return sendNow();
    if (sendTimer) return;
    sendTimer = setTimeout(() => { sendTimer = null; schedule(); }, wait);
    sendTimer.unref();
  }

  connect();

  return {
    /** Pone (o quita con null) la actividad. Se puede llamar todas las veces que quieras. */
    update(activity) { want = activity || null; schedule(); },
    status() { return { connected: ready, fatal }; },
    close() {
      closed = true;
      clearTimeout(retryTimer);
      clearTimeout(sendTimer);
      if (sock) {
        try { if (ready) write(OP.FRAME, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity: null }, nonce: String(++nonce) }); } catch {}
        try { sock.end(); } catch {}
        setTimeout(() => sock && sock.destroy(), 100).unref();
      }
    },
  };
}

module.exports = { createDiscordPresence, sameActivity, socketPaths };
