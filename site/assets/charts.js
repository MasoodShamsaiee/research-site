// Small SVG chart helpers: thin rounded columns, hairline grid, hover tooltip, table view.

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

function niceMax(v) {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * pow >= v) return m * pow;
  return v;
}

/** Path for a column whose top corners are rounded (r) and base is square. */
function colPath(x, y, w, h, r) {
  r = Math.min(r, w / 2, h);
  if (h <= 0) return '';
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/**
 * Column chart, optionally stacked.
 * opts: { categories: [..], series: [{name, color (css var), values: [..]}], height }
 */
export function columnChart(container, opts) {
  const { categories, series, height = 240 } = opts;
  const root = document.createElement('div');
  root.className = 'chart';
  container.innerHTML = '';
  if (series.length > 1) {
    const lg = document.createElement('div');
    lg.className = 'legend';
    lg.innerHTML = series.map(s => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join('');
    container.appendChild(lg);
  }
  container.appendChild(root);
  const tip = document.createElement('div');
  tip.className = 'tooltip';
  root.appendChild(tip);

  const totals = categories.map((_, i) => series.reduce((a, s) => a + s.values[i], 0));

  function draw() {
    root.querySelector('svg')?.remove();
    const W = Math.max(280, root.clientWidth);
    const m = { t: 8, r: 4, b: 26, l: 34 };
    const iw = W - m.l - m.r, ih = height - m.t - m.b;
    const max = niceMax(Math.max(1, ...totals));
    const svg = el('svg', { viewBox: `0 0 ${W} ${height}`, role: 'img', 'aria-label': opts.label || 'chart' });

    // grid + y ticks
    const ticks = 4;
    for (let k = 0; k <= ticks; k++) {
      const v = (max / ticks) * k, y = m.t + ih - (v / max) * ih;
      svg.appendChild(el('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, class: k === 0 ? 'base' : 'grid' }));
      const t = el('text', { x: m.l - 8, y: y + 4, 'text-anchor': 'end' });
      t.textContent = Math.round(v).toLocaleString('en-US');
      svg.appendChild(t);
    }

    const band = iw / categories.length;
    const bw = Math.min(24, band * 0.62);
    const labelEvery = Math.ceil(categories.length / Math.floor(iw / 44));
    const hl = el('rect', { class: 'hl', y: m.t, height: ih, width: band, rx: 4, visibility: 'hidden' });
    svg.appendChild(hl);

    categories.forEach((cat, i) => {
      const x = m.l + band * i + (band - bw) / 2;
      let yBase = m.t + ih;
      const g = el('g');
      series.forEach((s, si) => {
        const v = s.values[i];
        if (!v) return;
        const h = (v / max) * ih;
        const isTop = series.slice(si + 1).every(o => !o.values[i]);
        // 2px surface gap between stacked segments
        const gap = yBase < m.t + ih ? 2 : 0;
        const y = yBase - h;
        const hh = Math.max(0, h - gap);
        g.appendChild(isTop
          ? el('path', { d: colPath(x, y, bw, hh, 4), fill: s.color })
          : el('rect', { x, y, width: bw, height: hh, fill: s.color }));
        yBase = y;
      });
      svg.appendChild(g);
      if (i % labelEvery === 0 || i === categories.length - 1) {
        const t = el('text', { x: m.l + band * i + band / 2, y: height - 8, 'text-anchor': 'middle' });
        t.textContent = cat;
        svg.appendChild(t);
      }
      // hit target spans full band
      const hit = el('rect', { class: 'hit', x: m.l + band * i, y: m.t, width: band, height: ih });
      hit.addEventListener('mouseenter', () => {
        hl.setAttribute('x', m.l + band * i);
        hl.setAttribute('visibility', 'visible');
        const rows = series.map(s => `<div class="row"><i style="background:${s.color}"></i>${s.name}<b>${s.values[i]}</b></div>`).join('');
        tip.innerHTML = `<div class="tt-h">${cat}${series.length > 1 ? ` · ${totals[i]} total` : ''}</div>${rows}`;
        tip.style.opacity = 1;
        const px = ((m.l + band * i + band / 2) / W) * root.clientWidth;
        const tw = tip.offsetWidth;
        tip.style.left = Math.min(Math.max(0, px - tw / 2), root.clientWidth - tw) + 'px';
        tip.style.top = '-8px';
        tip.style.transform = 'translateY(-100%)';
      });
      hit.addEventListener('mouseleave', () => { tip.style.opacity = 0; hl.setAttribute('visibility', 'hidden'); });
      svg.appendChild(hit);
    });

    root.insertBefore(svg, tip);
  }

  draw();
  let raf;
  new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); }).observe(root);

  // table view (accessibility + exact numbers)
  const d = document.createElement('details');
  d.className = 'table-view';
  d.innerHTML = `<summary>Show as table</summary><table><thead><tr><th>${opts.categoryName || ''}</th>${series.map(s => `<th>${s.name}</th>`).join('')}${series.length > 1 ? '<th>Total</th>' : ''}</tr></thead><tbody>${categories.map((c, i) => `<tr><td>${c}</td>${series.map(s => `<td>${s.values[i]}</td>`).join('')}${series.length > 1 ? `<td>${totals[i]}</td>` : ''}</tr>`).join('')}</tbody></table>`;
  container.appendChild(d);
}

/**
 * Ranked list with thin proportional bars. rows: [{name, n, label?}] - names must already be HTML-escaped.
 * `label` (optional) is shown instead of n, e.g. a formatted value with units.
 */
export function rankedList(container, rows, { max: fixedMax } = {}) {
  const max = fixedMax ?? Math.max(1e-9, ...rows.map(r => r.n));
  container.innerHTML = `<ol class="ranked">${rows.map(r => `<li>
      <span class="name" title="${r.name}">${r.name}</span><span class="n">${r.label ?? r.n}</span>
      <span class="bar" style="width:${Math.max(0, (r.n / max) * 100)}%"></span></li>`).join('')}</ol>`;
}
