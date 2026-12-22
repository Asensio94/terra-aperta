/* Terra Aperta inside the Android app: look for a newer edition of the portal when there is network.
 *
 * The app carries docs/ in its own package and opens with no coverage. This script (loaded only by the app, never by
 * the web) asks the published site for its list of files (edicion.json), downloads what changed, checks every file
 * against the list and hands it to the app, which keeps it apart from the edition in use. Only a whole, verified
 * edition replaces the previous one, and it does so the next time the app is opened (or when the person asks). Any
 * failure — no network, a file that does not match, a cut download — leaves the edition in use untouched.
 *
 * The request carries nothing about the person: no cookies, no referrer, no identifiers. It can be turned off.
 */
(function (root) {
  'use strict';
  const HOUR = 3600e3, EVERY = 12 * HOUR, MAX_FILES = 6000, MAX_BYTES = 60e6;
  const SAFE = /^(?!\/)(?!.*\.\.)(?!.*\/\/)[A-Za-z0-9._\/-]+$/, HEX = /^[0-9a-f]{64}$/;

  function make(A, env) {
    env = env || {};
    const fetch_ = env.fetch || root.fetch.bind(root), subtle = env.subtle || root.crypto.subtle;
    const now = env.now || (() => Date.now()), online = env.online || (() => root.navigator ? root.navigator.onLine !== false : true);
    const listeners = new Set();
    let busy = null, progress = null;

    const info = () => { try { return JSON.parse(A.editionInfo()); } catch (e) { return null; } };
    const tell = (phase, extra) => { progress = Object.assign({phase}, extra || {}); for (const f of listeners) { try { f(state()); } catch (e) {} } };
    function state() { const i = info() || {}; return Object.assign({}, i, {busy: !!busy, progress}); }

    const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
    function base64(buf) {
      const b = new Uint8Array(buf); let s = '';
      for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
      return (root.btoa || env.btoa)(s);
    }
    const get = (url) => fetch_(url, {cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error'});

    /** A list is accepted only whole and well formed: one bad entry and nothing of it is used. */
    function valid(m) {
      if (!m || m.schema !== 1 || typeof m.id !== 'string' || !/^[0-9a-f]{8,64}$/.test(m.id)) return false;
      if (typeof m.built !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(m.built)) return false;
      if (!Array.isArray(m.files) || !m.files.length || m.files.length > MAX_FILES) return false;
      let total = 0; const seen = new Set();
      for (const f of m.files) {
        if (!f || typeof f.path !== 'string' || !SAFE.test(f.path) || f.path === 'sw.js' || seen.has(f.path)) return false;
        if (!Number.isInteger(f.bytes) || f.bytes < 0 || typeof f.sha256 !== 'string' || !HEX.test(f.sha256)) return false;
        seen.add(f.path); total += f.bytes;
      }
      return total <= MAX_BYTES && seen.has('index.html');
    }

    async function run(force) {
      const i = info();
      if (!i || !i.source) return 'unavailable';
      if (!force && (!i.auto || now() - (+i.checked || 0) < EVERY)) return 'not_due';
      if (!online()) return 'offline';
      tell('asking');
      let text, m;
      try {
        const r = await get(i.source + 'edicion.json');
        if (!r.ok) throw new Error('list ' + r.status);
        text = await r.text(); m = JSON.parse(text);
      } catch (e) { A.editionChecked('no_list'); return 'no_list'; }
      if (!valid(m)) { A.editionChecked('bad_list'); return 'bad_list'; }
      const active = i.active || {}, ready = i.ready || {};
      if (m.id === active.id || m.id === ready.id) { A.editionChecked(''); return 'same'; }
      if (active.built && m.built <= active.built) { A.editionChecked(''); return 'older'; }
      if (ready.built && m.built <= ready.built) { A.editionChecked(''); return 'older'; }
      if (!A.editionBegin(m.id)) { A.editionChecked('no_room'); return 'no_room'; }
      let done = 0, fetched = 0;
      try {
        for (const f of m.files) {
          tell('downloading', {done, total: m.files.length});
          // What the edition in use already has, byte for byte, is copied inside the app: no download.
          if (!A.editionKeep(m.id, f.path, f.sha256)) {
            const r = await get(i.source + f.path);
            if (!r.ok) throw new Error('file ' + r.status);
            const buf = await r.arrayBuffer();
            if (buf.byteLength !== f.bytes || hex(await subtle.digest('SHA-256', buf)) !== f.sha256) throw new Error('mismatch');
            if (!A.editionPut(m.id, f.path, base64(buf))) throw new Error('store');
            fetched++;
          }
          done++;
        }
        if (!A.editionCommit(m.id, text)) throw new Error('commit');
      } catch (e) {
        A.editionAbort(m.id, String(e && e.message || e).slice(0, 40));
        return 'failed';
      }
      A.editionChecked('');
      return 'ready';
    }

    function check(force) {
      if (busy) return busy;
      busy = run(!!force).then(out => { busy = null; tell('idle', {outcome: out}); return out; },
                               () => { busy = null; tell('idle', {outcome: 'failed'}); return 'failed'; });
      return busy;
    }
    return {
      state, check,
      apply: () => A.editionApply(),
      auto: on => { A.editionAuto(!!on); tell('idle'); },
      on: f => { listeners.add(f); return () => listeners.delete(f); },
      _valid: valid,
    };
  }

  if (typeof module === 'object' && module.exports) { module.exports = {make}; return; }
  const A = root.TerraApertaAndroid;
  if (!A || typeof A.editionInfo !== 'function' || root.TerraEdition) return;
  const E = root.TerraEdition = make(A);
  root.dispatchEvent(new Event('terra-edition'));
  // Not at the first paint: once the page is settled and idle.
  setTimeout(() => { E.check(false); }, 4000);
})(typeof window !== 'undefined' ? window : globalThis);
