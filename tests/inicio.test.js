// Startup regression (correccion-inicio-terra-aperta.md): entering the site with a principal place opens Hoy of that
// place, not the general directory. Fails on 58c267e:
//   git show 58c267e:docs/lugares.js > old.js && node tests/inicio.test.js old.js   → assertion error
// Run: node tests/inicio.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = process.argv[2] || path.join(__dirname, '..', 'docs', 'lugares.js');
const CODE = fs.readFileSync(file, 'utf8');
const cat = {key: 'terra-aperta.places.v1', lang: 'es', routes: {home: '', places: 'lugares/', here: 'aqui/'},
  places: [{id: 'es-pas', href: 'lugares/es-pas/'}, {id: 'fr-saint-germain', href: 'lugares/fr-saint-germain/'}]};

function enter({stored, search = '', hash = '', referrer = ''}) {
  const replaced = [];
  const storage = {'terra-aperta.places.v1': stored ? JSON.stringify(stored) : null};
  const document = {
    currentScript: {src: 'https://asensio94.github.io/terra-aperta/lugares.js'}, referrer,
    body: {dataset: {page: 'general'}},
    getElementById: id => id === 'catalogue' ? {textContent: JSON.stringify(cat)} : null,
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
  };
  vm.runInNewContext(CODE, {document, URL, URLSearchParams, JSON, Map, Set,
    localStorage: {getItem: k => storage[k] ?? null, setItem() {}},
    location: {search, hash, replace: u => replaced.push(u)}, addEventListener() {}, console});
  return replaced;
}

// With a principal: straight to its Hoy.
assert.deepEqual(enter({stored: {v: 1, places: ['es-pas'], principal: 'es-pas'}}),
                 ['https://asensio94.github.io/terra-aperta/lugares/es-pas/']);
// Principal changed to Saint-Germain: there.
assert.deepEqual(enter({stored: {v: 1, places: ['es-pas', 'fr-saint-germain'], principal: 'fr-saint-germain'}}),
                 ['https://asensio94.github.io/terra-aperta/lugares/fr-saint-germain/']);
// Without places: the welcome.
assert.deepEqual(enter({stored: null}), ['https://asensio94.github.io/terra-aperta/lugares/']);
// The directory stays available: ?general, a fragment, or a link from inside.
assert.deepEqual(enter({stored: {v: 1, places: ['es-pas'], principal: 'es-pas'}, search: '?general'}), []);
assert.deepEqual(enter({stored: {v: 1, places: ['es-pas'], principal: 'es-pas'}, hash: '#guardados'}), []);
assert.deepEqual(enter({stored: {v: 1, places: ['es-pas'], principal: 'es-pas'},
                        referrer: 'https://asensio94.github.io/terra-aperta/ediciones/'}), []);
console.log('ok');
