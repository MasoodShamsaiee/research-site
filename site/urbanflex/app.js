// UrbanFlex showcase: renders every step from the exported run summaries in ./data/.
import { fmt, esc } from '/assets/app.js';
import { rankedList } from '/assets/charts.js';

const get = name => fetch(`/urbanflex/data/${name}`).then(r => (r.ok ? r.json() : null)).catch(() => null);
const [ov, val, das, sample, act] = await Promise.all(
  ['overview.json', 'validation.json', 'das.json', 'households_sample.json', 'activity.json'].map(get));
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
function duration(sec) {
  if (sec < 60) return `${Math.round(sec)} s`;
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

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
  [duration(ov.population_run.elapsed_minutes * 60), 'one full run'],
]);

// ---------------------------------------------------------------- 1. pipeline
const STAGE_ANCHOR = { 'prepare-inputs': 'evidence', 'evaluate-inputs': 'evidence', harmonize: 'harmonize',
  'assess-support': 'support', synthesize: 'synthesize', 'add-indicators': 'next', validate: 'validate',
  'summarize-results': 'validate', 'build-release': 'validate' };
document.getElementById('pipeline').innerHTML = ov.stages.filter(s => STAGE_ANCHOR[s.id]).map(s =>
  `<li><a href="#${STAGE_ANCHOR[s.id]}">${esc(s.label)}</a><span class="t">${duration(s.seconds)}</span></li>`).join('');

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
  [duration(ov.stages.find(s => s.id === 'synthesize')?.seconds || 0), 'to synthesize the island'],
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

const STATUS = {
  P: { key: 'PASS', label: 'Pass', color: 'var(--st-pass)', hex: '#0aac23' },
  W: { key: 'PASS_WITH_WARNING', label: 'Pass with warning', color: 'var(--st-warn)', hex: '#fbb315', dark: true },
  F: { key: 'FAIL_FIT', label: 'Fit failure', color: 'var(--st-fit)', hex: '#f18a59' },
  I: { key: 'FAIL_INTEGRITY', label: 'Integrity failure', color: 'var(--st-int)', hex: '#dc3c3d' },
};
const counts = val.quality.status_counts;
const totalDA = Object.values(counts).reduce((a, b) => a + b, 0);
document.getElementById('status-bar').innerHTML = Object.values(STATUS).map(s => {
  const n = counts[s.key] || 0, share = n / totalDA;
  return n ? `<div style="flex:${n};background:${s.color}" class="${s.dark ? 'dark-ink' : ''}" title="${s.label}: ${fmt(n)} DAs (${pct(share, 1)})">${share > 0.07 ? pct(share) : ''}</div>` : '';
}).join('');
document.getElementById('status-bar').setAttribute('aria-label', Object.values(STATUS).map(s => `${s.label} ${counts[s.key] || 0}`).join(', '));
document.getElementById('status-legend').innerHTML = Object.values(STATUS).map(s =>
  `<span><i style="background:${s.color}"></i>${s.label} · ${fmt(counts[s.key] || 0)}</span>`).join('');

// ---------------------------------------------------------------- 7. map
const F = Object.fromEntries(das.fields.map((f, i) => [f, i]));
const rows = das.rows;
const LAYERS = {
  renters: { label: 'Renter households', share: true }, old: { label: 'Built 1960 or before', share: true },
  alone: { label: 'One-person households', share: true }, lowinc: { label: 'Low-income households', share: true },
  apt: { label: 'Apartments', share: true }, need: { label: 'In core housing need', share: true },
  size: { label: 'Average household size', share: false }, status: { label: 'Release status' },
};
const RAMP = ['#cce3fd', '#84b9f3', '#338ced', '#1b64be', '#0e3d7e'];

function quantileBreaks(key) {
  const v = rows.map(r => r[F[key]]).filter(x => x != null).sort((a, b) => a - b);
  return [0.2, 0.4, 0.6, 0.8].map(q => v[Math.floor(q * (v.length - 1))]);
}
const fmtVal = (key, v) => (v == null ? '–' : LAYERS[key]?.share ? pct(v) : v.toFixed(2));

const geojson = {
  type: 'FeatureCollection',
  features: rows.filter(r => r[F.lat] != null).map((r, i) => ({
    type: 'Feature', id: i, geometry: { type: 'Point', coordinates: [r[F.lon], r[F.lat]] },
    properties: Object.fromEntries(das.fields.map(f => [f, r[F[f]]])),
  })),
};

const dark = matchMedia('(prefers-color-scheme: dark)').matches;
const surface = dark ? '#191919' : '#ffffff';
let map, current = 'renters';

function colorExpr(key) {
  if (key === 'status') return ['match', ['get', 'status'], 'P', STATUS.P.hex, 'W', STATUS.W.hex, 'F', STATUS.F.hex, 'I', STATUS.I.hex, '#999'];
  const b = quantileBreaks(key);
  return ['case', ['==', ['get', key], null], '#999',
    ['step', ['get', key], RAMP[0], b[0], RAMP[1], b[1], RAMP[2], b[2], RAMP[3], b[3], RAMP[4]]];
}

function legend(key) {
  const el = document.getElementById('map-legend');
  if (key === 'status') {
    el.innerHTML = `<span class="legend-list">${Object.values(STATUS).map(s => `<span><i style="background:${s.color}"></i>${s.label}</span>`).join('')}</span>`;
    return;
  }
  const b = quantileBreaks(key).map(x => fmtVal(key, x));
  const labels = [`under ${b[0]}`, `${b[0]}–${b[1]}`, `${b[1]}–${b[2]}`, `${b[2]}–${b[3]}`, `${b[3]} and up`];
  el.innerHTML = `<span>${esc(LAYERS[key].label)}, by fifths of DAs:</span>
    <span class="ramp-grid">${RAMP.map((c, i) => `<span><i style="background:${c}"></i>${labels[i]}</span>`).join('')}</span>`;
}

function setLayer(key) {
  current = key;
  document.getElementById('layer').value = key;
  if (map?.getLayer('das')) map.setPaintProperty('das', 'circle-color', colorExpr(key));
  legend(key);
}

function daPanel(p) {
  const s = STATUS[p.status] || { label: p.status, color: '#999' };
  document.getElementById('da-panel').innerHTML = `
    <h3>DA ${esc(p.da)} <span class="muted small">census tract ${esc(p.ct ?? '–')}</span></h3>
    <div class="da-grid">
      <div><span>Status</span><span class="status-pill"><i style="background:${s.color}"></i>${s.label}</span></div>
      <div><span>Worst category error</span>${p.err != null ? pct(p.err, 1) : '–'}${p.worst ? ` <span class="muted">(${esc(attrName(p.worst))})</span>` : ''}</div>
      <div><span>Households · people</span>${fmt(p.hh)} · ${fmt(p.pp)}</div>
      <div><span>Average household size</span>${fmtVal('size', p.size)}</div>
      <div><span>Renters</span>${fmtVal('renters', p.renters)}</div>
      <div><span>Built 1960 or before</span>${fmtVal('old', p.old)}</div>
      <div><span>One-person households</span>${fmtVal('alone', p.alone)}</div>
      <div><span>Low income</span>${fmtVal('lowinc', p.lowinc)}</div>
    </div>`;
}

if (window.maplibregl) {
  map = new maplibregl.Map({
    container: 'map',
    style: `https://tiles.openfreemap.org/styles/${dark ? 'dark' : 'positron'}`,
    center: [-73.72, 45.54], zoom: 9.6, minZoom: 8, maxZoom: 15,
    attributionControl: { compact: true },
    cooperativeGestures: true,
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.on('load', () => {
    map.addSource('das', { type: 'geojson', data: geojson });
    map.addLayer({
      id: 'das', type: 'circle', source: 'das',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 2.4, 11, 4.5, 13, 9, 15, 16],
        'circle-color': colorExpr(current),
        'circle-stroke-color': surface, 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 9, 0.3, 13, 1.2],
        'circle-opacity': 0.92,
      },
    });
    const pop = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
    map.on('mousemove', 'das', e => {
      map.getCanvas().style.cursor = 'pointer';
      const p = e.features[0].properties;
      const v = current === 'status' ? (STATUS[p.status]?.label || p.status) : fmtVal(current, p[current] === 'null' ? null : p[current]);
      pop.setLngLat(e.features[0].geometry.coordinates)
        .setHTML(`<b>DA ${esc(p.da)}</b><br>${esc(LAYERS[current].label)}: <b>${v}</b><br>${fmt(p.hh)} households`).addTo(map);
    });
    map.on('mouseleave', 'das', () => { map.getCanvas().style.cursor = ''; pop.remove(); });
    map.on('click', 'das', e => daPanel(e.features[0].properties));
  });
} else {
  document.getElementById('map').innerHTML = '<p class="muted" style="padding:16px">The map could not load.</p>';
}
document.getElementById('layer').addEventListener('change', e => setLayer(e.target.value));
document.getElementById('show-quality').addEventListener('click', () => setLayer('status'));
legend(current);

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
if (act) {
  const mod = await import('/urbanflex/activity.js');
  mod.renderActivity(document.getElementById('activity-body'), act);
}

// ---------------------------------------------------------------- 10. provenance
const pr = ov.population_run;
document.getElementById('run-meta').textContent =
  `Population run ${pr.id} · ${pr.software.name} ${pr.software.version} · contract ${pr.contract} · method ${pr.method} · ` +
  `seed ${pr.random_seed} · started ${pr.started}${ov.activity_run ? ` · Activity run ${ov.activity_run.id}` : ''}.`;
