// Paper pages: adds live citation counts, the chart and the list of citing work.
// The title, authors and summary are already in the HTML (tools/build_pages.py).
import { loadData, loadDetails, enableBibtex, fmt, citerItem, setUpdated } from '/assets/app.js?v=4';
import { columnChart } from '/assets/charts.js?v=2';

const root = document.getElementById('paper');
const [d, details] = await Promise.all([loadData(), loadDetails()]);
const p = d.papers.find(x => x.id === root.dataset.id);
setUpdated(d);
enableBibtex(root, details);

if (p) {
  const citers = d.citations.filter(c => p.id in c.cites);
  const countries = new Set(citers.flatMap(c => c.countries));
  document.getElementById('impact').innerHTML = `
      <section style="margin-top:32px">
        <div class="stats">
          <div class="stat"><div class="value">${fmt(p.citations)}</div><div class="label">citations</div></div>
          <div class="stat"><div class="value">${fmt(p.independent)}</div><div class="label">from independent researchers</div></div>
          <div class="stat"><div class="value">${countries.size}</div><div class="label">countries</div></div>
        </div>
      </section>
      ${p.citations ? `
      <section>
        <div class="chart-card">
          <h3>Citations per year</h3>
          <div class="sub">By the citing paper's publication date</div>
          <div id="chart"></div>
        </div>
      </section>
      <section>
        <h2>Cited by</h2>
        <div class="toolbar"><label><input type="checkbox" id="indep"> Independent researchers only</label><span id="n"></span></div>
        <ul class="citers" id="citers"></ul>
        <p class="small muted" style="margin-top:12px">Independent = no author in common with this paper.</p>
      </section>` : '<p class="muted">No citations recorded yet.</p>'}`;

  if (p.citations) {
    const years = Object.keys(p.by_year).map(Number);
    const cats = [];
    for (let y = Math.min(...years, p.year); y <= Math.max(...years); y++) cats.push(String(y));
    columnChart(document.getElementById('chart'), {
      categories: cats, categoryName: 'Year', label: 'Citations per year',
      series: [{ name: 'Citations', color: 'var(--series-1)', values: cats.map(y => p.by_year[y] || 0) }],
      height: 200,
    });

    const box = document.getElementById('indep');
    const draw = () => {
      const list = box.checked ? citers.filter(c => c.cites[p.id] === 'i') : citers;
      document.getElementById('n').textContent = `${list.length} works`;
      document.getElementById('citers').innerHTML = list.map(c =>
        citerItem(c, { kind: c.cites[p.id] })).join('');
    };
    box.addEventListener('change', draw);
    draw();
  }
}
