import { languages } from './study-languages.js';
import { createReader } from './study-translation.js';

const byId = id => document.getElementById(id);
const button = byId('study-language');
const picker = byId('language-picker');
const search = byId('language-search');
const list = byId('language-list');
const count = byId('language-count');
const status = byId('translation-status');
const retry = byId('translation-retry');
const storageKey = 'study-language';
const reader = createReader(document.querySelector('.learn-wrap'), showStatus);
// Include already translated chapter and topic names in the local book search.
window.StudyTranslationFor = reader.lookup;
window.addEventListener('online', reader.retry);
let selected;

function normalize(text) {
  // Ignore Latin accents without stripping meaningful vowel marks from Indic scripts.
  return text.toLowerCase().normalize('NFD').replace(/([a-z])\p{M}+/gu, '$1')
    .replace(/[’'ʼ]/g, '').replace(/[-_]/g, ' ').trim();
}

const options = languages.map(([code, name, native, aliases = '']) => ({
  code, name, native,
  tag: Intl.getCanonicalLocales(code)[0],
  terms: [code, name, native, ...aliases.split(' ')].map(normalize)
}));
const byCode = new Map(options.map(option => [option.code, option]));
const preferred = (navigator.languages || []).map(locale =>
  options.find(x => x.tag === locale) || options.find(x => x.tag === locale.split('-')[0])
);

function showStatus(state) {
  status.hidden = state === 'ready';
  retry.hidden = state !== 'error';
  status.querySelector('span').textContent = state === 'error'
    ? 'Some text is still in English. Check your connection and retry.'
    : state === 'loading' ? 'Translating…' : '';
}

function selectLanguage(option) {
  selected = option;
  button.querySelector('bdi').textContent = option.code === 'en' ? 'Language' : option.native;
  button.querySelector('bdi').lang = option.tag;
  button.setAttribute('aria-label', 'Study language, ' + option.name);
  button.title = 'Study language · ' + option.name;
  reader.select(option.code, option.tag);
  try { localStorage.setItem(storageKey, option.code); } catch {}
}

function results() {
  const q = normalize(search.value);
  if (!q) {
    return [...new Set([selected, byCode.get('en'), ...preferred, byCode.get('hi'), byCode.get('ur'), ...options].filter(Boolean))];
  }
  const rank = x => x.terms.includes(q) ? 0 : x.terms.some(term => term.startsWith(q)) ? 1 : 2;
  return options.filter(x => x.terms.some(term => term.includes(q)))
    .sort((a, b) => rank(a) - rank(b));
}

function render() {
  const matches = results();
  count.textContent = matches.length ? matches.length + (matches.length === 1 ? ' option' : ' options')
    : 'No languages found. Try a different name or code.';
  const rows = matches.map(option => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'language-option';
    row.dataset.code = option.code;
    row.setAttribute('aria-pressed', String(option === selected));

    const native = document.createElement('bdi');
    native.lang = option.tag;
    native.textContent = option.native;
    row.append(native);
    if (option.native !== option.name || option.code === 'en') {
      const label = document.createElement('small');
      label.textContent = option.code === 'en' ? 'Original' : option.name;
      row.append(label);
    }
    return row;
  });
  list.replaceChildren(...rows);
  list.scrollTop = 0;
}

button.addEventListener('click', () => {
  search.value = '';
  render();
  picker.showModal();
  button.setAttribute('aria-expanded', 'true');
  search.focus();
});
byId('language-close').onclick = () => picker.close();
picker.addEventListener('click', event => {
  if (event.target === picker) picker.close();
});
picker.addEventListener('close', () => {
  button.setAttribute('aria-expanded', 'false');
  button.focus({ preventScroll: true });
});
search.addEventListener('input', render);
search.addEventListener('keydown', event => {
  if (event.isComposing) return;
  if (event.key === 'ArrowDown') list.firstElementChild?.focus();
  if (event.key === 'Enter') {
    event.preventDefault();
    list.firstElementChild?.click();
  }
});
list.addEventListener('keydown', event => {
  const row = event.target.closest('button');
  if (!row) return;
  const next = {
    ArrowUp: row.previousElementSibling || search,
    ArrowDown: row.nextElementSibling,
    Home: list.firstElementChild,
    End: list.lastElementChild
  }[event.key];
  if (next instanceof HTMLElement) { event.preventDefault(); next.focus(); }
});
list.addEventListener('click', event => {
  const row = event.target.closest('button');
  if (!row) return;
  picker.close();
  selectLanguage(byCode.get(row.dataset.code));
});
retry.onclick = () => reader.retry();
byId('translation-original').onclick = () => selectLanguage(byCode.get('en'));

let saved;
try { saved = localStorage.getItem(storageKey); } catch {}
selectLanguage(byCode.get(saved) || byCode.get('en'));
