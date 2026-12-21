// Minimal Chrome DevTools Protocol driver for Microsoft Edge (no dependencies): one isolated profile per instance.
import {spawn} from 'node:child_process';
import fs from 'node:fs';

export const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function waitFor(fn, {timeout = 15000, every = 150, what = 'condition'} = {}) {
  const t0 = Date.now(); let last;
  while (Date.now() - t0 < timeout) {
    try { last = await fn(); if (last) return last; } catch (e) { last = e; }
    await sleep(every);
  }
  throw new Error(`timeout waiting for ${what} (${last && last.message || last})`);
}

class Conn {
  constructor(url) { this.url = url; this.id = 0; this.pending = new Map(); this.listeners = []; }
  async open() {
    this.ws = new WebSocket(this.url);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) { const {res, rej} = this.pending.get(m.id); this.pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
      else for (const l of this.listeners) l(m);
    };
    return this;
  }
  send(method, params = {}) {
    const id = ++this.id; this.ws.send(JSON.stringify({id, method, params}));
    return new Promise((res, rej) => this.pending.set(id, {res, rej}));
  }
  once(method) { return new Promise(res => { const l = m => { if (m.method === method) { this.listeners = this.listeners.filter(x => x !== l); res(m.params); } }; this.listeners.push(l); }); }
  close() { try { this.ws.close(); } catch {} }
}

export class Browser {
  constructor({name, profile, port, mobile = false}) { Object.assign(this, {name, profile, port, mobile}); }
  async launch() {
    fs.mkdirSync(this.profile, {recursive: true});
    this.proc = spawn(EDGE, ['--headless=new', `--user-data-dir=${this.profile}`, `--remote-debugging-port=${this.port}`,
      '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-features=Translate',
      '--window-size=' + (this.mobile ? '390,844' : '1280,900'), 'about:blank'], {stdio: 'ignore'});
    const ver = await waitFor(async () => (await fetch(`http://127.0.0.1:${this.port}/json/version`)).json(), {what: `${this.name} debugger`});
    this.browser = await new Conn(ver.webSocketDebuggerUrl).open();
    const list = await (await fetch(`http://127.0.0.1:${this.port}/json/list`)).json();
    const page = list.find(t => t.type === 'page');
    this.page = await new Conn(page.webSocketDebuggerUrl).open();
    await this.page.send('Page.enable'); await this.page.send('Runtime.enable'); await this.page.send('Network.enable');
    if (this.mobile) {
      await this.page.send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 3, mobile: true});
      await this.page.send('Emulation.setUserAgentOverride', {userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'});
      await this.page.send('Emulation.setTouchEmulationEnabled', {enabled: true, maxTouchPoints: 5});
    }
    return this;
  }
  // A second tab of the same profile (same storage, same service worker): the same methods, on its own page.
  async tab() {
    const {targetId} = await this.browser.send('Target.createTarget', {url: 'about:blank'});
    const info = await waitFor(async () => (await (await fetch(`http://127.0.0.1:${this.port}/json/list`)).json()).find(t => t.id === targetId), {what: 'new tab'});
    const t = Object.create(this);
    t.name = this.name + ' · pestaña 2';
    t.page = await new Conn(info.webSocketDebuggerUrl).open();
    await t.page.send('Page.enable'); await t.page.send('Runtime.enable'); await t.page.send('Network.enable');
    t.close = async () => { t.page.close(); };
    return t;
  }
  async close() {
    try { await this.browser.send('Browser.close'); } catch {}
    this.page && this.page.close(); this.browser && this.browser.close();
    await waitFor(() => this.proc.exitCode !== null || this.proc.killed, {timeout: 8000, what: 'edge exit'}).catch(() => this.proc.kill());
    await sleep(800);
  }
  async go(url) {
    const loaded = this.page.once('Page.loadEventFired');
    await this.page.send('Page.navigate', {url});
    await Promise.race([loaded, sleep(15000)]);
    await sleep(250);
  }
  async eval(expr) {
    const r = await this.page.send('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true});
    if (r.exceptionDetails) throw new Error(`${this.name}: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  }
  ready() { return waitFor(() => this.eval('!!window.TerraAperta'), {what: `${this.name} platform ready`}); }
  click(sel) { return this.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) throw new Error('no ' + ${JSON.stringify(sel)}); e.click(); return true; })()`); }
  text(sel = 'body') { return this.eval(`(document.querySelector(${JSON.stringify(sel)}) || {}).innerText || ''`); }
  async offline(on) {
    await this.page.send('Network.emulateNetworkConditions', {offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1});
  }
  async downloadsTo(dir) { fs.mkdirSync(dir, {recursive: true}); await this.browser.send('Browser.setDownloadBehavior', {behavior: 'allow', downloadPath: dir}); }
  async setFile(sel, file) {
    const {root} = await this.page.send('DOM.getDocument', {depth: -1});
    const {nodeId} = await this.page.send('DOM.querySelector', {nodeId: root.nodeId, selector: sel});
    await this.page.send('DOM.setFileInputFiles', {nodeId, files: [file]});
  }
}
