"""Build the parts of the site that search engines need as plain HTML.

Reads  site/data/citations.json (tracker) and site/data/papers.json (hand-kept details), then writes:

  site/publications/<slug>/index.html   one page per paper
  site/publications/index.html, site/index.html   the lists between the "papers" markers
  site/sitemap.xml
  tracker/state/slugs.json   the address of each paper, kept so links never change

Runs after the tracker every week. Run it by hand after editing papers.json or the shared header:
  python tools/build_pages.py
"""

from __future__ import annotations

import json
import re
import unicodedata
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
SLUGS = ROOT / "tracker" / "state" / "slugs.json"
BASE = "https://masood.pishi.fyi"
STATIC_PAGES = ["/", "/projects/", "/projects/demand-drivers/", "/projects/winter-peak/", "/projects/cold-evening/", "/projects/montreals-day/",
                "/urbanflex/", "/publications/", "/writing/", "/impact/", "/cv/"]
TYPES = {"conference-paper": "Conference", "article": "Journal", "preprint": "Preprint", "book-chapter": "Chapter"}
SMALL_WORDS = {"a", "an", "the", "of", "on", "in", "and", "for", "by", "to", "with", "from", "using", "based"}


def make_slug(title: str) -> str:
    ascii_title = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode().lower()
    words = [w for w in re.findall(r"[a-z0-9]+", ascii_title) if w not in SMALL_WORDS]
    return "-".join(words[:7]) or "paper"


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def between(text: str, start: str, end: str) -> str:
    i = text.index(start)
    return text[i:text.index(end, i) + len(end)]


def authors_html(p: dict, me: str) -> str:
    return ", ".join(f"<b>{escape(a)}</b>" if a == me else escape(a) for a in p["authors"])


def meta_line(p: dict) -> str:
    venue = f' · <i>{escape(p["venue"])}</i>' if p.get("venue") else ""
    kind = TYPES.get(p.get("type"), (p.get("type") or "").replace("-", " "))
    return f'<span class="tag">{escape(kind)}</span>{p["year"]}{venue}'


def list_item(p: dict, info: dict, me: str, with_summary: bool) -> str:
    summary = f'\n        <p class="summary">{escape(info["summary"])}</p>' if with_summary and info.get("summary") else ""
    return f"""      <li class="pub">
        <a class="title" data-en href="/publications/{p['slug']}/">{escape(p['title'])}</a>
        <div class="meta" data-en>{authors_html(p, me)}</div>
        <div class="meta">{meta_line(p)}</div>{summary}
      </li>"""


def fill(path: Path, items: list[str], name: str = "papers") -> None:
    text = read(path)
    new, n = re.subn(rf"(<!-- {name}:start -->).*?(<!-- {name}:end -->)",
                     lambda m: m[1] + "\n" + "\n".join(items) + "\n      " + m[2], text, flags=re.S)
    if n != 1:
        raise SystemExit(f"{path}: expected one pair of {name} markers, found {n}")
    write(path, new)


def paper_page(p: dict, info: dict, data: dict, shell: dict) -> str:
    me = data["author"]["name"]
    url = f"{BASE}/publications/{p['slug']}/"
    title = escape(p["title"])
    names = ", ".join(p["authors"][:3]) + (" et al." if len(p["authors"]) > 3 else "")
    where = f"{p['venue']}, {p['year']}" if p.get("venue") else str(p["year"])
    desc = escape(info.get("summary") or f"{p['title']}. {names}. {where}.")
    doi = (p.get("doi") or "").split("doi.org/")[-1]

    tags = [("citation_title", p["title"])] + [("citation_author", a) for a in p["authors"]]
    tags.append(("citation_publication_date", (p.get("date") or str(p["year"])).replace("-", "/")))
    if p.get("venue"):
        tags.append(("citation_conference_title" if p.get("type") == "conference-paper" else "citation_journal_title", p["venue"]))
    if doi:
        tags.append(("citation_doi", doi))
    tags_html = "\n".join(f'  <meta name="{k}" content="{escape(v)}">' for k, v in tags)

    ld = {
        "@context": "https://schema.org", "@type": "ScholarlyArticle",
        "headline": p["title"], "name": p["title"], "url": url,
        "datePublished": p.get("date") or str(p["year"]),
        "author": [{"@type": "Person", "name": a, **({"@id": f"{BASE}/#person", "url": f"{BASE}/"} if a == me else {})}
                   for a in p["authors"]],
    }
    if info.get("summary"):
        ld["description"] = info["summary"]
    if p.get("venue"):
        ld["isPartOf"] = {"@type": "Periodical" if p.get("type") == "article" else "CreativeWork", "name": p["venue"]}
    if p.get("doi"):
        ld["sameAs"] = p["doi"]
    ld_json = json.dumps(ld, ensure_ascii=False).replace("</", "<\\/")

    summary = f'\n      <p class="lead-summary">{escape(info["summary"])}</p>' if info.get("summary") else ""
    read_link = f'\n        <a class="chip" href="{escape(p["doi"])}" target="_blank" rel="noopener">Read the paper ↗</a>' if p.get("doi") else ""
    bib = f'\n        <button type="button" class="chip" data-bib="{p["id"]}" aria-live="polite">Copy BibTeX</button>' if info.get("bibtex") else ""
    return f"""<!doctype html>
<!-- Built by tools/build_pages.py. Edits here are overwritten. -->
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title} · Masood Shamsaiee</title>
  <meta name="description" content="{desc}">
  <link rel="canonical" href="{url}">
  <meta property="og:title" content="{title}">
  <meta property="og:description" content="{desc}">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Masood Shamsaiee">
  <meta property="og:url" content="{url}">
{shell['image']}
{tags_html}
  <script type="application/ld+json">{ld_json}</script>
{shell['links']}
</head>
<body>
{shell['header']}

<main class="wrap">
  <a class="back" href="/publications/">← All publications</a>
  <div id="paper" data-id="{p['id']}">
    <div class="paper-head">
      <h1 data-en>{title}</h1>
      <div class="meta" data-en>{authors_html(p, me)}</div>
      <div class="meta">{meta_line(p)}</div>{summary}
      <div class="links">{read_link}
        <a class="chip" href="https://openalex.org/{p['id']}" target="_blank" rel="noopener">OpenAlex ↗</a>{bib}
      </div>
    </div>
    <div id="impact"></div>
  </div>
</main>

{shell['footer']}

<script type="module" src="/publications/paper.js"></script>
</body>
</html>
"""


def load_shell() -> dict:
    """Header, footer and shared links come from the publications page, so every built page matches it."""
    base = read(SITE / "publications" / "index.html")
    return {
        "links": "\n".join(re.findall(r'^  <link rel="(?:icon|apple-touch-icon|stylesheet)".*$', base, re.M)),
        "image": "\n".join(re.findall(r'^  <meta (?:property="og:image|name="twitter:card").*$', base, re.M)),
        "header": between(base, '<header class="site-header">', "</header>"),
        "footer": between(base, '<footer class="site-footer">', "</footer>"),
    }


def main() -> None:
    data_file = SITE / "data" / "citations.json"
    data = json.loads(read(data_file))
    details = json.loads(read(SITE / "data" / "papers.json"))
    slugs = json.loads(read(SLUGS)) if SLUGS.exists() else {}
    papers = data["papers"]
    if not papers:
        raise SystemExit("No papers in citations.json; leaving the site as it is.")

    for p in papers:
        if p["id"] not in slugs:
            slug = make_slug(p["title"])
            slugs[p["id"]] = f"{slug}-{p['id'].lower()}" if slug in slugs.values() else slug
        p["slug"] = slugs[p["id"]]
    write(SLUGS, json.dumps(dict(sorted(slugs.items())), indent=0) + "\n")
    data_file.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8")

    shell = load_shell()
    for p in papers:
        write(SITE / "publications" / p["slug"] / "index.html", paper_page(p, details.get(p["id"], {}), data, shell))

    me = data["author"]["name"]
    fill(SITE / "publications" / "index.html", [list_item(p, details.get(p["id"], {}), me, True) for p in papers])
    s = data["summary"]
    fill(SITE / "publications" / "index.html", [
        f'      {s["citations"]:,} citations, from researchers in {s["countries"]} countries. <a href="/impact/">See who cites this work →</a>'], "impact")
    fill(SITE / "index.html", [list_item(p, {}, me, False) for p in papers[:4]])

    posts = [f"/writing/{f.parent.name}/" for f in sorted((SITE / "writing").glob("*/index.html")) if "noindex" not in read(f)]
    urls = STATIC_PAGES + posts + [f"/publications/{p['slug']}/" for p in papers]
    write(SITE / "sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
          + "".join(f"  <url><loc>{BASE}{u}</loc></url>\n" for u in urls) + "</urlset>\n")
    print(f"Built {len(papers)} paper pages, 2 lists and a sitemap of {len(urls)} pages.")


if __name__ == "__main__":
    main()
