// UrbanFlex showcase: renders every step from the exported run summaries in ./data/.
import { fmt, esc } from '/assets/app.js?v=3';
import { rankedList } from '/assets/charts.js?v=2';

const get = name => fetch(`/urbanflex/data/${name}`).then(r => (r.ok ? r.json() : null)).catch(() => null);
const [ov, val, das, sample, act, shapes] = await Promise.all(
  ['overview.json', 'validation.json', 'das.json', 'households_sample.json', 'activity.json', 'da_shapes.geojson'].map(get));
const data = { ...ov, validation: val };

// ---------------------------------------------------------------- labels
const ATTR = {
  age_group: 'Age group', gender: 'Gender', labour_force_status: 'Labour force status', education_broad: 'Education',
  commute_mode: 'Commute mode', commute_duration: 'Commute duration', household_type: 'Household type',
  household_size: 'Household size', tenure: 'Tenure', dwelling_type: 'Dwelling type', period_built: 'Period built',
  bedrooms: 'Bedrooms', dwelling_condition: 'Dwelling condition', condominium_status: 'Condominium status',
  core_housing_need: 'Core housing need', housing_suitability: 'Housing suitability', income_category: 'Income',
  family_role: 'Role in household',
};
const HOUSEHOLD_ATTRS = ['household_type', 'tenure', 'dwelling_type', 'period_built', 'bedrooms', 'dwelling_condition',
  'condominium_status', 'core_housing_need', 'housing_suitability'];
const WORDS = { woman_plus: 'Woman+', man_plus: 'Man+', auto: 'Car', not_in_labour_force: 'Not in labour force',
  postsecondary: 'Post-secondary', secondary_or_less: 'Secondary or less', single_detached: 'Single-detached house',
  other_dwelling: 'Other (row, semi-detached, duplex…)', one_person: 'One person' };
function nice(v, attr) {
  if (v == null) return '–';
  const s = String(v);
  if (WORDS[s]) return WORDS[s];
  let t = s.replace(/^(\d+)_to_(\d+)$/, '$1–$2').replace(/^(\d+)_plus$/, '$1+').replace(/^under_(\d+)$/, 'under $1')
    .replace(/_or_before$/, ' or before').replace(/_/g, ' ');
  if (attr === 'commute_duration' && /\d/.test(t)) t += ' min';
  if (attr === 'age_group') t += ' yrs';
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const attrName = a => ATTR[a] || nice(a);
const pick = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
const pct = (x, d = 0) => `${(x * 100).toFixed(d)}%`;
const hhmm = min => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const cssVar = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// ---------------------------------------------------------------- inline numbers
document.querySelectorAll('[data-k]').forEach(el => {
  const v = pick(data, el.dataset.k);
  if (v == null) return;
  el.textContent = el.dataset.fmt === 'pct' ? pct(v) : typeof v === 'number' ? fmt(v) : v;
});

const c = ov.counts;
const tiles = (el, items) => (document.getElementById(el).innerHTML = items.map(([v, l]) =>
  `<div class="stat"><div class="value">${v}</div><div class="label">${l}</div></div>`).join(''));

tiles('hero-stats', [
  [fmt(c.das), 'dissemination areas'],
  [fmt(c.households), 'synthetic households'],
  [fmt(c.persons), 'synthetic people'],
  act ? [act.archetype_validation.archetypes, 'daily household routines'] : [val.support.length, 'linked attributes'],
]);

// ---------------------------------------------------------------- 1. pipeline
const STAGES = {
  'prepare-inputs': ['evidence', 'Load the census targets, the microdata and the DA list.'],
  'evaluate-inputs': ['evidence', 'Check every input exists, is complete and matches its declared source.'],
  harmonize: ['harmonize', 'Recode census and microdata into one shared set of categories and universes.'],
  'assess-support': ['support', 'Confirm donor households exist for every targeted category.'],
  synthesize: ['synthesize', 'Weight donors to each DA, then pick whole households that keep the totals.'],
  'add-indicators': ['next', 'Derive scenario indicators for demand-side studies (proxies, not predictions).'],
  validate: ['validate', 'Compare with the fitted targets and with census tables held out from fitting.'],
  'summarize-results': ['validate', 'Grade each DA against a fixed quality policy.'],
  'build-release': ['validate', 'Package households, persons and provenance as a versioned, hashed release.'],
};
document.getElementById('pipeline').innerHTML = ov.stages.filter(s => STAGES[s.id]).map(s =>
  `<li><a href="#${STAGES[s.id][0]}">${esc(s.label)}</a><span class="t">${STAGES[s.id][1]}</span></li>`).join('');

// ---------------------------------------------------------------- 3. attributes
const support = Object.fromEntries(val.support.map(s => [s.attribute, s]));
const chipList = attrs => attrs.filter(a => support[a]).map(a =>
  `<span>${esc(attrName(a))}<i>${support[a].categories}</i></span>`).join('');
const personAttrs = val.support.map(s => s.attribute).filter(a => !HOUSEHOLD_ATTRS.includes(a));
document.getElementById('attr-groups').innerHTML = `
  <div><b>Household attributes</b><div class="chips">${chipList(HOUSEHOLD_ATTRS)}</div></div>
  <div><b>Person attributes</b><div class="chips">${chipList(personAttrs)}</div></div>
  <p class="small muted" style="grid-column:1/-1;margin:0">Numbers are categories per attribute;
    ${val.support.reduce((a, s) => a + s.categories, 0)} categories in all.</p>`;

// ---------------------------------------------------------------- 4. support
const full = val.support.filter(s => s.status === 'supported' && !s.weak && !s.unsupported).length;
document.getElementById('support-list').innerHTML = `
  <div class="stats" style="margin:8px 0 12px">
    <div class="stat"><div class="value">${full} / ${val.support.length}</div><div class="label">attributes fully supported</div></div>
    <div class="stat"><div class="value">${val.support.reduce((a, s) => a + s.weak, 0)}</div><div class="label">weak categories</div></div>
    <div class="stat"><div class="value">${val.support.reduce((a, s) => a + s.unsupported, 0)}</div><div class="label">targets with no donors</div></div>
  </div>
  <details class="table-view"><summary>Show per attribute</summary><div class="table-scroll"><table class="metrics">
    <thead><tr><th>Attribute</th><th>Categories</th><th>Weak</th><th>No donors</th></tr></thead>
    <tbody>${val.support.map(s => `<tr><td>${esc(attrName(s.attribute))}</td><td>${s.categories}</td><td>${s.weak}</td><td>${s.unsupported}</td></tr>`).join('')}</tbody>
  </table></div></details>`;
tiles('donor-stats', [
  [fmt(c.donor_households_eligible), 'eligible donor households'],
  [fmt(c.donor_households_used), `used at least once (${pct(c.donor_households_used / c.donor_households_eligible)})`],
  [fmt(c.effective_donors), 'effective donors'],
]);

// ---------------------------------------------------------------- 5. synthesize
tiles('synth-stats', [
  [`${fmt(c.converged)}`, `of ${fmt(c.das)} DAs converged (${pct(c.converged / c.das, 1)})`],
  [fmt(c.household_total_abs_error), 'households off target, island-wide'],
  [fmt(c.person_total_abs_error), `people off target, of ${fmt(c.persons)} (≤ ${c.person_total_max_da_error} in any DA)`],
]);

// ---------------------------------------------------------------- 6. validate
const marg = [...val.marginal].sort((a, b) => b.mean_rms_pp - a.mean_rms_pp);
rankedList(document.getElementById('marginal-list'),
  marg.map(m => ({ name: esc(attrName(m.attribute)), n: m.mean_rms_pp, label: `${m.mean_rms_pp.toFixed(2)} pp` })));
document.getElementById('marginal-table').innerHTML = `<thead><tr><th>Attribute</th><th>DAs</th><th>Mean RMS (pp)</th><th>Worst DA (pp)</th><th>Mean TVD</th></tr></thead>
  <tbody>${marg.map(m => `<tr><td>${esc(attrName(m.attribute))}</td><td>${fmt(m.das)}</td><td>${m.mean_rms_pp.toFixed(2)}</td><td>${m.max_pp.toFixed(1)}</td><td>${m.mean_tvd.toFixed(4)}</td></tr>`).join('')}</tbody>`;

const jointName = j => j.split('_x_').map(a => attrName(a).toLowerCase()).join(' × ').replace(/^./, ch => ch.toUpperCase());
const struct = [...val.structural].sort((a, b) => b.median_tvd - a.median_tvd);
rankedList(document.getElementById('structural-list'),
  struct.map(s => ({ name: esc(`${jointName(s.joint)} (${s.geographies} ${s.level === 'CT' ? 'tracts' : 'municipalities'})`),
    n: s.median_tvd, label: s.median_tvd.toFixed(3) })), { max: 0.25 });
document.getElementById('structural-table').innerHTML = `<thead><tr><th>Joint table</th><th>Areas</th><th>Median TVD</th><th>95th pct</th><th>Pooled</th></tr></thead>
  <tbody>${struct.map(s => `<tr><td>${esc(jointName(s.joint))}</td><td>${s.geographies} ${s.level}</td><td>${s.median_tvd.toFixed(3)}</td><td>${s.p95_tvd.toFixed(3)}</td><td>${s.pooled_tvd.toFixed(3)}</td></tr>`).join('')}</tbody>`;

// ---------------------------------------------------------------- 7. map (DA polygons)
const F = Object.fromEntries(das.fields.map((f, i) => [f, i]));
const byDA = new Map(das.rows.map(r => [r[F.da], r]));
const LAYERS = {
  renters: { label: 'Renter households', share: true }, old: { label: 'Built 1960 or before', share: true },
  alone: { label: 'One-person households', share: true }, lowinc: { label: 'Low-income households', share: true },
  apt: { label: 'Apartments', share: true }, need: { label: 'In core housing need', share: true },
  size: { label: 'Average household size', share: false }, home: { label: 'Residents at home', share: true },
};
const RAMP = ['#cce3fd', '#84b9f3', '#338ced', '#1b64be', '#0e3d7e'];
const HOME_BREAKS = [0.6, 0.7, 0.8, 0.9]; // fixed so colours are comparable across hours
const fmtVal = (key, v) => (v == null ? '–' : LAYERS[key]?.share ? pct(v) : v.toFixed(2));

let homeData = null, current = 'renters', breaks = [];
const state = { day: 'weekday', hour: 13 };

function valuesFor(key) {
  if (key === 'home') {
    const idx = new Map(homeData.da.map((d, i) => [d, i]));
    return da => { const i = idx.get(da); const v = i == null ? null : homeData[state.day][i][state.hour]; return v == null ? null : v / 100; };
  }
  return da => byDA.get(da)?.[F[key]] ?? null;
}
function quantileBreaks(key) {
  const v = das.rows.map(r => r[F[key]]).filter(x => x != null).sort((a, b) => a - b);
  return [0.2, 0.4, 0.6, 0.8].map(q => v[Math.floor(q * (v.length - 1))]);
}

const dark = matchMedia('(prefers-color-scheme: dark)').matches;
let map, mapReady = false;

function paint() {
  if (!mapReady) return;
  const val = valuesFor(current);
  for (const f of shapes.features) {
    map.setFeatureState({ source: 'das', id: f.properties.da }, { v: val(f.properties.da) });
  }
  map.setPaintProperty('das-fill', 'fill-color', ['case', ['==', ['feature-state', 'v'], null], 'rgba(0,0,0,0)',
    ['step', ['feature-state', 'v'], RAMP[0], breaks[0], RAMP[1], breaks[1], RAMP[2], breaks[2], RAMP[3], breaks[3], RAMP[4]]]);
}

function legend(key) {
  const b = breaks.map(x => fmtVal(key, x));
  const labels = [`under ${b[0]}`, `${b[0]}–${b[1]}`, `${b[1]}–${b[2]}`, `${b[2]}–${b[3]}`, `${b[3]} and up`];
  const how = key === 'home' ? `${state.day === 'weekday' ? 'Weekday' : state.day[0].toUpperCase() + state.day.slice(1)}, ${hhmm(state.hour * 60)}:`
    : 'by fifths of DAs:';
  document.getElementById('map-legend').innerHTML = `<span>${esc(LAYERS[key].label)}, ${how}</span>
    <span class="ramp-grid">${RAMP.map((c, i) => `<span><i style="background:${c}"></i>${labels[i]}</span>`).join('')}</span>`;
}

async function setLayer(key) {
  if (key === 'home' && !homeData) {
    document.getElementById('map-legend').textContent = 'Loading hourly presence…';
    homeData = await get('da_home.json');
    if (!homeData) { document.getElementById('map-legend').textContent = 'Hourly presence is not available.'; return; }
  }
  current = key;
  document.getElementById('layer').value = key;
  document.getElementById('time-controls').hidden = key !== 'home';
  breaks = key === 'home' ? HOME_BREAKS : quantileBreaks(key);
  legend(key);
  paint();
}

function daPanel(da) {
  const r = byDA.get(da);
  if (!r) return;
  const p = Object.fromEntries(das.fields.map(f => [f, r[F[f]]]));
  let homeRow = '';
  if (homeData) {
    const i = homeData.da.indexOf(da);
    if (i >= 0) {
      const wk = homeData.weekday[i].filter(x => x != null);
      homeRow = `<div><span>At home, weekday low–high</span>${Math.min(...wk)}% – ${Math.max(...wk)}%</div>`;
    }
  }
  document.getElementById('da-panel').innerHTML = `
    <h3>DA ${esc(p.da)} <span class="muted small">census tract ${esc(p.ct ?? '–')}</span></h3>
    <div class="da-grid">
      <div><span>Households · people</span>${fmt(p.hh)} · ${fmt(p.pp)}</div>
      <div><span>Average household size</span>${fmtVal('size', p.size)}</div>
      <div><span>Renters</span>${fmtVal('renters', p.renters)}</div>
      <div><span>Apartments</span>${fmtVal('apt', p.apt)}</div>
      <div><span>Built 1960 or before</span>${fmtVal('old', p.old)}</div>
      <div><span>One-person households</span>${fmtVal('alone', p.alone)}</div>
      <div><span>Low income</span>${fmtVal('lowinc', p.lowinc)}</div>
      <div><span>In core housing need</span>${fmtVal('need', p.need)}</div>
      ${homeRow}
    </div>`;
}

if (window.maplibregl && shapes) {
  map = new maplibregl.Map({
    container: 'map',
    style: `https://tiles.openfreemap.org/styles/${dark ? 'dark' : 'positron'}`,
    center: [-73.72, 45.54], zoom: 9.6, minZoom: 8, maxZoom: 16,
    attributionControl: { compact: true }, cooperativeGestures: true,
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.on('load', () => {
    map.addSource('das', { type: 'geojson', data: shapes, promoteId: 'da' });
    map.addLayer({ id: 'das-fill', type: 'fill', source: 'das', paint: { 'fill-color': 'rgba(0,0,0,0)', 'fill-opacity': 0.82 } });
    map.addLayer({ id: 'das-line', type: 'line', source: 'das',
      paint: { 'line-color': dark ? '#191919' : '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.15, 13, 0.8] } });
    map.addLayer({ id: 'das-hover', type: 'line', source: 'das',
      paint: { 'line-color': cssVar('--ink') || '#191919', 'line-width': 2,
        'line-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 1, 0] } });
    mapReady = true;
    setLayer(current);

    const pop = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10 });
    let hovered = null;
    map.on('mousemove', 'das-fill', e => {
      const da = e.features[0].properties.da;
      if (hovered !== da) {
        if (hovered) map.setFeatureState({ source: 'das', id: hovered }, { hover: false });
        hovered = da;
        map.setFeatureState({ source: 'das', id: da }, { hover: true });
      }
      map.getCanvas().style.cursor = 'pointer';
      const v = valuesFor(current)(da);
      const r = byDA.get(da);
      pop.setLngLat(e.lngLat).setHTML(`<b>DA ${esc(da)}</b><br>${esc(LAYERS[current].label)}: <b>${fmtVal(current, v)}</b><br>${fmt(r?.[F.hh] ?? 0)} households`).addTo(map);
    });
    map.on('mouseleave', 'das-fill', () => {
      if (hovered) map.setFeatureState({ source: 'das', id: hovered }, { hover: false });
      hovered = null; map.getCanvas().style.cursor = ''; pop.remove();
    });
    map.on('click', 'das-fill', e => daPanel(e.features[0].properties.da));
  });
} else {
  document.getElementById('map').innerHTML = '<p class="muted" style="padding:16px">The map could not load.</p>';
}

document.getElementById('layer').addEventListener('change', e => setLayer(e.target.value));
const hourInput = document.getElementById('hour');
const setHour = h => {
  state.hour = h; hourInput.value = h;
  document.getElementById('hour-label').textContent = hhmm(h * 60);
  legend('home'); paint();
};
hourInput.addEventListener('input', e => setHour(+e.target.value));
document.getElementById('day').addEventListener('change', e => { state.day = e.target.value; legend('home'); paint(); });
let timer = null;
document.getElementById('play').addEventListener('click', e => {
  if (timer) { clearInterval(timer); timer = null; e.target.textContent = '▶ Play'; return; }
  e.target.textContent = '❚❚ Pause';
  timer = setInterval(() => setHour((state.hour + 1) % 24), 700);
});
document.getElementById('show-home')?.addEventListener('click', () => setLayer('home'));

// ---------------------------------------------------------------- 8. household
const hhCard = document.getElementById('hh-card');
function showHousehold() {
  const h = sample[Math.floor(Math.random() * sample.length)];
  const attrs = ['household_type', 'tenure', 'dwelling_type', 'period_built', 'bedrooms', 'income_category', 'core_housing_need'];
  const pcols = ['age_group', 'gender', 'family_role', 'labour_force_status', 'education_broad', 'commute_mode', 'commute_duration'];
  hhCard.innerHTML = `
    <div class="top"><h3>${h.household_size === 1 ? 'One person' : `${h.household_size} people`} · DA ${esc(h.da)}</h3>
      <span class="synthetic-tag">synthetic</span></div>
    <div class="hh-attrs">${attrs.map(a => `<div><span>${esc(attrName(a))}</span>${esc(nice(h[a], a))}</div>`).join('')}</div>
    <div class="table-scroll"><table class="people">
      <thead><tr><th>#</th>${pcols.map(a => `<th>${esc(attrName(a))}</th>`).join('')}</tr></thead>
      <tbody>${h.persons.map((p, i) => `<tr><td>${i + 1}</td>${pcols.map(a =>
        `<td>${p[a] === 'not_applicable' ? '<span class="muted">n/a</span>' : esc(nice(p[a], a))}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
}
if (sample?.length) { showHousehold(); document.getElementById('hh-next').addEventListener('click', showHousehold); }

// ---------------------------------------------------------------- 9. activity
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
const offset = min => (min - 240 + 1440) % 1440; // minutes since 04:00

function homeCurve(container, day) {
  const rows = act.home_curve.days[day]; // [minute, lower, central, upper, adults]
  container.innerHTML = '';
  const root = document.createElement('div'); root.className = 'chart'; container.appendChild(root);
  const tip = document.createElement('div'); tip.className = 'tooltip'; root.appendChild(tip);
  const W = Math.max(300, root.clientWidth || 700), H = 240, m = { t: 10, r: 12, b: 26, l: 40 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const y0 = 0.4, y1 = 1;
  const X = min => m.l + (offset(min) / 1440) * iw, Y = v => m.t + ih - ((v - y0) / (y1 - y0)) * ih;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Share of residents at home, ${day}` });
  for (const v of [0.4, 0.6, 0.8, 1]) {
    svg.appendChild(svgEl('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), class: v === y0 ? 'base' : 'grid' }));
    const t = svgEl('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end' }); t.textContent = pct(v); svg.appendChild(t);
  }
  for (let h = 4; h <= 28; h += 4) {
    const t = svgEl('text', { x: m.l + ((h - 4) / 24) * iw, y: H - 8, 'text-anchor': 'middle' }); t.textContent = hhmm((h % 24) * 60); svg.appendChild(t);
  }
  const band = rows.map(r => `${X(r[0])},${Y(r[3])}`).concat([...rows].reverse().map(r => `${X(r[0])},${Y(r[1])}`));
  svg.appendChild(svgEl('polygon', { points: band.join(' '), fill: 'var(--series-1)', opacity: 0.12 }));
  svg.appendChild(svgEl('polyline', { points: rows.map(r => `${X(r[0])},${Y(r[2])}`).join(' '), fill: 'none',
    stroke: 'var(--series-1)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  const cross = svgEl('line', { y1: m.t, y2: m.t + ih, stroke: 'var(--axis)', visibility: 'hidden' });
  const dot = svgEl('circle', { r: 4, fill: 'var(--series-1)', stroke: 'var(--surface)', 'stroke-width': 2, visibility: 'hidden' });
  svg.appendChild(cross); svg.appendChild(dot);
  const hit = svgEl('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent' });
  hit.addEventListener('mousemove', e => {
    const box = svg.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.max(0, Math.min(rows.length - 1, Math.round(((px - m.l) / iw) * rows.length)));
    const r = rows[i];
    cross.setAttribute('x1', X(r[0])); cross.setAttribute('x2', X(r[0])); cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', X(r[0])); dot.setAttribute('cy', Y(r[2])); dot.setAttribute('visibility', 'visible');
    tip.innerHTML = `<div class="tt-h">${hhmm(r[0])}</div><div class="row">At home<b>${pct(r[2], 1)}</b></div>
      <div class="row">Range<b>${pct(r[1])}–${pct(r[3])}</b></div><div class="row">Adults (survey-based)<b>${pct(r[4], 1)}</b></div>`;
    tip.style.opacity = 1;
    const tx = (X(r[0]) / W) * box.width;
    tip.style.left = Math.min(Math.max(0, tx - tip.offsetWidth / 2), box.width - tip.offsetWidth) + 'px';
    tip.style.top = '-8px'; tip.style.transform = 'translateY(-100%)';
  });
  hit.addEventListener('mouseleave', () => { tip.style.opacity = 0; cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); });
  svg.appendChild(hit);
  root.insertBefore(svg, tip);
}

const STRATUM = {
  one_tus_diary_member: 'One adult', multiple_tus_diary_members: 'Several adults',
  tus_and_modelled_presence: 'Adults with children', large_or_multigenerational: 'Large or multigenerational',
};
function sparkline(curves) {
  const W = 200, H = 64, p = 3;
  const line = (vals, dash) => {
    const pts = vals.map((v, i) => `${p + (i / (vals.length - 1)) * (W - 2 * p)},${p + (1 - v) * (H - 2 * p)}`).join(' ');
    return `<polyline points="${pts}" fill="none" stroke="var(--series-${dash ? 2 : 1})" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"${dash ? ' stroke-dasharray="4 3"' : ''}/>`;
  };
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <line x1="0" x2="${W}" y1="${H - p}" y2="${H - p}" class="base"/><line x1="0" x2="${W}" y1="${p}" y2="${p}" class="grid"/>
    ${line(curves.sunday, true)}${line(curves.weekday, false)}</svg>`;
}

if (act) {
  const mt = act.matching;
  tiles('act-stats', [
    [fmt(mt.adults), 'synthetic adults given a diary'],
    [fmt(mt.diaries), 'survey diaries used'],
    [`${(mt.person_days / 1e6).toFixed(1)} M`, 'person-days of routines'],
    [act.archetype_validation.archetypes, 'household routines (archetypes)'],
  ]);
  let day = 'weekday';
  const curveBox = document.getElementById('home-curve');
  homeCurve(curveBox, day);
  document.querySelectorAll('#curve-day button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('#curve-day button').forEach(x => x.classList.toggle('on', x === b));
    day = b.dataset.day; homeCurve(curveBox, day);
  }));
  let rt; new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => homeCurve(curveBox, day), 120); }).observe(curveBox);

  document.getElementById('arch-grid').innerHTML = act.archetypes.map(a => `
    <div class="arch">
      <div class="arch-top"><b>${esc(a.label.charAt(0).toUpperCase() + a.label.slice(1))}</b><span>${pct(a.share, 1)}</span></div>
      <div class="arch-sub">${esc(STRATUM[a.stratum] || nice(a.stratum))} · ${fmt(a.households)} households</div>
      <div class="chart">${sparkline(a.curves)}</div>
      <div class="arch-sub">Weekday daytime at home ${pct(a.weekday_daytime)} · weekend ${pct(a.weekend_daily)}</div>
    </div>`).join('');

  const tr = act.tus_reproduction, av = act.archetype_validation;
  document.getElementById('act-checks').innerHTML =
    `Reprocessing the survey reproduces ${tr.within_published_rounding} of ${tr.comparisons} official Statistics Canada estimates for Quebec
     (table ${esc(tr.reference_table)}) within published rounding. The routines are stable across random seeds (agreement ${av.seed_stability_ari.toFixed(4)})
     and pass every archetype check. One limit is not met yet: the most-used diary stands in for ${pct(mt.max_single_diary_share, 1)} of adults,
     above the 1% cap, so this run is marked <i>diagnostic</i>.`;
}

// ---------------------------------------------------------------- 10. provenance
const pr = ov.population_run;
document.getElementById('run-meta').textContent =
  `Population run ${pr.id} · ${pr.software.name} ${pr.software.version} · contract ${pr.contract} · method ${pr.method} · ` +
  `seed ${pr.random_seed} · started ${pr.started}${ov.activity_run ? ` · Activity run ${ov.activity_run}` : ''}.`;
