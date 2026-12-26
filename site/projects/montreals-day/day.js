// "Montréal's day": the 18 UrbanFlex household routines as a skyline.
// One window = about 1,000 synthetic households. The share of lit windows in a building is that
// routine's expected share of household members at home, straight from activity.json (hourly values).
import { evening, FIELDS, USE, num } from '/projects/cold-evening/tool.js?v=2';

const root = document.getElementById('day');
const act = await fetch('/urbanflex/data/activity.json').then(r => r.json());

const GROUPS = [['one_tus_diary_member', 'One adult'], ['multiple_tus_diary_members', 'Several adults'],
  ['tus_and_modelled_presence', 'Adults with children'], ['large_or_multigenerational', 'Large or multigenerational']];
// The model's own labels repeat ("mixed moderate presence" covers nine routines), but the same five patterns come back
// in every group. Each routine was named by comparing it with the others in its group:
//   home  most people in on weekdays, 9 a.m. to 4 p.m.     day  none of the other four: out by day, back by evening
//   night fewest people in from midnight to 5 a.m.         sat  much emptier on Saturday than on Sunday
//   sun   fewest people in on Sunday evening
// If the model is rerun the ids change: compare again and update this list.
const TYPE = {
  home: ['Home', 'Home the most', 'More people are in during a weekday than in the other buildings of this block.'],
  day: ['Day', 'Out by day', 'Many leave on weekdays and are back by evening.'],
  night: ['Night', 'Away some nights', 'More people are away overnight on weekdays than in the other buildings of this block.'],
  sat: ['Sat', 'Out on Saturdays', 'The home is much emptier on Saturday than on Sunday.'],
  sun: ['Sun', 'Out on Sunday evenings', 'Fewer people are in on Sunday evening than in the other buildings of this block.'],
};
const TYPE_OF = {
  '9cb290b26270': 'home', 'ceff6cc54034': 'day', 'bc6d25b114f6': 'night', 'd1339f3e7ece': 'sat', '847b7c14c3f8': 'sun',
  '66c07d92315f': 'home', '814906354dd4': 'day', '4532ee7adf64': 'night', '139bc8c5c3d6': 'sat', 'e921cba3c58e': 'sun',
  'c545ac1e12c0': 'home', '8240087590f4': 'day', '832b57d7e200': 'night', 'c93d68c04d22': 'sat', '22bfaf4e5a7f': 'sun',
  '2634c93c803a': 'day', '8057e0c44611': 'sat', '362107ea85b9': 'sun',
};
const CODE = { 'One adult': 'one', 'Several adults': 'several', 'Adults with children': 'children', 'Large or multigenerational': 'large' };
const DAYS = [['weekday', 'Weekday'], ['saturday', 'Saturday'], ['sunday', 'Sunday']];

// The survey day runs from 4 a.m. to 4 a.m. Here it is shown from midnight to midnight:
// position 0 to 24 is the hour, and 24 is midnight again.
const fromMidnight = v => [...v.slice(20), ...v.slice(0, 20), v[20]];
for (const r of act.archetypes) for (const k in r.curves) r.curves[k] = fromMidnight(r.curves[k]);
const clock = i => i % 24;
const hour = i => { const h = clock(i); return h === 0 ? 'midnight' : h === 12 ? 'noon' : `${h % 12} ${h < 12 ? 'a.m.' : 'p.m.'}`; };
const pct = v => `${Math.round(v * 100)}%`;
const fmt = n => n.toLocaleString('en-US');
const total = act.archetypes.reduce((a, r) => a + r.households, 0);

const groups = GROUPS.map(([key, name]) => {
  const list = act.archetypes.filter(a => a.stratum === key).map(a => {
    const type = TYPE_OF[a.id.replace(/^OA-/, '')];
    const [tag, title, about] = TYPE[type] || ['', a.label, ''];
    return { ...a, type, tag, title, about, group: name, code: `${CODE[name]}-${type}` };
  }).sort((a, b) => Object.keys(TYPE).indexOf(a.type) - Object.keys(TYPE).indexOf(b.type));
  return { name, list };
});
const all = groups.flatMap(g => g.list);
const average = (d, i) => all.reduce((a, r) => a + r.households * r.curves[d][i], 0) / total;

// A home counts as "time is flexible" if, on weekdays from 9 a.m. to 4 p.m., more than 60% of the household is in.
const daytime = r => r.curves.weekday.slice(9, 16).reduce((a, v) => a + v, 0) / 7;
const asked = new URLSearchParams(location.search);
// The cold evening under the skyline uses the same calculation as /projects/cold-evening/.
// "spare" is the visitor's answer: being home isn't the same as having time.
const home = { home: 'apartment', tenure: 'rent', heating: 'manual', warm: false, ev: false };
for (const [k, , opts] of FIELDS) { const o = opts.find(o => String(o[0]) === asked.get(k)); if (o && k in home) home[k] = o[0]; }
let spare = asked.get('routine') !== 'tight';
const routineOf = r => !spare ? 'tight' : daytime(r) > .6 ? 'flexible' : 'evening';
const ASK = [...FIELDS.filter(f => ['home', 'heating'].includes(f[0])), ['spare', 'Time to spare', [[true, 'Yes'], [false, 'No']]],
  ...FIELDS.filter(f => ['warm', 'ev'].includes(f[0]))];

let day = 'weekday', at = /^(\d|1\d|2[0-4])$/.test(asked.get('hour') || '') ? +asked.get('hour') : 13, picked = all.find(r => r.code === asked.get('from')) || all.find(r => r.code === 'children-day'), timer = null;

root.innerHTML = `
  <div class="dy-top">
    <div class="dy-time"><b id="dy-hour"></b> <span id="dy-peak">peak hours</span></div>
    <div class="pj-toggle" role="group" aria-label="Type of day">${DAYS.map(([k, n]) => `<button type="button" data-day="${k}">${n}</button>`).join('')}</div>
  </div>
  <p class="dy-say" id="dy-say"></p>
  <div class="dy-controls">
    <button type="button" class="chip dy-play" id="dy-play">▶ Play the day</button>
    <input type="range" id="dy-range" min="0" max="24" step="1" aria-label="Hour of the day">
  </div>
  <div class="dy-ends"><span>midnight</span><span>midnight</span></div>
  <div class="dy-sky" id="dy-sky">${groups.map(g => `<div class="dy-group"><div class="dy-row">${g.list.map(r => {
    const n = Math.round(r.households / 1000), cols = Math.max(3, Math.round(Math.sqrt(n * .5)));
    return `<button type="button" class="dy-b" data-id="${r.id}"><span class="dy-w" style="--c:${cols}">${n % cols ? `<i style="grid-column-start:${cols - n % cols + 1}"></i>` : '<i></i>'}${'<i></i>'.repeat(n - 1)}</span><span class="dy-p"></span><span class="dy-t">${r.tag}</span></button>`;
  }).join('')}</div><div class="dy-name">${g.name}</div></div>`).join('')}</div>
  <div class="dy-head" id="dy-head" aria-live="polite"></div>
  <p class="dy-about" id="dy-about"></p>
  <div class="ev-bars" id="dy-uses"></div>
  <div class="legend dy-key"><span><i style="background:var(--series-1)"></i>Has to stay</span><span><i style="background:var(--series-2)"></i>Could move</span></div>
  <div class="dy-ask">${ASK.map(([k, label, opts]) => `<div><div class="ev-label" id="dy-${k}">${label}</div><div class="pj-toggle" role="group" aria-labelledby="dy-${k}">${opts.map(([, l], i) => `<button type="button" data-k="${k}" data-i="${i}">${l}</button>`).join('')}</div></div>`).join('')}</div>
  <p class="small muted dy-note">The skyline comes from UrbanFlex. The kWh are my round assumptions, not results. <a id="dy-go">See why, and share this household →</a></p>`;

const $ = id => document.getElementById(id);
const buildings = [...root.querySelectorAll('.dy-b')].map(el => {
  const r = all.find(x => x.id === el.dataset.id), wins = [...el.querySelectorAll('i')];
  // a fixed shuffle, so the same windows stay lit and only the difference changes
  let s = r.households;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const order = wins.map(w => [rnd(), w]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  order.forEach(w => { w.style.transitionDelay = `${Math.round(rnd() * 550)}ms`; });
  el.onclick = () => { picked = r; draw(); cold(); };
  return { el, r, order, p: el.querySelector('.dy-p') };
});

// sky colours by hour, for mood only
const SKY = [[0, 12, 20, 42], [4, 14, 24, 48], [6, 38, 48, 86], [8, 232, 176, 142], [10, 168, 205, 232], [15, 160, 198, 228], [17, 214, 140, 116], [19, 48, 46, 88], [21, 16, 26, 52], [24, 12, 20, 42]];
function sky(i) {
  const h = i, k = SKY.findIndex(s => s[0] >= h), b = SKY[Math.max(k, 0)], a = SKY[Math.max(k - 1, 0)];
  const f = b[0] === a[0] ? 0 : (h - a[0]) / (b[0] - a[0]);
  return `rgb(${[1, 2, 3].map(j => Math.round(a[j] + (b[j] - a[j]) * f)).join(',')})`;
}

function draw() {
  const now = all.map(r => r.curves[day][at]), h = clock(at);
  const peak = day === 'weekday' && ((h >= 6 && h < 10) || (h >= 16 && h < 20));
  $('dy-hour').textContent = hour(at).replace(/^./, c => c.toUpperCase());
  $('dy-peak').style.visibility = peak ? 'visible' : 'hidden';
  $('dy-say').innerHTML = `On average, <b>${pct(average(day, at))}</b> of a household is at home. Depending on the routine, it is anywhere from <b>${pct(Math.min(...now))}</b> to <b>${pct(Math.max(...now))}</b>.`;
  $('dy-sky').style.backgroundColor = sky(at);
  $('dy-range').value = at; $('dy-range').setAttribute('aria-valuetext', hour(at));
  for (const b of buildings) {
    const v = b.r.curves[day][at], lit = Math.round(v * b.order.length);
    b.order.forEach((w, i) => w.classList.toggle('on', i < lit));
    b.p.textContent = pct(v);
    b.el.setAttribute('aria-pressed', b.r === picked);
    b.el.setAttribute('aria-label', `${b.r.group}, ${b.r.title}: ${pct(v)} at home`);
    b.el.title = `${b.r.group}: ${b.r.title}`;
  }
  root.querySelectorAll('[data-day]').forEach(b => b.setAttribute('aria-pressed', b.dataset.day === day));
  lines(); table();
}

// what the chosen household could move on a very cold evening
function cold() {
  const h = { ...home, routine: routineOf(picked) }, r = evening(h), max = Math.max(...r.uses.map(u => u.kwh));
  $('dy-head').innerHTML = `<b>${picked.group}, ${picked.title.toLowerCase()}</b><span>On a −20 °C evening, it could move about <b class="mv">${num(r.moves)} of ${num(r.total)} kWh</b> out of the 4 to 8 p.m. peak.</span>`;
  $('dy-about').textContent = `${picked.about} About ${fmt(Math.round(picked.households / 1000) * 1000)} households.`;
  $('dy-uses').innerHTML = r.uses.map(u => { const stay = u.kwh - u.moves; return `<div class="ev-row"><span>${USE[u.id]}</span><span class="ev-track">${stay ? `<i style="width:${stay / max * 100}%;background:var(--series-1)"></i>` : ''}${u.moves ? `<i style="width:${u.moves / max * 100}%;background:var(--series-2)"></i>` : ''}</span><span class="ev-val">${num(u.moves)} of ${num(u.kwh)} kWh</span></div>`; }).join('');
  root.querySelectorAll('[data-k]').forEach(b => {
    const k = b.dataset.k, v = ASK.find(f => f[0] === k)[2][b.dataset.i][0];
    b.setAttribute('aria-pressed', v === (k === 'spare' ? spare : home[k]));
  });
  $('dy-go').href = '/projects/cold-evening/?' + new URLSearchParams({ ...h, from: picked.code });
}
root.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => {
  const k = b.dataset.k, v = ASK.find(f => f[0] === k)[2][b.dataset.i][0];
  if (k === 'spare') spare = v; else home[k] = v;
  cold();
}; });

function stop() { clearInterval(timer); timer = null; $('dy-play').textContent = '▶ Play the day'; }
$('dy-play').onclick = () => {
  if (timer) return stop();
  if (at === 24) at = 0;
  $('dy-play').textContent = '❚❚ Pause'; draw();
  timer = setInterval(() => { if (at >= 24) return stop(); at++; draw(); }, 1000);
};
$('dy-range').oninput = e => { stop(); at = +e.target.value; draw(); };
root.querySelectorAll('[data-day]').forEach(b => { b.onclick = () => { day = b.dataset.day; draw(); }; });

// every routine as a line, with the average on top
const box = $('dy-lines');
const HT = 260, M = { t: 24, r: 8, b: 26, l: 42 };
function lines() {
  const W = Math.max(280, box.clientWidth), iw = W - M.l - M.r, ih = HT - M.t - M.b;
  const X = i => M.l + i / 24 * iw, Y = v => M.t + (1 - v) * ih;
  const path = vals => vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const avg = Array.from({ length: 25 }, (_, i) => average(day, i));
  box.innerHTML = `<svg viewBox="0 0 ${W} ${HT}" role="img" aria-label="Share of household members at home by hour: 18 routines and their average">
    ${day === 'weekday' ? [[6, 10], [16, 20]].map(([a, b]) => `<rect class="pj-band" x="${X(a)}" y="${M.t}" width="${X(b) - X(a)}" height="${ih}"/><text x="${(X(a) + X(b)) / 2}" y="14" text-anchor="middle">peak hours</text>`).join('') : ''}
    ${[0, .25, .5, .75, 1].map(v => `<line x1="${M.l}" x2="${W - M.r}" y1="${Y(v)}" y2="${Y(v)}" class="${v ? 'grid' : 'base'}"/><text x="${M.l - 8}" y="${Y(v) + 4}" text-anchor="end">${v * 100}%</text>`).join('')}
    ${(W < 480 ? [0, 12, 24] : [0, 4, 8, 12, 16, 20, 24]).map(i => `<text x="${X(i)}" y="${HT - 6}" text-anchor="${i === 24 ? 'end' : i ? 'middle' : 'start'}">${hour(i)}</text>`).join('')}
    ${all.map(r => `<polyline points="${path(r.curves[day])}" fill="none" stroke="var(--axis)" stroke-width="1.25"/>`).join('')}
    <polyline points="${path(avg)}" fill="none" stroke="var(--series-1)" stroke-width="3" stroke-linejoin="round"/>
    ${picked ? `<polyline points="${path(picked.curves[day])}" fill="none" stroke="var(--series-2)" stroke-width="3" stroke-linejoin="round"/>` : ''}
    <line x1="${X(at)}" x2="${X(at)}" y1="${M.t}" y2="${M.t + ih}" class="dy-now"/>
    <circle cx="${X(at)}" cy="${Y(avg[at])}" r="5" fill="var(--series-1)" stroke="var(--surface)" stroke-width="2"/></svg>`;
  $('dy-legend').innerHTML = `<span><i style="background:var(--series-1)"></i>Average</span><span><i style="background:var(--axis)"></i>Each of the 18 routines</span>${picked ? `<span><i style="background:var(--series-2)"></i>${picked.group}: ${picked.title.toLowerCase()}</span>` : ''}`;
}
box.onclick = e => {
  const q = box.getBoundingClientRect();
  stop(); at = Math.max(0, Math.min(24, Math.round((e.clientX - q.left - M.l) / (q.width - M.l - M.r) * 24))); draw();
};
let width = 0;
new ResizeObserver(() => { if (box.clientWidth !== width) { width = box.clientWidth; lines(); } }).observe(box);

const HOURS = [4, 8, 12, 18, 22];
function table() {
  $('dy-table').innerHTML = `<thead><tr><th>Household</th><th>Routine</th><th>Households</th>${HOURS.map(i => `<th>${hour(i)}</th>`).join('')}</tr></thead><tbody>${
    all.map(r => `<tr><td>${r.group}</td><td>${r.title}</td><td>${fmt(r.households)}</td>${HOURS.map(i => `<td>${pct(r.curves[day][i])}</td>`).join('')}</tr>`).join('')}</tbody>`;
}
draw();
cold();
