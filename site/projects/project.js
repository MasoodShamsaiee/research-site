// Project pages: show live citation counts for the papers listed in data-papers="W1,W2".
// The HTML already holds a plain link to each paper, which stays if the data cannot load.
import { loadData, pubItem, setUpdated } from '/assets/app.js?v=2';

try {
  const d = await loadData();
  document.querySelectorAll('[data-papers]').forEach(ul => {
    const rows = ul.dataset.papers.split(',').map(id => d.papers.find(p => p.id === id));
    if (rows.every(Boolean)) ul.innerHTML = rows.map(p => pubItem(p, d.author.name)).join('');
  });
  setUpdated(d);
} catch (e) {
  console.warn('Citation data not available', e);
}
