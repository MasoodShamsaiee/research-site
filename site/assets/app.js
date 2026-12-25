// Shared helpers for every page. No build step, no dependencies.

let cache;
export async function loadData() {
  if (!cache) cache = fetch('/data/citations.json', { cache: 'no-cache' }).then(r => r.json());
  return cache;
}

/** Hand-kept topic, summary and BibTeX per paper. Pages still work without it. */
export async function loadDetails() {
  try {
    const r = await fetch('/data/papers.json', { cache: 'no-cache' });
    return r.ok ? await r.json() : {};
  } catch { return {}; }
}

export const fmt = n => Number(n).toLocaleString('en-US');

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const regionNames = typeof Intl.DisplayNames === 'function'
  ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
export const countryName = code => {
  try { return regionNames?.of(code) || code; } catch { return code; }
};

const TYPE_LABEL = { 'conference-paper': 'Conference', article: 'Journal', preprint: 'Preprint', 'book-chapter': 'Chapter' };
export const typeLabel = t => TYPE_LABEL[t] || (t ? t.replace(/-/g, ' ') : '');

export const KIND_LABEL = { i: 'independent', s: 'self-citation', c: 'co-author' };

/** Author list with my name in bold, truncated with "et al." */
export function authorsHTML(names, me, max = 8, total = names.length) {
  const shown = names.slice(0, max).map(n => (n === me ? `<b>${esc(n)}</b>` : esc(n)));
  if (total > shown.length) shown.push('et al.');
  return shown.join(', ');
}

export const paperUrl = p => (p?.slug ? `/publications/${p.slug}/` : '/publications/');
export const workLink = w => w.doi || `https://openalex.org/${w.id}`;

export function formatDate(iso) {
  if (!iso) return '';
  const [y, m] = iso.split('-');
  if (!m) return y;
  return new Date(Date.UTC(+y, +m - 1, 1)).toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Copy BibTeX when a [data-bib] button is clicked; if the browser blocks copying, show the text instead. */
export function enableBibtex(root, details) {
  root.addEventListener('click', async e => {
    const b = e.target.closest('[data-bib]');
    if (!b) return;
    const text = details[b.dataset.bib].bibtex;
    try {
      await navigator.clipboard.writeText(text);
      b.textContent = 'Copied'; b.classList.add('done');
      setTimeout(() => { b.textContent = 'Copy BibTeX'; b.classList.remove('done'); }, 1600);
    } catch {
      const box = b.parentElement;
      if (!box.nextElementSibling?.matches('.bib')) {
        box.insertAdjacentHTML('afterend', `<pre class="bib" tabindex="0">${esc(text)}</pre>`);
      }
    }
  });
}

/** One publication row (used on home + publications pages). `info` adds the summary and BibTeX button. */
export function pubItem(p, me, info) {
  const venue = p.venue ? ` · <i>${esc(p.venue)}</i>` : '';
  const doi = p.doi ? ` · <a href="${esc(p.doi)}" target="_blank" rel="noopener">DOI</a>` : '';
  const count = p.citations
    ? `<a class="count" href="${paperUrl(p)}"><strong>${fmt(p.citations)}</strong> citations</a>`
    : `<span class="count"><strong>–</strong> new</span>`;
  return `<li class="pub">
    <a class="title" href="${paperUrl(p)}">${esc(p.title)}</a>
    <div class="meta">${authorsHTML(p.authors, me)}</div>
    <div class="meta"><span class="tag">${esc(typeLabel(p.type))}</span>${p.year}${venue}${doi}</div>
    ${info?.summary ? `<p class="summary">${esc(info.summary)}</p>` : ''}
    ${info?.bibtex ? `<div class="pub-actions"><button type="button" class="chip" data-bib="${esc(p.id)}" aria-live="polite">Copy BibTeX</button></div>` : ''}
    ${count}
  </li>`;
}

/** One citing-work row. */
export function citerItem(c, { me, papersById, showCites = false, kind } = {}) {
  const authors = authorsHTML(c.authors, null, 3, c.n_authors);
  const where = [c.venue && `<i>${esc(c.venue)}</i>`, formatDate(c.date)].filter(Boolean).join(' · ');
  const inst = c.institutions.length ? `<div class="m">${esc(c.institutions.slice(0, 2).join('; '))}${c.countries.length ? ' · ' + c.countries.map(countryName).map(esc).join(', ') : ''}</div>` : '';
  const k = kind && kind !== 'i' ? `<span class="k">${KIND_LABEL[kind]}</span>` : '';
  const cites = showCites && papersById
    ? `<div class="m">→ cites <a href="${paperUrl(papersById[Object.keys(c.cites)[0]])}">${esc(truncate(papersById[Object.keys(c.cites)[0]]?.title, 90))}</a>${Object.keys(c.cites).length > 1 ? ` and ${Object.keys(c.cites).length - 1} more` : ''}</div>`
    : '';
  return `<li class="citer">
    <div class="t"><a href="${esc(workLink(c))}" target="_blank" rel="noopener">${esc(c.title)}</a>${k}</div>
    <div class="m">${authors}${where ? ' · ' + where : ''}</div>
    ${inst}${cites}
  </li>`;
}

export const truncate = (s, n) => (!s || s.length <= n ? s : s.slice(0, n - 1).trimEnd() + '…');

export function setUpdated(data) {
  document.querySelectorAll('[data-updated]').forEach(el => {
    el.textContent = `Citation data from OpenAlex, updated ${data.generated}.`;
  });
}
