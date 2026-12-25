// Visuals for the project pages. Each <div data-viz="name"> is filled by the function of that name.
// Charts redraw to the container's width so text keeps its size on phones.
const NS = 'http://www.w3.org/2000/svg';
const S = (tag, a = {}, text) => {
  const e = document.createElementNS(NS, tag);
  for (const k in a) e.setAttribute(k, a[k]);
  if (text != null) e.textContent = text;
  return e;
};
const H = (html, cls) => { const d = document.createElement('div'); if (cls) d.className = cls; d.innerHTML = html; return d; };
const B = 'var(--series-1)', O = 'var(--series-2)';
const hour = h => `${h % 12 || 12} ${h < 12 ? 'a.m.' : 'p.m.'}`;

/** Redrawing chart area with a tooltip. draw(svg, W, tip) adds the marks. */
function chart(box, height, label, draw) {
  const root = H('', 'chart'); box.append(root);
  const tip = H('', 'tooltip'); root.append(tip);
  let last = 0;
  const go = () => {
    const W = Math.max(260, root.clientWidth); if (W === last) return; last = W;
    root.querySelector('svg')?.remove();
    const svg = S('svg', { viewBox: `0 0 ${W} ${height}`, role: 'img', 'aria-label': label });
    draw(svg, W, {
      show(x, y, html) {
        tip.innerHTML = html; tip.style.opacity = 1;
        tip.style.left = Math.min(Math.max(0, x - tip.offsetWidth / 2), W - tip.offsetWidth) + 'px';
        tip.style.top = y + 'px'; tip.style.transform = 'translateY(calc(-100% - 8px))';
      },
      hide() { tip.style.opacity = 0; },
    });
    root.insertBefore(svg, tip);
  };
  go(); new ResizeObserver(() => requestAnimationFrame(go)).observe(root);
  return { redraw() { last = 0; go(); } };
}
const table = (box, head, rows) => box.append(Object.assign(document.createElement('details'), { className: 'table-view',
  innerHTML: `<summary>Show as table</summary><div class="table-scroll"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${
    rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` }));
const legend = (box, items) => box.append(H(items.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join(''), 'legend'));
function toggles(box, names, label, pick) {
  const row = H('', 'pj-toggle'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', label);
  names.forEach((n, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.setAttribute('aria-pressed', i === 0);
    b.onclick = () => { [...row.children].forEach(x => x.setAttribute('aria-pressed', x === b)); pick(i); };
    row.append(b);
  });
  box.append(row);
}

/** Columns with a value on hover. items: [label, value, tooltip] */
function columns(box, items, { height = 210, label, xName, every = 1, direct }) {
  chart(box, height, label, (svg, W, tip) => {
    const t = 22, b = 44, l = 4, ih = height - t - b, max = Math.max(...items.map(i => i[1])), band = (W - l * 2) / items.length;
    items.forEach(([name, v, tt], i) => {
      const h = v / max * ih, x = l + i * band, w = Math.min(band - 2, 64), bx = x + (band - w) / 2, y = t + ih - h, r = Math.min(4, h);
      if (v) svg.append(S('path', { d: `M${bx} ${t + ih}V${y + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${t + ih}z`, fill: B }));
      if (direct) svg.append(S('text', { x: x + band / 2, y: y - 6, 'text-anchor': 'middle', class: 'strong' }, v));
      if (i % every === 0) svg.append(S('text', { x: x + band / 2, y: t + ih + 17, 'text-anchor': 'middle' }, name));
      const hit = S('rect', { x, y: 0, width: band, height: t + ih, class: 'hit' });
      hit.onmouseenter = () => tip.show(x + band / 2, y, tt); hit.onmouseleave = tip.hide; svg.append(hit);
    });
    svg.append(S('line', { x1: 0, x2: W, y1: t + ih, y2: t + ih, class: 'base' }));
    svg.append(S('text', { x: W / 2, y: height - 6, 'text-anchor': 'middle' }, xName));
  });
}

/** Two 24-hour lines with a shared crosshair. */
function dayLines(box, series, { label, lo, hi, fmt, marks }) {
  legend(box, series.map(s => [s.color, s.name]));
  chart(box, 240, label, (svg, W, tip) => {
    const t = 26, b = 26, l = 6, r = 6, ih = 240 - t - b, X = h => l + h / 23 * (W - l - r), Y = v => t + ih - (v - lo) / (hi - lo) * ih;
    marks.forEach(([a, z, name]) => {
      svg.append(S('rect', { x: X(a), y: t, width: X(z) - X(a), height: ih, class: 'pj-band' }));
      svg.append(S('text', { x: (X(a) + X(z)) / 2, y: 14, 'text-anchor': 'middle' }, name));
    });
    svg.append(S('line', { x1: l, x2: W - r, y1: t + ih, y2: t + ih, class: 'base' }));
    [0, 6, 12, 18].forEach(h => svg.append(S('text', { x: X(h), y: 236, 'text-anchor': h ? 'middle' : 'start' }, h === 0 ? 'midnight' : h === 12 ? 'noon' : hour(h))));
    series.forEach(s => svg.append(S('polyline', { points: s.values.map((v, h) => `${X(h)},${Y(v)}`).join(' '), fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round' })));
    const cross = S('line', { y1: t, y2: t + ih, class: 'base', visibility: 'hidden' }); svg.append(cross);
    const hit = S('rect', { x: 0, y: 0, width: W, height: t + ih, class: 'hit' });
    hit.onmousemove = e => {
      const q = svg.getBoundingClientRect(), h = Math.max(0, Math.min(23, Math.round(((e.clientX - q.left) / q.width * W - l) / (W - l - r) * 23)));
      cross.setAttribute('x1', X(h)); cross.setAttribute('x2', X(h)); cross.setAttribute('visibility', 'visible');
      tip.show(X(h), t + 30, `<div class="tt-h">${hour(h)}</div>` + series.map(s => `<div class="row"><i style="background:${s.color}"></i>${s.name}<b>${fmt(s.values[h])}</b></div>`).join(''));
    };
    hit.onmouseleave = () => { cross.setAttribute('visibility', 'hidden'); tip.hide(); };
    svg.append(hit);
  });
  table(box, ['Hour', ...series.map(s => s.name)], series[0].values.map((_, h) => [hour(h), ...series.map(s => fmt(s.values[h]))]));
}

// ------------------------------------------------------------ isometric buildings (illustrations)
function iso(svg, x, y, w, h, fill, { floors = 0, op = 1 } = {}) {
  const d = w / 2, g = S('g', { fill, opacity: op });
  g.append(S('path', { d: `M${x} ${y - h}l${w} ${-d} ${w} ${d} ${-w} ${d}z`, 'fill-opacity': .45 }));
  if (h) {
    g.append(S('path', { d: `M${x} ${y - h}l${w} ${d}v${h}l${-w} ${-d}z`, 'fill-opacity': .95 }));
    g.append(S('path', { d: `M${x + 2 * w} ${y - h}l${-w} ${d}v${h}l${w} ${-d}z`, 'fill-opacity': .7 }));
    for (let i = 1; i <= floors; i++) {
      const yy = y - h + i * h / (floors + 1);
      g.append(S('path', { d: `M${x} ${yy}l${w} ${d}l${w} ${-d}`, fill: 'none', stroke: 'var(--surface)', 'stroke-width': 1 }));
    }
  }
  // solid backing, so buildings behind don't show through
  svg.append(S('path', { d: `M${x} ${y - h}l${w} ${-d} ${w} ${d}v${h}l${-w} ${d} ${-w} ${-d}z`, fill: 'var(--surface)', stroke: 'var(--surface)', 'stroke-width': 2 }));
  svg.append(g);
}
const BLOCK = [[0, 0, 34], [1, 0, 30], [2, 0, 14], [0, 1, 24], [1, 1, 14], [2, 1, 28], [0, 2, 12], [1, 2, 12], [2, 2, 14]];
function block(box, label, style, extra) {
  const svg = S('svg', { viewBox: '0 0 240 170', role: 'img', 'aria-label': label, class: 'pj-illu' });
  [...BLOCK].map((b, i) => [...b, i]).sort((a, b) => a[0] + a[1] - b[0] - b[1]).forEach(([i, j, h, k]) => {
    const w = 25, x = 95 + (i - j) * 34, y = 78 + (i + j) * 17, s = style(k, h);
    iso(svg, x, y, w, s.h ?? h, s.fill, s);
    if (s.text) svg.append(S('text', { x: x + w, y: y - (s.h ?? h) + 5, 'text-anchor': 'middle', class: 'strong' }, s.text));
  });
  extra?.(svg); box.append(svg);
}
const N1 = 'var(--pj-n1)', N2 = 'var(--pj-n2)';

// small line glyphs, drawn on an 80 x 40 grid
const spark = (d, c = B) => `<svg viewBox="0 0 80 40" class="pj-spark" aria-hidden="true"><path d="M2 38H78" stroke="var(--axis)"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
const ICON = {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>', dial: '<path d="M4 17a9 9 0 1 1 16 0"/><path d="M12 13l4-5M4 20h16"/>',
  home: '<path d="M3 11l9-7 9 7v9H3z"/><path d="M9 20v-6h6v6"/>', heart: '<path d="M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z"/>',
  bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>', people: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M16 5a3.5 3.5 0 0 1 0 7M18 14c3 1 4 3 4 6"/>',
  temp: '<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z"/><path d="M12 9v8"/>',
};
const icon = n => `<svg viewBox="0 0 24 24" class="pj-icon" aria-hidden="true">${ICON[n]}</svg>`;
document.querySelectorAll('[data-icon]').forEach(e => e.insertAdjacentHTML('afterbegin', icon(e.dataset.icon)));

const CLASS = [
  { name: 'Fits: high relevance, high capacity', c: B }, { name: 'Gap: high relevance, low capacity', c: O },
  { name: 'Low relevance, high capacity', c: N2 }, { name: 'Low relevance, low capacity', c: N1 },
];
const PROGRAMS = ['Tarif Flex D', 'Hilo', 'LogisVert', 'Low-income assistance'];
let mapData;
const getMap = () => (mapData ??= fetch('/projects/winter-peak/map.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }));
function drawMap(box, m, prog, label) {
  const svg = S('svg', { viewBox: `-4 -4 1008 ${m.viewBox[1] + 8}`, role: 'img', 'aria-label': label, class: 'pj-map' });
  const paths = m.areas.map(a => { const p = S('path', { d: a.d, fill: CLASS[a.c[prog]].c, 'fill-rule': 'evenodd' }); svg.append(p); return p; });
  box.append(svg); return { svg, paths };
}

const VIZ = {
  // ---------------------------------------------------------- demand drivers
  baseHist(box) {
    const n = [11, 27, 26, 14, 13, 7, 10, 12, 8, 3], a = 5.87, w = 1.08;
    const rng = i => `${(a + i * w).toFixed(1)}–${(a + (i + 1) * w).toFixed(1)}`;
    columns(box, n.map((v, i) => [(a + (i + .5) * w).toFixed(1), v, `<div class="tt-h">${v} areas</div>${rng(i)} kWh per person per day`]),
      { label: 'Histogram of base load across 131 postal areas, from about 6 to 17 kWh per person per day', xName: 'Base load (kWh per person per day)', direct: true });
    table(box, ['Base load', 'Areas'], n.map((v, i) => [rng(i), v]));
  },
  funnel(box) {
    box.append(H(`<div class="pj-sources"><span>${icon('bolt')}Hourly electricity<small>4 winters</small></span><span>${icon('people')}2021 census<small>150+ variables</small></span><span>${icon('temp')}Outdoor temperature<small>daily</small></span></div>`));
    const svg = S('svg', { viewBox: '0 0 300 62', role: 'img', 'aria-label': 'Of more than 150 census variables, 24 were kept', class: 'pj-illu' });
    for (let i = 0; i < 150; i++) svg.append(S('circle', { cx: 6 + (i % 30) * 9.9, cy: 7 + Math.floor(i / 30) * 11.5, r: 3.6, fill: (i * 37) % 150 < 24 ? B : N1 }));
    box.append(svg, H('<b>24</b> of 150+ census variables kept', 'pj-cap'));
  },
  changePoint(box) {
    const A = [['G2A', 'Québec City', 15.47, 1.06, 12.30], ['H4K', 'Montréal', 11.30, 1.42, 12.72], ['H3T', 'Montréal', 5.91, .47, 15.48]];
    const say = ['High base load: uses a lot even in mild weather.', 'Steep heating slope: every colder degree costs more.', 'Early heating: starts at 15.5 °C, sooner than the others.'];
    let cur = 0; const cap = H('', 'pj-cap');
    let c; toggles(box, ['High base load', 'Steep slope', 'Early heating'], 'Choose an area', i => { cur = i; c.redraw(); });
    c = chart(box, 260, 'Fitted electricity use against outdoor temperature for three postal areas', (svg, W, tip) => {
      const l = 30, b = 40, t = 10, T0 = -20, T1 = 20, X = v => l + (v - T0) / (T1 - T0) * (W - l - 8), Y = v => t + (1 - v / 60) * (260 - t - b);
      const f = (a, x) => a[2] + a[3] * Math.max(0, a[4] - x);
      [0, 20, 40, 60].forEach(v => { svg.append(S('line', { x1: l, x2: W - 8, y1: Y(v), y2: Y(v), class: v ? 'grid' : 'base' })); svg.append(S('text', { x: l - 6, y: Y(v) + 4, 'text-anchor': 'end' }, v)); });
      [-20, -10, 0, 10, 20].forEach(v => svg.append(S('text', { x: X(v), y: 260 - b + 17, 'text-anchor': v === 20 ? 'end' : 'middle' }, `${v}°`)));
      svg.append(S('text', { x: W / 2, y: 256, 'text-anchor': 'middle' }, 'Outdoor temperature (°C)'));
      const order = [0, 1, 2].filter(i => i !== cur).concat(cur);
      order.forEach(i => { const a = A[i], on = i === cur;
        svg.append(S('polyline', { points: [T0, a[4], T1].map(x => `${X(x)},${Y(f(a, x))}`).join(' '), fill: 'none', stroke: on ? B : 'var(--axis)', 'stroke-width': on ? 2.5 : 1.5, 'stroke-linejoin': 'round' })); });
      const a = A[cur];
      svg.append(S('line', { x1: X(a[4]), x2: X(a[4]), y1: Y(a[2]), y2: Y(0), stroke: B, 'stroke-dasharray': '3 3' }));
      svg.append(S('circle', { cx: X(a[4]), cy: Y(a[2]), r: 5, fill: B, stroke: 'var(--surface)', 'stroke-width': 2 }));
      const hit = S('rect', { x: l, y: 0, width: W - l, height: 260 - b, class: 'hit' });
      hit.onmousemove = e => { const q = svg.getBoundingClientRect(), x = Math.max(T0, Math.min(T1, Math.round(T0 + ((e.clientX - q.left) / q.width * W - l) / (W - l - 8) * (T1 - T0))));
        tip.show(X(x), Y(f(a, x)), `<div class="tt-h">${x} °C</div>${A.map((z, i) => `<div class="row">${z[0]}<b>${f(z, x).toFixed(0)} kWh</b></div>`).join('')}`); };
      hit.onmouseleave = tip.hide; svg.append(hit);
      cap.innerHTML = `<b>${a[0]}, ${a[1]}.</b> ${say[cur]}`;
    });
    box.append(cap);
    table(box, ['Area', 'Base load', 'Heating slope (per °C)', 'Change point (°C)'], A.map(a => [a[0], a[2], a[3], a[4]]));
  },
  rhythms(box) {
    dayLines(box, [
      { name: 'One evening peak', color: B, values: [.12, .05, .02, .02, .05, .10, .22, .32, .33, .32, .32, .34, .38, .37, .55, .61, .77, .95, .99, .91, .78, .63, .46, .29] },
      { name: 'Two peaks', color: O, values: [.15, .07, .05, .07, .15, .35, .71, .92, .79, .71, .31, .33, .36, .34, .36, .57, .65, .83, .83, .75, .64, .50, .34, .20] },
    ], { label: 'Typical load over the day for the two groups of areas', lo: 0, hi: 1.05, fmt: v => v.toFixed(2), marks: [[6, 9, 'morning'], [17, 20, 'evening']] });
  },
  drivers(box) {
    const R = [['Commuting by car', 1, 0, -1, 1], ['Employment', 1, 0, -1, 1], ['Residents aged 45–69', 1, 1, 0, 0], ['Homes built by 1960', 0, 1, 1, 1],
      ['Homes built since 2006', -1, -1, -1, 0], ['Apartments, 5+ storeys', 0, -1, -1, 0], ['Families of 3 to 4', -1, 1, 1, 0], ['Crowded homes', -1, -1, 0, 0], ['Lowest incomes', -1, 0, 0, -1]];
    const cell = v => v ? `<span class="pj-dir ${v > 0 ? 'up' : 'dn'}"><i aria-hidden="true">${v > 0 ? '▲' : '▼'}</i>${v > 0 ? 'more' : 'less'}</span>` : '<span class="muted" aria-label="no clear link">·</span>';
    box.append(H(`<table class="pj-matrix"><thead><tr><th>Areas with more…</th><th>Base load</th><th>Heating slope</th><th>Early heating</th><th>Two daily peaks</th></tr></thead><tbody>${
      R.map(r => `<tr><th>${r[0]}</th>${r.slice(1).map(v => `<td>${cell(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`, 'table-scroll'));
  },
  actions(box) {
    const L = [['High base load', 'M4 12L40 20H76', 'Efficient appliances, home audits and smart controls'], ['Steep heating slope', 'M4 4L46 32H76', 'Insulation, windows and better heating, with financing where money is tight'],
      ['Early heating', 'M4 14L62 32H76', 'Programmable thermostats and subsidised efficiency work'], ['Two daily peaks', 'M2 34C14 34 14 8 24 8S34 30 42 28 50 6 60 6 70 28 78 30', 'Time-based rates and real-time incentives'],
      ['One evening peak', 'M2 34C20 34 26 26 40 26S50 5 60 5 70 28 78 30', 'Automation, since there may be less room to respond to prices']];
    box.className = 'pj-actions';
    box.innerHTML = L.map(([n, d, t]) => `<div class="card">${spark(d)}<h3>${n}</h3><p>${t}</p></div>`).join('');
  },

  // ---------------------------------------------------------- winter peak
  peakShare(box) {
    box.append(H(`<div class="pj-houses" role="img" aria-label="Six of ten houses highlighted: homes can drive up to 60% of peak demand">${
      Array.from({ length: 10 }, (_, i) => `<span class="${i < 6 ? 'on' : ''}">${icon('home')}</span>`).join('')}</div><div class="pj-cap"><b>Up to 60%</b> of Quebec's peak demand can come from homes</div>`));
  },
  winterDays(box) {
    dayLines(box, [
      { name: 'Steady daytime use', color: B, values: [-1.1, -1.39, -1.54, -1.58, -1.48, -1.14, -.53, .1, .31, .31, .33, .43, .58, .45, .33, .39, .74, 1.24, 1.46, 1.34, 1.01, .54, -.04, -.65] },
      { name: 'Morning and evening peaks', color: O, values: [-.84, -1.13, -1.24, -1.24, -1.06, -.54, .33, .96, .68, .17, -.21, -.37, -.43, -.58, -.62, -.36, .35, 1.23, 1.66, 1.59, 1.31, .82, .15, -.55] },
    ], { label: 'The two typical winter day shapes in Montréal', lo: -1.9, hi: 1.8, fmt: v => (v > 0 ? '+' : '') + v.toFixed(1), marks: [[6, 9, 'morning'], [17, 20, 'evening']] });
  },
  importance(box) {
    const L = [['Aged 20–24', 501], ['Immigration', 482], ['Period of construction', 318], ['Household type', 313], ['Dwelling characteristics', 308], ['Household size', 259], ['Dwelling type', 244], ['Housing cost burden', 206]];
    box.append(Object.assign(document.createElement('ol'), { className: 'ranked', innerHTML: L.map(([n, v]) =>
      `<li><span class="name">${n}</span><span class="n">${(v / 1e4).toFixed(3)}</span><span class="track"><span class="bar" style="width:${v / 5.01}%"></span></span></li>`).join('') }));
  },
  quadrant(box) {
    const svg = S('svg', { viewBox: '0 0 320 230', role: 'img', 'aria-label': 'Two by two grid: relevance to the grid against capacity to take part', class: 'pj-illu' });
    [[1, 0, 0, 'Fits', 'good target'], [0, 0, 1, 'Gap', 'needs other support'], [1, 1, 2, 'Low priority', 'can, but matters less'], [0, 1, 3, 'Minimal', 'little effect']].forEach(([x, y, k, a, b]) => {
      const X = 34 + x * 142, Y = 6 + y * 94;
      svg.append(S('rect', { x: X, y: Y, width: 138, height: 90, rx: 6, fill: CLASS[k].c, 'fill-opacity': k < 2 ? .22 : .35 }), S('rect', { x: X, y: Y, width: 5, height: 90, rx: 2, fill: CLASS[k].c }));
      svg.append(S('text', { x: X + 18, y: Y + 42, class: 'strong' }, a), S('text', { x: X + 18, y: Y + 60 }, b));
    });
    svg.append(S('text', { x: 175, y: 216, 'text-anchor': 'middle' }, 'Capacity to take part →'), S('text', { transform: 'translate(20 98) rotate(-90)', 'text-anchor': 'middle' }, 'Relevance to the grid →'));
    box.append(svg);
  },
  async programMap(box) {
    const m = await getMap(), wrap = H('', 'pj-mapwrap'), left = H('', 'chart'), side = H('', 'pj-counts'); let prog = 0;
    toggles(box, PROGRAMS, 'Choose a program', i => { prog = i; paint(); });
    const { svg, paths } = drawMap(left, m, 0, 'Map of 79 postal areas on the Island of Montréal, coloured by how well a program fits');
    const tip = H('', 'tooltip'); left.append(tip); wrap.append(left, side); box.append(wrap);
    const names = () => prog === 3 ? ['High relevance, high vulnerability', 'High relevance, lower vulnerability', 'Low relevance, high vulnerability', 'Low relevance, lower vulnerability']
      : ['Fits: high relevance, high capacity', 'Gap: high relevance, low capacity', 'Low relevance, high capacity', 'Low relevance, low capacity'];
    function paint() {
      m.areas.forEach((a, i) => paths[i].setAttribute('fill', CLASS[a.c[prog]].c));
      side.innerHTML = names().map((n, k) => { const c = m.areas.filter(a => +a.c[prog] === k).length;
        return `<div><b>${c}</b> ${n}<span class="pj-dots">${`<i style="background:${CLASS[k].c}"></i>`.repeat(c)}</span></div>`; }).join('');
    }
    paths.forEach((p, i) => {
      p.onmousemove = e => { const q = left.getBoundingClientRect(); tip.innerHTML = PROGRAMS.map((n, k) => `<div class="row"><i style="background:${CLASS[m.areas[i].c[k]].c}"></i>${n}<b>${['fits', 'gap', 'low relevance', 'low relevance'][m.areas[i].c[k]]}</b></div>`).join('');
        tip.style.opacity = 1; tip.style.left = Math.min(Math.max(0, e.clientX - q.left - tip.offsetWidth / 2), q.width - tip.offsetWidth) + 'px'; tip.style.top = e.clientY - q.top + 'px'; tip.style.transform = 'translateY(calc(-100% - 12px))'; };
      p.onmouseleave = () => { tip.style.opacity = 0; };
    });
    paint();
  },
  async coverage(box) {
    const m = await getMap(), n = [0, 0, 0, 0, 0]; m.areas.forEach(a => n[[...a.c].filter(x => x === '0').length]++);
    columns(box, n.map((v, i) => [i === 0 ? 'None' : i, v, `<div class="tt-h">${v} area${v === 1 ? '' : 's'}</div>fit ${i} of 4 programs`]), { label: `Areas by number of programs that fit: ${n.join(', ')}`, xName: 'Number of programs that fit the area', direct: true, height: 200 });
  },

  cityRank(box) { const r = { 5: 1, 3: 2, 0: 3 }; block(box, 'The three highest-priority buildings are numbered', k => r[k] ? { fill: B, floors: 3, text: r[k] } : { fill: N1 }); },

  // ---------------------------------------------------------- overview thumbnails
  thumbDrivers(box) { box.innerHTML = `<svg viewBox="0 0 240 130" class="pj-illu" aria-hidden="true"><path d="M14 118H230" class="base"/>${[[16, 88, 150], [34, 100, 165], [58, 106, 182]].map(([y, z, x], i) => `<path d="M16 ${y}L${x} ${z}H228" fill="none" stroke="${i ? 'var(--axis)' : B}" stroke-width="${i ? 2 : 3}" stroke-linejoin="round"/>`).join('')}<circle cx="150" cy="88" r="6" fill="${B}"/></svg>`; },
  thumbPeople(box) {
    const svg = S('svg', { viewBox: '0 0 240 130', class: 'pj-illu', 'aria-hidden': 'true' });
    for (let i = 0; i < 24; i++) { const x = 20 + (i % 8) * 28, y = 24 + Math.floor(i / 8) * 40, c = [B, O, N2][(i * 5 + (i >> 2)) % 3], k = 1 + (i * 7) % 3;
      for (let j = 0; j < k; j++) svg.append(S('circle', { cx: x + j * 6, cy: y - 6, r: 4, fill: c }), S('path', { d: `M${x + j * 6 - 5} ${y + 10}v-5a5 5 0 0 1 10 0v5z`, fill: c, stroke: 'var(--surface)', 'stroke-width': 1 })); }
    box.append(svg);
  },
  async thumbMap(box) { const { svg } = drawMap(box, await getMap(), 1, ''); svg.setAttribute('aria-hidden', 'true'); },
  thumbCity(box) { VIZ.cityRank(box); box.firstChild.setAttribute('aria-hidden', 'true'); },
};
document.querySelectorAll('[data-viz]').forEach(async box => {
  try { await VIZ[box.dataset.viz](box); } catch (e) { console.warn('Visual not available:', box.dataset.viz, e); box.append(H('This visual could not load.', 'pj-cap')); }
});
