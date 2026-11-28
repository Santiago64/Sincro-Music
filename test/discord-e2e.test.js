'use strict';
// Servidor real + Discord falso: la actividad que se publica al reproducir en una sala abierta por localhost.
const os = require('os'), fs = require('fs'), path = require('path'), net = require('net'), assert = require('assert');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sincro-ipc2-'));
if (process.platform !== 'win32') { process.env.XDG_RUNTIME_DIR = dir; process.env.TMPDIR = dir; }
const sockPath = process.platform === 'win32' ? '\\\\?\\pipe\\discord-ipc-8' : path.join(dir, 'discord-ipc-0');
process.env.DISCORD_PRESENCE = '1'; // sin DISCORD_CLIENT_ID: usa el ID incluido
process.env.DISCORD_MIN_INTERVAL_MS = '0';
process.env.PUBLIC_URL = 'https://ejemplo.trycloudflare.com';
process.env.SINCRO_PACKS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sincro-packs-'));
global.fetch = async (url) => ({ status: 200, ok: true, json: async () => ({ title: 'Canción de prueba' }) });

const enc = (op, o) => { const b = Buffer.from(JSON.stringify(o)); const h = Buffer.alloc(8); h.writeInt32LE(op, 0); h.writeInt32LE(b.length, 4); return Buffer.concat([h, b]); };
const acts = [];
const fake = net.createServer((s) => {
  let buf = Buffer.alloc(0);
  s.on('data', (c) => {
    buf = Buffer.concat([buf, c]);
    while (buf.length >= 8) {
      const op = buf.readInt32LE(0), len = buf.readInt32LE(4);
      if (buf.length < 8 + len) return;
      const j = JSON.parse(buf.slice(8, 8 + len).toString()); buf = buf.slice(8 + len);
      if (op === 0) s.write(enc(1, { cmd: 'DISPATCH', evt: 'READY', data: { user: { username: 'tester' } } }));
      if (op === 1 && j.cmd === 'SET_ACTIVITY') acts.push(j.args.activity);
    }
  });
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const ok = (c, l) => { assert.ok(c, l); n++; console.log('  ✓', l); };

(async () => {
  await new Promise((r) => fake.listen(sockPath, r));
  const { server, discord } = require('../server');
  ok(discord, 'el servidor crea la presencia si hay DISCORD_CLIENT_ID');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const ws = new (require('ws'))(`ws://127.0.0.1:${port}/ws`);
  await new Promise((r) => ws.on('open', r));
  const send = (o) => ws.send(JSON.stringify(o));
  await sleep(700); // conexión con Discord falso
  send({ type: 'create', clientId: 'client-santi-abcdef123456', nick: 'Santi', name: 'Sala', public: true });
  await sleep(300);
  let a = acts[acts.length - 1];
  ok(a && a.type === 0 && /sala/i.test(a.details), 'en una sala sin música: "En una sala de Sincro"');
  send({ type: 'add', url: 'https://youtu.be/dQw4w9WgXcQ' });
  await sleep(300);
  a = acts[acts.length - 1];
  ok(a.type === 2 && a.details === 'Canción de prueba', 'con música: tipo "Escuchando" y el título');
  ok(a.assets.large_image === 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg', 'miniatura del video');
  ok(a.timestamps && a.timestamps.start <= Math.floor(Date.now() / 1000), 'hora de inicio en segundos');
  ok(a.buttons.length === 2 && a.buttons[0].url.startsWith('https://ejemplo.trycloudflare.com/#') && a.buttons[1].url.includes('github.com'), 'botones: unirse a la sala + GitHub');
  ok(a.assets.small_image.endsWith('/docs/icon.png'), 'icono de Sincro como imagen chica')
  ok(a.party.size[0] === 1, 'party con 1 persona');
  send({ type: 'pause' });
  await sleep(300);
  a = acts[acts.length - 1];
  ok(!a.timestamps && /pausa|paused/i.test(a.state), 'en pausa: sin cronómetro');
  send({ type: 'leave' });
  await sleep(300);
  ok(acts[acts.length - 1] === null, 'al salir de la sala se quita la actividad');
  console.log(`\n${n} pruebas OK`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
