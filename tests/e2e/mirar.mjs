// Working tool, not a test: full-page screenshots of the candidate at a given width, to look at a screen while it
// is being built.   node tests/e2e/mirar.mjs <out-dir> <pub|lab>:<path>@<width>[!<js to run first>] ...
// Starts its own servers (8765 public, 8766 lab) and stops them. The phone is emulated (Edge, 390 px or less).
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, sleep, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const [out, ...shots] = process.argv.slice(2);
if (!out || !shots.length) { console.error('usage: mirar.mjs <out-dir> <pub|lab>:<path>@<width>[!js] ...'); process.exit(2); }
const BASE = {pub: 'http://127.0.0.1:8765/', lab: 'http://127.0.0.1:8766/'};
fs.mkdirSync(out, {recursive: true});
const server = spawn('python', ['-m', 'lab', 'serve'], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(BASE.lab + 'lab-config.json')).ok && (await fetch(BASE.pub)).ok, {what: 'servers'});
const b = await new Browser({name: 'mirar', profile: fs.mkdtempSync(path.join(os.tmpdir(), 'ta-mirar-')), port: 9330}).launch();
try {
  for (const shot of shots) {
    const [target, js] = shot.split('!');
    const m = /^(pub|lab):(.*)@(\d+)$/.exec(target);
    if (!m) throw new Error('bad shot: ' + shot);
    const [, where, rel, width] = m, w = +width;
    await b.page.send('Emulation.setDeviceMetricsOverride', {width: w, height: w < 700 ? 844 : 900, deviceScaleFactor: 1, mobile: w < 700});
    await b.go(BASE[where] + rel); await sleep(900);
    if (js) { await b.eval(js); await sleep(500); }
    const size = await b.eval(`({w: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, h: document.documentElement.scrollHeight})`);
    const shotData = await b.page.send('Page.captureScreenshot', {format: 'png', captureBeyondViewport: true,
      clip: {x: 0, y: 0, width: w, height: Math.min(size.h, 6000), scale: 1}});
    const file = path.join(out, `${where}-${rel.replace(/[\/#?=&]/g, '_') || 'inicio'}-${w}.png`);
    fs.writeFileSync(file, Buffer.from(shotData.data, 'base64'));
    const errors = await b.eval(`(window.__errors || []).join(' | ')`);
    console.log(`${file}  ${size.w > size.cw + 1 ? 'DESBORDA ' + size.w + '>' + size.cw : 'sin desbordamiento'}  alto=${size.h}${errors ? '  ERRORES: ' + errors : ''}`);
  }
} finally { await b.close(); server.kill(); }
