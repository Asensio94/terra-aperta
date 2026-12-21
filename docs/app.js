const root = new URL('./', document.currentScript.src);
// Forms that only drive the page never navigate (they used inline onsubmit="return false", which the content
// security policy of the platform pages forbids). Their own handlers still run; only the default is prevented.
if (document.addEventListener) document.addEventListener('submit', e => { if (e.target.matches('form[data-time], form[data-plan], form[data-analysis], form[data-search], form[data-own-filters]')) e.preventDefault(); }, true);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('sw.js', root)).catch(console.warn);
}
const main = document.querySelector('#almanac');
// Which copy is this? The service worker marks a page it served from its cache (sw.js, marked):
// «offline» when nothing answered, «error» when the site answered with an error. A fresh page has no mark,
// so the notice goes away as soon as a reload gets the page itself.
const copy = document.documentElement.dataset.copy;
// Pages saved with the earlier markup (no data-error, no data-saved) still say why: a site error is never
// called «no connection». The offline text of those pages is already right.
const notices = {
  es: {error: 'Copia guardada · No se ha podido actualizar esta página', saved: 'guardada el {d}'},
  fr: {error: 'Copie enregistrée · Impossible de mettre à jour cette page', saved: 'enregistrée le {d}'},
};
let firstText = null;
function copyNotice(el) {
  const lang = (document.documentElement.lang || 'es').slice(0, 2) === 'fr' ? 'fr' : 'es';
  if (firstText === null) firstText = el.textContent;
  const text = copy === 'error' ? el.dataset.error || notices[lang].error : el.dataset.offline || firstText;
  const parts = [text.trim().replace(/\.\s*$/, '')];
  const d = new Date(document.documentElement.dataset.copySaved || NaN);   // an undated copy: no time at all
  if (!isNaN(d)) parts.push((el.dataset.saved || notices[lang].saved).replace('{d}',
    new Intl.DateTimeFormat(lang, {dateStyle: 'long', timeStyle: 'short'}).format(d)));
  el.textContent = parts.join(' · ');
}
function checkEdition() {
  const el = document.querySelector('#offline');
  if (copy) { copyNotice(el); el.hidden = false; }
  else el.hidden = navigator.onLine;
  if (main) {
    const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Madrid'}).format(new Date());
    document.querySelector('#expired').hidden = main.dataset.date === today;
  }
}
for (const event of ['offline','online','pageshow','focus']) window.addEventListener(event, checkEdition);
checkEdition();
if (main) {
  setInterval(checkEdition, 60000);
  const cards = [...main.querySelectorAll('article')];
  const filters = main.querySelector('.filters');
  const key = 'terra-aperta.saved';
  const saved = new Set();
  try {
    for (const id of JSON.parse(localStorage.getItem(key) || '[]')) saved.add(id);
  } catch { document.querySelector('#storage').hidden = false; }

  function show(view) {
    for (const button of filters.children) button.setAttribute('aria-pressed', button.dataset.view === view);
    for (const card of cards) {
      card.querySelector('.save').setAttribute('aria-pressed', saved.has(card.id));
      card.hidden = view === 'saved' && !saved.has(card.id);
    }
    for (const section of main.querySelectorAll('section')) {
      section.hidden = view === 'saved' ? !section.querySelector('article:not([hidden])')
        : view !== 'all' && view !== section.dataset.section;
    }
    document.querySelector('#empty').hidden = view !== 'saved' || cards.some(c => !c.hidden);
  }
  for (const card of cards) {
    const button = card.querySelector('.save');
    button.hidden = false;
    button.onclick = () => {
      if (!saved.delete(card.id)) saved.add(card.id);
      try { localStorage.setItem(key, JSON.stringify([...saved])); }
      catch { document.querySelector('#storage').hidden = false; }
      show(filters.querySelector('[aria-pressed=true]').dataset.view);
      if (card.hidden) filters.querySelector('[aria-pressed=true]').focus();
    };
  }
  for (const button of filters.children) button.onclick = () => show(button.dataset.view);
  filters.hidden = false;
  show(location.hash === '#guardados' ? 'saved' : 'all');   // «Guardados» from the places pages
  const install = document.querySelector('#install');
  install.hidden = Boolean(navigator.standalone);
  let promptEvent;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
  });
  install.onclick = async () => {
    if (!promptEvent) return document.querySelector('dialog').showModal();
    await promptEvent.prompt();
    promptEvent = null;
  };
  window.addEventListener('appinstalled', () => { install.hidden = true; });
}
