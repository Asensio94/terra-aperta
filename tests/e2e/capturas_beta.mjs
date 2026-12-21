// Screenshots of the Beta screens for the report: map and Observar, Spanish and French, at 320, 390 and 1280 px.
// The phone widths are EMULATED. Writes informe/capturas-beta/*.png and medidas.json (horizontal overflow per shot).
//   PUBLIC_PORT=… LAB_PORT=… node tests/e2e/capturas_beta.mjs
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, sleep, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'informe', 'capturas-beta');
const PUBP = process.env.PUBLIC_PORT || '8765', LABP = process.env.LAB_PORT || '8766';
const PUB = `http://127.0.0.1:${PUBP}/`;
const PAGES = [['mapa-es', 'explorar/'], ['mapa-fr', 'fr/explorer/'], ['observar-aves-es', 'observar/?lugar=es-luena#aves'],
               ['observar-aves-fr', 'fr/observer/?lugar=fr-saint-germain#aves'], ['observar-inicio-es', 'observar/'], ['mi-mundo-es', 'lugares/']];
fs.mkdirSync(OUT, {recursive: true});
const server = spawn('python', ['-m', 'lab', 'serve', '--public', PUBP, '--lab', LABP], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(PUB)).ok, {what: 'server'});
const measures = [];
try {
  for (const [w, h, mobile] of [[320, 640, true], [390, 844, true], [1280, 900, false]]) {
    const b = await new Browser({name: 'beta-' + w, profile: fs.mkdtempSync(path.join(os.tmpdir(), 'ta-capb-')), port: 9380, mobile}).launch();
    await b.page.send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile});
    for (const [name, rel] of PAGES) {
      await b.go(PUB + rel); await b.ready(); await sleep(900);
      const m = await b.eval(`({scroll: document.documentElement.scrollWidth, inner: innerWidth})`);
      const shot = await b.page.send('Page.captureScreenshot', {format: 'png'});
      fs.writeFileSync(path.join(OUT, `beta-${name}-${w}.png`), Buffer.from(shot.data, 'base64'));
      measures.push({captura: `beta-${name}-${w}.png`, ancho: w, desborda: m.scroll > m.inner + 1, medida: `${m.scroll}/${m.inner}`});
      console.log(`${m.scroll > m.inner + 1 ? 'FAIL' : 'ok '} ${name} ${w} · ${m.scroll}/${m.inner}`);
    }
    await b.close();
  }
} finally { server.kill(); }
fs.writeFileSync(path.join(OUT, 'medidas.json'), JSON.stringify({nota: 'Anchos de teléfono emulados en Edge; no es un teléfono físico.', medidas: measures}, null, 1));
process.exit(measures.some(m => m.desborda) ? 1 : 0);
