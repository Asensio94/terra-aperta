// The saved-copy notice of docs/app.js, run in Node against a minimal page: what it says for each cause, with the
// current markup and with the earlier one (revision-terra-aperta-aee917e.md, change 2: a 503 on a page with the
// earlier markup was announced as «Sin conexión»).
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = fs.readFileSync(path.join(__dirname, '..', 'docs', 'app.js'), 'utf8');
const NEW = {es: {offline: 'Sin conexión · Se muestra la copia guardada de esta página.',
                  error: 'Copia guardada · No se ha podido actualizar esta ficha', saved: 'guardada el {d}'},
             fr: {offline: 'Hors ligne · Copie enregistrée de cette page.',
                  error: 'Copie enregistrée · Impossible de mettre à jour cette fiche', saved: 'enregistrée le {d}'}};
const OLD = {es: 'Sin conexión · Edición guardada. Los proyectos externos requieren conexión.',
             fr: 'Hors ligne · Édition enregistrée. Les projets externes nécessitent une connexion.'};

function notice({lang, copy, saved, markup}) {
  const el = {hidden: true, dataset: markup === 'new' ? {...NEW[lang]} : {},
              textContent: markup === 'new' ? NEW[lang].offline : OLD[lang]};
  const listeners = {};
  const html = {lang, dataset: {...(copy ? {copy} : {}), ...(saved !== undefined ? {copySaved: saved} : {})}};
  vm.runInNewContext(APP, {
    document: {currentScript: {src: 'https://asensio94.github.io/terra-aperta/app.js'}, documentElement: html,
               querySelector: s => s === '#offline' ? el : null},
    navigator: {onLine: copy !== 'offline'}, window: {addEventListener: (t, f) => { listeners[t] = f; }},
    URL, Intl, Date, console, setInterval() {},
  });
  listeners.focus(); listeners.pageshow();                 // the notice is refreshed many times: written once
  return el;
}

const at = '2026-12-19T10:37:00.000Z';
// Earlier markup, error from the site: the cause in each language, never «no connection».
let el = notice({lang: 'es', copy: 'error', saved: '', markup: 'old'});
assert.equal(el.hidden, false);
assert.equal(el.textContent, 'Copia guardada · No se ha podido actualizar esta página');
el = notice({lang: 'fr', copy: 'error', saved: '', markup: 'old'});
assert.equal(el.textContent, 'Copie enregistrée · Impossible de mettre à jour cette page');
// Earlier markup, no network: its own text, which already said so.
el = notice({lang: 'es', copy: 'offline', saved: '', markup: 'old'});
assert.equal(el.textContent, 'Sin conexión · Edición guardada. Los proyectos externos requieren conexión');
// Earlier markup with a dated copy: the date once, however often the notice is refreshed.
el = notice({lang: 'es', copy: 'error', saved: at, markup: 'old'});
assert.match(el.textContent, /^Copia guardada · No se ha podido actualizar esta página · guardada el 19 de diciembre de 2026/);
assert.equal(el.textContent.split('guardada el').length, 2);
el = notice({lang: 'fr', copy: 'offline', saved: at, markup: 'old'});
assert.match(el.textContent, /^Hors ligne · Édition enregistrée\. Les projets externes nécessitent une connexion · enregistrée le 19 décembre 2026/);
// Current markup: its own texts; an undated copy says no time at all.
el = notice({lang: 'es', copy: 'error', saved: '', markup: 'new'});
assert.equal(el.textContent, 'Copia guardada · No se ha podido actualizar esta ficha');
el = notice({lang: 'fr', copy: 'offline', saved: at, markup: 'new'});
assert.match(el.textContent, /^Hors ligne · Copie enregistrée de cette page · enregistrée le 19 décembre 2026/);
// A fresh page with network: no notice.
el = notice({lang: 'es', markup: 'new'});
assert.equal(el.hidden, true);
console.log('ok');
