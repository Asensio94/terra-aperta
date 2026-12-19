const root = new URL('./', document.currentScript.src);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('sw.js', root)).catch(console.warn);
}
const main = document.querySelector('#almanac');
// «Offline» also when the device has a network but the site is unreachable and the service worker
// served its saved copy: navigator.onLine alone says nothing about that. The probe goes to a file the
// worker never intercepts, so it reaches the network or fails.
let unreachable = false;
async function probe() {
  try { await fetch(new URL('ediciones/index.json', root), {method: 'HEAD', cache: 'no-store'}); unreachable = false; }
  catch { unreachable = true; }
  checkEdition();
}
function checkEdition() {
  document.querySelector('#offline').hidden = navigator.onLine && !unreachable;
  if (main) {
    const today = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Madrid'}).format(new Date());
    document.querySelector('#expired').hidden = main.dataset.date === today;
  }
}
for (const event of ['offline','online','pageshow','focus']) window.addEventListener(event, checkEdition);
for (const event of ['online','pageshow']) window.addEventListener(event, probe);
checkEdition();
probe();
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
