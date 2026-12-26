// "A cold evening": what one household could move out of the 4 to 8 p.m. peak.
// Every number here is a round, illustrative assumption. None of it is measured or utility data.
// The page language picks the text: <html lang="en"> or <html lang="fr">.
const FR = document.documentElement.lang.startsWith('fr');
const t = (en, fr) => (FR ? fr : en);
const num = n => new Intl.NumberFormat(FR ? 'fr-CA' : 'en-CA', { maximumFractionDigits: n < 10 ? 1 : 0 }).format(n);

// kWh used from 4 to 8 p.m. on a very cold day (about -20 °C)
const HEAT = { apartment: 10, row: 20, house: 32 };
const HEAT_PUMP = 0.7;                         // share of that electricity still needed with a heat pump
const CUT = { manual: 0.12, smart: 0.25, pump: 0.12 }; // share of heating a lower setting can move
const ALWAYS = 2, EV = 12;
const ROUTINE = {                              // [kWh used, share that can move]
  flexible: { cook: [2.5, 0.5], chores: [4, 1], water: [3, 0.7] },
  evening:  { cook: [2.5, 0.2], chores: [4, 1], water: [3, 0.5] },
  tight:    { cook: [2.5, 0],   chores: [4, 0.5], water: [3, 0.2] },
  away:     { cook: [0, 0],     chores: [0, 0], water: [0.5, 0] },
};

export function evening(h) {
  const heat = HEAT[h.home] * (h.heating === 'pump' ? HEAT_PUMP : 1);
  const r = ROUTINE[h.routine];
  const uses = [
    ['heat', heat, h.warm ? 0 : CUT[h.heating]],
    ['ev', h.ev ? EV : 0, 1],
    ['chores', ...r.chores], ['water', ...r.water], ['cook', ...r.cook],
    ['always', ALWAYS, 0],
  ].filter(u => u[1] > 0).map(([id, kwh, share]) => ({ id, kwh, moves: kwh * share }));
  const total = uses.reduce((a, u) => a + u.kwh, 0), moves = uses.reduce((a, u) => a + u.moves, 0);
  return { uses, total, moves };
}

const USE = {
  heat: t('Heating', 'Chauffage'), ev: t('Car charging', 'Recharge de l’auto'),
  chores: t('Laundry and dishes', 'Lessive et vaisselle'), water: t('Hot water', 'Eau chaude'),
  cook: t('Cooking', 'Cuisson'), always: t('Fridge, lights, screens', 'Frigo, éclairage, écrans'),
};
const FIELDS = [
  ['home', t('Home', 'Logement'), [['apartment', t('Apartment', 'Appartement')], ['row', t('Row house', 'Maison en rangée')], ['house', t('Detached house', 'Maison individuelle')]]],
  ['tenure', t('You', 'Vous êtes'), [['rent', t('Rent', 'Locataire')], ['own', t('Own', 'Propriétaire')]]],
  ['heating', t('Electric heating', 'Chauffage électrique'), [['manual', t('Ordinary thermostats', 'Thermostats ordinaires')], ['smart', t('Smart thermostats', 'Thermostats intelligents')], ['pump', t('Heat pump', 'Thermopompe')]]],
  ['routine', t('Evening', 'Soirée'), [['flexible', t('Home, time is flexible', 'À la maison, horaire souple')], ['evening', t('Back at 5, free later', 'De retour à 17 h, libre ensuite')], ['tight', t('Back at 5, no spare time', 'De retour à 17 h, aucun temps libre')], ['away', t('At work', 'Au travail')]]],
  ['warm', t('Someone needs steady warmth', 'Quelqu’un a besoin d’une chaleur constante'), [[false, t('No', 'Non')], [true, t('Yes', 'Oui')]]],
  ['ev', t('Electric car', 'Auto électrique'), [[false, t('No', 'Non')], [true, t('Yes, charging at home', 'Oui, rechargée à la maison')]]],
];
const PRESETS = [
  [t('Family with a baby, renting', 'Famille avec un bébé, locataire'), { home: 'apartment', tenure: 'rent', heating: 'manual', routine: 'tight', warm: true, ev: false }],
  [t('Evening-shift worker', 'Personne qui travaille le soir'), { home: 'apartment', tenure: 'rent', heating: 'manual', routine: 'away', warm: false, ev: false }],
  [t('Retired couple, row house', 'Couple retraité, maison en rangée'), { home: 'row', tenure: 'own', heating: 'manual', routine: 'flexible', warm: false, ev: false }],
  [t('Owners with a car to charge', 'Propriétaires avec une auto à recharger'), { home: 'house', tenure: 'own', heating: 'smart', routine: 'evening', warm: false, ev: true }],
];

// The address can describe a household, so a result can be shared, and "Montréal's day" can pass on a routine.
// Only values listed in FIELDS and the names below are accepted.
const GROUP = { one: t('One adult', 'Un adulte'), several: t('Several adults', 'Plusieurs adultes'), children: t('Adults with children', 'Adultes avec enfants'), large: t('Large or multigenerational', 'Grand ou multigénérationnel') };
const NAME = { home: t('mostly at home', 'surtout à la maison'), inout: t('in and out', 'entre et sort'), weekdays: t('out on weekdays', 'absent en semaine'),
  saturdays: t('out on Saturdays', 'absent le samedi'), sundays: t('out on Sundays', 'absent le dimanche'), weekends: t('home more on weekends', 'plus présent la fin de semaine') };
const DAY_PAGE = `${FR ? '/fr' : ''}/projects/montreals-day/`;
function fromAddress(search) {
  const q = new URLSearchParams(search), h = {};
  for (const [k, , opts] of FIELDS) { const o = opts.find(o => String(o[0]) === q.get(k)); if (o) h[k] = o[0]; }
  const m = /^([a-z]+)-([a-z]+)(?:-(\d))?$/.exec(q.get('from') || '');
  const from = m && Object.hasOwn(GROUP, m[1]) && Object.hasOwn(NAME, m[2]) ? { code: m[0], name: `${GROUP[m[1]]}, ${NAME[m[2]]}${m[3] ? ` ${m[3]}` : ''}` } : null;
  return { h, from };
}

function reasons(h, r) {
  const out = [];
  if (h.warm) out.push(t('The heat stays on. Heating is the biggest load on a cold evening, and someone here needs it.', 'Le chauffage reste en marche. C’est la plus grosse charge d’une soirée froide, et quelqu’un en a besoin.'));
  else if (h.heating === 'smart') out.push(t('Smart thermostats can warm the home before 4 p.m. and ease off after, without anyone watching the clock.', 'Les thermostats intelligents peuvent réchauffer le logement avant 16 h, puis baisser, sans que personne surveille l’heure.'));
  else out.push(t('Someone has to remember to turn the heat down, room by room, and to accept a cooler evening.', 'Quelqu’un doit penser à baisser le chauffage et accepter une soirée plus fraîche.'));
  if (h.routine === 'away') out.push(t('Nobody is home, so there is little else to move. You can’t shift what you don’t use.', 'Il n’y a personne à la maison, donc presque rien d’autre à déplacer. On ne peut pas déplacer ce qu’on ne consomme pas.'));
  if (h.routine === 'tight') out.push(t('Supper, baths and laundry all land between 5 and 8. Moving them means a later bedtime.', 'Le souper, les bains et la lessive tombent tous entre 17 h et 20 h. Les déplacer, c’est se coucher plus tard.'));
  if (h.routine === 'evening') out.push(t('Laundry and dishes can wait until after 8 p.m.', 'La lessive et la vaisselle peuvent attendre après 20 h.'));
  if (h.routine === 'flexible') out.push(t('With time during the day, chores and even cooking can happen before 4 p.m.', 'Avec du temps le jour, les tâches et même la cuisson peuvent se faire avant 16 h.'));
  if (h.ev) out.push(t(`The car does much of the work: charging overnight moves ${num(EV)} kWh, and nobody notices.`, `L’auto fait une bonne part du travail : la recharger la nuit déplace ${num(EV)} kWh sans que personne s’en aperçoive.`));
  if (h.heating !== 'smart') out.push(h.tenure === 'rent'
    ? t('Smart thermostats or better windows could help, but as a tenant you may need the landlord to agree.', 'Des thermostats intelligents ou de meilleures fenêtres aideraient, mais un locataire peut avoir besoin de l’accord du propriétaire.')
    : t('You own your home, so smart thermostats or insulation are your decision, if you have the money.', 'Vous êtes propriétaire : les thermostats intelligents ou l’isolation dépendent de vous, si vous en avez les moyens.'));
  return out;
}

const root = document.getElementById('evening');
if (root) {
  let { h: given, from } = fromAddress(location.search);
  const PLAIN = { home: 'apartment', tenure: 'rent', heating: 'manual', routine: 'evening', warm: false, ev: false };
  let h = Object.keys(given).length ? { ...PLAIN, ...given } : { ...PRESETS[0][1] };
  const same = (a, b) => Object.keys(b).every(k => a[k] === b[k]);
  root.innerHTML = `
    <div class="ev-from" data-from hidden></div>
    <div class="ev-label" id="ev-start">${t('Start with a household', 'Commencez par un ménage')}</div>
    <div class="pj-toggle" role="group" aria-labelledby="ev-start" data-presets>${PRESETS.map((p, i) => `<button type="button" data-p="${i}">${p[0]}</button>`).join('')}</div>
    <details class="ev-more"><summary>${t('Or describe your own', 'Ou décrivez le vôtre')}</summary><div class="ev-fields">
      ${FIELDS.map(([k, label, opts]) => `<div><div class="ev-label" id="ev-${k}">${label}</div><div class="pj-toggle" role="group" aria-labelledby="ev-${k}">${opts.map(([v, l], i) => `<button type="button" data-k="${k}" data-i="${i}">${l}</button>`).join('')}</div></div>`).join('')}
    </div></details>
    <div class="ev-result"><p class="ev-head" aria-live="polite"></p>
      <div class="legend"><span><i style="background:var(--series-1)"></i>${t('Has to stay', 'Doit rester')}</span><span><i style="background:var(--series-2)"></i>${t('Could move', 'Peut être déplacé')}</span></div>
      <div class="ev-bars" data-uses></div>
      <h3>${t('Why', 'Pourquoi')}</h3><ul data-why></ul>
      <h3>${t('Same evening, same request, different homes', 'Même soirée, même demande, ménages différents')}</h3>
      <div class="sub">${t('kWh each household could move out of the 4 to 8 p.m. peak', 'kWh que chaque ménage pourrait déplacer hors de la pointe de 16 h à 20 h')}</div>
      <div class="ev-bars" data-compare></div>
      <p class="ev-share"><button type="button" class="chip" data-share aria-live="polite">${t('Copy a link to this household', 'Copier un lien vers ce ménage')}</button></p></div>`;
  const $ = s => root.querySelector(s);
  const bar = (label, stay, move, max, value, cls = '') => `<div class="ev-row ${cls}"><span>${label}</span><span class="ev-track">${stay ? `<i style="width:${stay / max * 100}%;background:var(--series-1)"></i>` : ''}${move ? `<i style="width:${move / max * 100}%;background:var(--series-2)"></i>` : ''}</span><span class="ev-val">${value}</span></div>`;
  if (from) $('.ev-more').open = true;
  const address = () => '?' + new URLSearchParams([...Object.entries(h), ...(from ? [['from', from.code]] : [])]);
  const drawFrom = () => {
    const box = $('[data-from]'); box.hidden = !from; if (!from) return;
    const { routine, ...rest } = h;
    box.innerHTML = t(
      `<b>${from.name}.</b> This routine comes from <a href="${DAY_PAGE}">Montréal's day</a>. My model doesn't know the home, the heating or how much time these people have to spare, so set those below.`,
      `<b>${from.name}.</b> Cette routine vient d’<a href="${DAY_PAGE}">Une journée à Montréal</a>. Mon modèle ne connaît ni le logement, ni le chauffage, ni le temps libre de ces personnes : réglez-les ci-dessous.`)
      + `<br><a href="${DAY_PAGE}?${new URLSearchParams({ hour: 18, ...rest })}">${t('← Try another building with the same home', '← Essayer un autre immeuble avec le même logement')}</a>`;
  };
  const draw = () => {
    drawFrom();
    const r = evening(h), max = Math.max(...r.uses.map(u => u.kwh));
    $('.ev-head').innerHTML = t(
      `This home uses about <b>${num(r.total)} kWh</b> from 4 to 8 p.m. It could move about <b class="mv">${num(r.moves)} kWh</b>, or ${Math.round(r.moves / r.total * 100)}%.`,
      `Ce ménage consomme environ <b>${num(r.total)} kWh</b> de 16 h à 20 h. Il pourrait en déplacer environ <b class="mv">${num(r.moves)} kWh</b>, soit ${Math.round(r.moves / r.total * 100)} %.`);
    $('[data-uses]').innerHTML = r.uses.map(u => bar(USE[u.id], u.kwh - u.moves, u.moves, max, u.moves ? t(`${num(u.moves)} of ${num(u.kwh)} kWh`, `${num(u.moves)} sur ${num(u.kwh)} kWh`) : t(`0 of ${num(u.kwh)} kWh`, `0 sur ${num(u.kwh)} kWh`))).join('');
    $('[data-why]').innerHTML = reasons(h, r).map(x => `<li>${x}</li>`).join('');
    const rows = PRESETS.map(p => [p[0], evening(p[1]).moves, same(h, p[1])]);
    if (!rows.some(x => x[2])) rows.unshift([t('Your household', 'Votre ménage'), r.moves, true]);
    const top = Math.max(...rows.map(x => x[1]));
    $('[data-compare]').innerHTML = rows.map(([l, m, on]) => bar(l, 0, m, top, `${num(m)} kWh`, on ? 'on' : '')).join('');
    root.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', same(h, PRESETS[b.dataset.p][1])));
    root.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', FIELDS.find(f => f[0] === b.dataset.k)[2][b.dataset.i][0] === h[b.dataset.k]));
  };
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('share' in b.dataset) {
      const link = location.origin + location.pathname + address(), was = b.textContent;
      navigator.clipboard.writeText(link).then(() => { b.textContent = t('Copied', 'Copié'); setTimeout(() => { b.textContent = was; }, 1600); },
        () => { history.replaceState(null, '', address()); b.textContent = t('Copy the address at the top of your browser', 'Copiez l’adresse en haut du navigateur'); });
      return;
    }
    if (b.dataset.p) { h = { ...PRESETS[b.dataset.p][1] }; from = null; }
    else h = { ...h, [b.dataset.k]: FIELDS.find(f => f[0] === b.dataset.k)[2][b.dataset.i][0] };
    history.replaceState(null, '', address());
    draw();
  });
  draw();
}
