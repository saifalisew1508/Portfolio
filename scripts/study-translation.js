import { glossary, hindiLabel } from './study-glossary.js';

// Only public, visible lesson text goes to the translator. Never read form values,
// send HTML, or replace elements (the live diagrams keep their event handlers).
const endpoint = 'https://translate.googleapis.com/translate_a/single';
const rtl = new Set(['ar', 'bal', 'bm-Nkoo', 'ckb', 'dv', 'fa', 'fa-AF', 'iw', 'ms-Arab', 'pa-Arab', 'ps', 'sd', 'ug', 'ur', 'yi']);
const excluded = 'svg, canvas, script, style, pre, code, [translate="no"], [aria-hidden="true"], [contenteditable]';

// Keep inline notation out of the translation. Display equations are marked
// translate="no" in the textbook itself. Reject translations that lose a token.
const expressions = /\S+\s*=\s*\S+(?:\s+(?:[+−×]|cos|sin|exp|ln)\s+\S+)*|q\(E \+ v × B\)|ut \+ ½at²/;
const symbols = /\([A-Z][a-z]?\)|[A-Z]–[A-Z]|\S*[₀-₉⁺⁻²³½ℏλΔωθ]\S*/;
const abbreviations = /\b(?:pH|pOH|HbA1c|DNA|RNA|ATP|ADP|NADH|HCl|RBC|WBC|ALT|AST|TSH|ANC|CBC)\b/;
const notation = new RegExp([expressions, symbols, abbreviations].map(re => re.source).join('|'), 'g');
function protect(text) {
  const values = [];
  const masked = text.replace(notation, token => '⟦' + (values.push(token) - 1) + '⟧');
  return {
    masked,
    restore(line) {
      const used = new Set();
      const output = line.replace(/⟦\s*(\d+)\s*⟧/g, (_, index) => {
        if (used.has(index) || !values[index]) throw Error('Invalid formula reference');
        used.add(index);
        return values[index];
      });
      if (used.size !== values.length || /[⟦⟧]/.test(output)) throw Error('Missing formula');
      return output;
    }
  };
}

async function request(keys, code, controller) {
  const parts = keys.map(protect);
  const source = parts.map(part => part.masked).join('\n');
  const query = new URLSearchParams({ client: 'gtx', sl: 'en', tl: code, dt: 't', q: source });
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(endpoint + '?' + query, {
      signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer'
    });
    if (!response.ok) throw Error('Translation unavailable');
    const [segments] = await response.json();
    // A result must have exactly one line per source. Never shift a clinical
    // description onto the next card if the provider coalesces two entries.
    if (!Array.isArray(segments) || segments.map(s => s[1]).join('') !== source) {
      throw Error('Unexpected source text');
    }
    const lines = segments.map(s => s[0]).join('').trim().split(/\r?\n/);
    if (lines.length !== keys.length || lines.some(line => !line.trim())) {
      throw Error('Incomplete translation');
    }
    // A damaged symbol should only affect its own sentence.
    return parts.map((part, i) => {
      try { return part.restore(lines[i].trim()); } catch { return null; }
    });
  } finally {
    clearTimeout(timeout);
  }
}

export function createReader(root, onStatus) {
  const originals = new WeakMap();
  const dictionaries = new Map();
  const heading = root.querySelector('#translated-heading');
  const observer = new MutationObserver(records => {
    if (records.some(record => !record.target.closest('svg, canvas, .study-model'))) refresh();
  });
  let language = 'en';
  let dictionary;
  let pending;
  let failed;
  const rejected = new Set();

  // Read the current chapter again after each batch. This avoids retaining or
  // writing into cards that a reader closed or replaced while a request ran.
  function collect(restore) {
    const missing = new Set();
    function visit(node) {
      if (!node) return;
      if (restore) {
        if (originals.has(node)) node.nodeValue = originals.get(node);
        return;
      }
      const raw = originals.get(node) ?? node.nodeValue;
      const text = raw.trim().replace(/^(?:← |\d+\.\d+\s+)/, '').replace(/ [→↗]$/, '');
      if (!/[a-zA-Z]{2}/.test(text) || /^(?:[A-Z]{2,5}|HbA1c|pH|pOH)$/.test(text)) return;
      if (language === 'hi' && !dictionary.has(text)) {
        const label = hindiLabel(text, dictionary);
        if (label) dictionary.set(text, label);
      }
      if (!dictionary.has(text)) {
        missing.add(text);
        return;
      }
      originals.set(node, raw);
      const translated = raw.replace(text, () => dictionary.get(text));
      if (node.nodeValue !== translated) node.nodeValue = translated;
    }
    function walk(element) {
      if (element.matches(excluded)) return;
      if (!restore && (element.hidden || element.inert)) return;
      for (const key of ['placeholder', 'aria-label', 'alt']) visit(element.getAttributeNode(key));
      if (!restore && element.tagName === 'DETAILS' && !element.open) {
        const summary = element.querySelector('summary');
        if (summary) walk(summary);
        return;
      }
      for (const child of element.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) visit(child);
        else if (child.nodeType === Node.ELEMENT_NODE) walk(child);
      }
    }
    walk(root);
    return missing;
  }

  async function refresh() {
    if (language === 'en') return;
    const missing = collect(false);
    if (pending) return;
    if (!missing.size) return onStatus('ready');
    if (failed) return onStatus('error');

    const keys = [];
    let length = 0;
    for (const text of missing) {
      if (rejected.has(text)) continue;
      length += encodeURIComponent(text).length + 3;
      if (keys.length && (length > 3500 || keys.length >= 40)) break;
      keys.push(text);
    }
    if (!keys.length) return onStatus('error');
    onStatus('loading');
    const controller = new AbortController();
    pending = controller;
    try {
      const output = await request(keys, language, controller);
      if (controller !== pending) return;
      keys.forEach((key, i) => {
        if (output[i] === null) rejected.add(key);
        else dictionary.set(key, output[i]);
      });
    } catch {
      if (controller !== pending) return;
      failed = true;
    }
    pending = null;
    refresh();
  }

  function select(code, tag) {
    observer.disconnect();
    pending?.abort();
    pending = null;
    failed = false;
    rejected.clear();
    if (language !== 'en') collect(true);
    language = code;
    root.lang = tag;
    root.dir = rtl.has(code) ? 'rtl' : 'ltr';
    heading.hidden = code === 'en';
    heading.previousElementSibling.hidden = code !== 'en';
    if (code === 'en') return onStatus('ready');

    if (!dictionaries.has(code)) dictionaries.set(code, glossary(code));
    dictionary = dictionaries.get(code);
    observer.observe(root, { subtree: true, childList: true, attributeFilter: ['hidden', 'open', 'inert'] });
    refresh();
  }

  function retry() {
    failed = false;
    rejected.clear();
    refresh();
  }

  return { select, retry, lookup: key => language === 'en' ? '' : dictionary.get(key) || '' };
}
