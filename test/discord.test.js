'use strict';
// Prueba de Rich Presence con un "Discord falso" (socket local que habla el mismo protocolo).
const os = require('os');
const fs = require('fs');
const path = require('path');
const net = require('net');
const assert = require('assert');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sincro-ipc-'));
if (process.platform !== 'win32') { process.env.XDG_RUNTIME_DIR = dir; process.env.TMPDIR = dir; }
const sockPath = process.platform === 'win32' ? '\\\\?\\pipe\\discord-ipc-9' : path.join(dir, 'discord-ipc-0');

const { createDiscordPresence, sameActivity } = require('../discord-presence');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
const ok = (c, l) => { assert.ok(c, l); passed++; console.log('  ✓', l); };

const enc = (op, o) => { const b = Buffer.from(JSON.stringify(o)); const h = Buffer.alloc(8); h.writeInt32LE(op, 0); h.writeInt32LE(b.length, 4); return Buffer.concat([h, b]); };
const got = [];
const fake = net.createServer((s) => {
  let buf = Buffer.alloc(0);
  s.on('data', (c) => {
    buf = Buffer.concat([buf, c]);
    while (buf.length >= 8) {
      const op = buf.readInt32LE(0), len = buf.readInt32LE(4);
      if (buf.length < 8 + len) return;
      const j = JSON.parse(buf.slice(8, 8 + len).toString()); buf = buf.slice(8 + len);
      got.push({ op, j });
      if (op === 0) s.write(enc(1, { cmd: 'DISPATCH', evt: 'READY', data: { user: { username: 'tester' } } }));
    }
  });
});

(async () => {
  console.log('sameActivity');
  ok(sameActivity(null, null) && !sameActivity(null, { a: 1 }), 'null vs algo');
  ok(sameActivity({ a: 1, timestamps: { start: 100 } }, { a: 1, timestamps: { start: 103 } }), 'inicio casi igual = igual');
  ok(!sameActivity({ a: 1, timestamps: { start: 100 } }, { a: 1, timestamps: { start: 200 } }), 'inicio muy distinto = distinto');
  ok(!sameActivity({ a: 1 }, { a: 2 }), 'contenido distinto');

  console.log('Rich Presence contra Discord falso');
  const logs = [];
  const rp = createDiscordPresence({ clientId: '123', minIntervalMs: 300, retryMs: 200, log: (m) => logs.push(m) });
  rp.update({ type: 2, details: 'Tema A' });
  await sleep(500); // Discord todavía no existe: debe reintentar sin romper
  ok(logs.some((l) => /no encuentro/.test(l)), 'avisa que Discord no está abierto');
  await new Promise((r) => fake.listen(sockPath, r));
  await sleep(600);
  ok(got[0] && got[0].op === 0 && got[0].j.client_id === '123' && got[0].j.v === 1, 'handshake con client_id');
  ok(rp.status().connected, 'conectado tras READY');
  const sets = () => got.filter((g) => g.op === 1 && g.j.cmd === 'SET_ACTIVITY');
  await sleep(100);
  ok(sets().length === 1 && sets()[0].j.args.activity.details === 'Tema A' && sets()[0].j.args.pid === process.pid, 'manda la actividad pendiente al conectar');
  rp.update({ type: 2, details: 'Tema A' }); rp.update({ type: 2, details: 'Tema A' });
  await sleep(400);
  ok(sets().length === 1, 'no reenvía lo idéntico');
  rp.update({ type: 2, details: 'Tema B' });
  await sleep(50);
  ok(sets().length === 2 && sets()[1].j.args.activity.details === 'Tema B', 'con el intervalo cumplido manda enseguida');
  rp.update({ type: 2, details: 'Tema C' }); rp.update({ type: 2, details: 'Tema D' });
  await sleep(50);
  ok(sets().length === 2, 'respeta el intervalo mínimo');
  await sleep(500);
  ok(sets().length === 3 && sets()[2].j.args.activity.details === 'Tema D', 'junta cambios y manda solo el último');
  rp.update(null);
  await sleep(500);
  ok(sets().length === 4 && sets()[3].j.args.activity === null, 'quitar la actividad manda null');
  rp.close();
  fake.close();
  console.log(`\n${passed} pruebas OK`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
