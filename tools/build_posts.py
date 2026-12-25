"""Build the Writing section from writing/*.md and writing/press.json.

Writes site/writing/ (list, one page per post, feed.xml), the latest posts on the home page,
then runs build_pages.py so the sitemap includes them.

  python tools/build_posts.py            # posts marked "draft: true" are left out
  python tools/build_posts.py --drafts   # include drafts, to preview on this computer only

A post is writing/YYYY-MM-DD-some-title.md; "some-title" becomes its address. It starts with:
  ---
  title: ...
  date: YYYY-MM-DD
  summary: ...
  tags: Energy, Montréal     (optional; any words you like, separated by commas)
  image: /assets/...jpg      (optional; 1200x630 picture for link previews, with image_alt: ...)
  home: no                   (optional; keeps the post off the home page)
  ---
"""

from __future__ import annotations

import json
import re
import shutil
import sys
import unicodedata
from datetime import date, datetime, timezone
from email.utils import format_datetime
from html import escape

import markdown

import build_pages
from build_pages import BASE, ROOT, SITE, read, write

SRC = ROOT / "writing"
OUT = SITE / "writing"
MARK = "<!-- Built by tools/build_posts.py. Edits here are overwritten. -->"
LEAD = "Short pieces on energy, homes and the people in them, a few detours into other things, and coverage of my research in the press."


FILTER = """
<script type="module">
  const bar = document.getElementById('tags'), items = [...document.querySelectorAll('#posts > li')];
  const known = [...bar.children].map(b => b.dataset.tag);
  bar.hidden = false;
  function show() {
    const asked = new URLSearchParams(location.search).get('tag') || '', tag = known.includes(asked) ? asked : '';
    for (const b of bar.children) b.setAttribute('aria-pressed', b.dataset.tag === tag);
    for (const li of items) li.hidden = tag !== '' && !li.dataset.tags.split(' ').includes(tag);
  }
  // the tag is kept in the address, so a filtered list can be shared and the back button works
  function go(tag) { history.pushState(null, '', location.pathname + (tag ? `?tag=${tag}` : '')); show(); }
  bar.addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.tag); });
  document.getElementById('posts').addEventListener('click', e => {
    const a = e.target.closest('.post-tag');
    if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); go(new URL(a.href).searchParams.get('tag')); }
  });
  addEventListener('popstate', show);
  show();
</script>
"""


def nice_date(iso: str) -> str:
    d = date.fromisoformat(iso)
    return f"{d:%B} {d.day}, {d.year}"


def tag_slug(name: str) -> str:
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", plain).strip("-")


def tag_row(p: dict) -> str:
    links = "".join(f'<a class="post-tag" href="/writing/?tag={tag_slug(t)}">{escape(t)}</a>' for t in p["tags"])
    return f'<div class="post-tags">{links}</div>' if links else ""


def load_posts(drafts: bool) -> list[dict]:
    posts = []
    for f in sorted(SRC.glob("*.md"), reverse=True):
        m = re.match(r"---\n(.*?)\n---\n(.*)", read(f), re.S)
        if not m:
            raise SystemExit(f"{f.name}: missing the --- header")
        p = dict(re.split(r":\s*", line, maxsplit=1) for line in m[1].splitlines() if line.strip())
        for key in ("title", "date", "summary"):
            if not p.get(key):
                raise SystemExit(f"{f.name}: missing {key}")
        if p.get("draft") == "true" and not drafts:
            continue
        p["tags"] = list({tag_slug(t): t.strip() for t in p.get("tags", "").split(",") if tag_slug(t)}.values())
        p["slug"] = re.sub(r"^\d{4}-\d{2}-\d{2}-", "", f.stem)
        p["url"] = f"/writing/{p['slug']}/"
        p["html"] = markdown.markdown(m[2], extensions=["tables", "footnotes", "smarty"], output_format="html")
        p["minutes"] = max(1, round(len(re.sub(r"<[^>]+>", " ", p["html"]).split()) / 220))
        posts.append(p)
    # the same tag spelled two ways ("montreal", "Montréal") takes the spelling of the oldest post
    posts.sort(key=lambda p: p["date"])
    spelling: dict[str, str] = {}
    for p in posts:
        p["tags"] = [spelling.setdefault(tag_slug(t), t) for t in p["tags"]]
    return posts[::-1]


def page(shell: dict, *, title: str, desc: str, path: str, kind: str, head: str, body: str, scripts: str = "") -> str:
    header = shell["header"].replace(' aria-current="page"', "").replace('<a href="/writing/">', '<a href="/writing/" aria-current="page">')
    t, d = escape(title), escape(desc)
    return f"""<!doctype html>
{MARK}
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{t} · Masood Shamsaiee</title>
  <meta name="description" content="{d}">
  <link rel="canonical" href="{BASE}{path}">
  <meta property="og:title" content="{t}">
  <meta property="og:description" content="{d}">
  <meta property="og:type" content="{kind}">
  <meta property="og:site_name" content="Masood Shamsaiee">
  <meta property="og:url" content="{BASE}{path}">
{shell['image']}
{head}  <link rel="alternate" type="application/rss+xml" title="Masood Shamsaiee: Writing" href="/writing/feed.xml">
{shell['links']}
</head>
<body>
{header}

<main class="wrap">
{body}
</main>

{shell['footer']}
{scripts}</body>
</html>
"""


def post_item(p: dict) -> str:
    return f"""      <li class="post-item" data-tags="{' '.join(map(tag_slug, p['tags']))}">
        <div class="meta">{nice_date(p['date'])} · {p['minutes']} min read</div>
        <a class="title" data-en href="{p['url']}">{escape(p['title'])}</a>
        <p data-en>{escape(p['summary'])}</p>
        {tag_row(p)}
      </li>"""


def press_item(a: dict) -> str:
    french = a["lang"] == "fr"
    return f"""      <li class="post-item">
        <div class="meta">{escape(a['outlet'])} · {nice_date(a['date'])}{' · in French' if french else ''}</div>
        <a class="title" href="{escape(a['url'])}" target="_blank" rel="noopener"{' lang="fr"' if french else ''}>{escape(a['title'])} ↗</a>
        <p>{escape(a['note'])} By {escape(a['author'])}.</p>
      </li>"""


def main() -> None:
    posts = load_posts("--drafts" in sys.argv)
    press = sorted(json.loads(read(SRC / "press.json")), key=lambda a: a["date"], reverse=True)
    shell = build_pages.load_shell()

    # clear old post pages, but only ones this script made
    for d in OUT.glob("*/"):
        if (d / "index.html").exists() and MARK in read(d / "index.html"):
            shutil.rmtree(d)

    for p in posts:
        ld = json.dumps({
            "@context": "https://schema.org", "@type": "BlogPosting", "headline": p["title"], "description": p["summary"],
            "datePublished": p["date"], "url": BASE + p["url"], "keywords": p["tags"], "image": f"{BASE}/assets/og-home.png",
            "author": {"@type": "Person", "@id": f"{BASE}/#person", "name": "Masood Shamsaiee", "url": f"{BASE}/"},
        }, ensure_ascii=False).replace("</", "<\\/")
        if p.get("image"):
            ld = ld.replace(f"{BASE}/assets/og-home.png", BASE + p["image"])
        has_chart = "data-viz" in p["html"]
        head = (f'  <meta property="article:published_time" content="{p["date"]}">\n'
                f'  <script type="application/ld+json">{ld}</script>\n')
        if p.get("draft") == "true":
            head += '  <meta name="robots" content="noindex">\n'
        body = f"""  <a class="back" href="/writing/">← All writing</a>
  <article class="post">
    <h1>{escape(p['title'])}</h1>
    <div class="meta">Masood Shamsaiee · <time datetime="{p['date']}">{nice_date(p['date'])}</time> · {p['minutes']} min read</div>
{p['html']}
    {tag_row(p)}
  </article>"""
        html = page(shell, title=p["title"], desc=p["summary"], path=p["url"], kind="article", head=head, body=body,
                    scripts='\n<script type="module" src="/projects/visuals.js"></script>\n' if has_chart else "")
        if p.get("image"):
            html = html.replace(f"{BASE}/assets/og-home.png", BASE + p["image"]).replace('image:type" content="image/png"', 'image:type" content="image/jpeg"')
            html = re.sub(r'(og:image:alt" content=")[^"]*', lambda m: m[1] + escape(p.get("image_alt", p["title"])), html)
        if has_chart:
            html = html.replace("</head>", '  <link rel="stylesheet" href="/projects/projects.css">\n</head>', 1)
        write(OUT / p["slug"] / "index.html", html)

    # one button per tag, most used first; only worth showing once there is something to choose between
    names: dict[str, str] = {}
    counts: dict[str, int] = {}
    for p in posts:
        for t in p["tags"]:
            names.setdefault(tag_slug(t), t)
            counts[tag_slug(t)] = counts.get(tag_slug(t), 0) + 1
    chip = lambda slug, name, n: f'<button type="button" class="chip" data-tag="{slug}" aria-pressed="{str(not slug).lower()}">{escape(name)} <span>{n}</span></button>'
    order = sorted(names, key=lambda s: (-counts[s], names[s].lower()))
    bar = ('    <div class="topics" id="tags" role="group" aria-label="Filter by tag" hidden>'
           + chip("", "All", len(posts)) + "".join(chip(s, names[s], counts[s]) for s in order) + "</div>\n") if len(posts) > 1 and order else ""

    listing = "\n".join(map(post_item, posts)) or '      <li class="muted">Nothing here yet.</li>'
    body = f"""  <section>
    <h1 class="page-title">Writing</h1>
    <p class="muted">{LEAD} <a href="/writing/feed.xml">RSS feed</a></p>
{bar}    <ul class="post-list" id="posts">
{listing}
    </ul>
  </section>

  <section id="press">
    <h2>In the news</h2>
    <ul class="post-list">
{chr(10).join(map(press_item, press))}
    </ul>
  </section>"""
    write(OUT / "index.html", page(shell, title="Writing", desc=LEAD, path="/writing/", kind="website", head="", body=body, scripts=FILTER if bar else ""))

    rss_date = lambda iso: format_datetime(datetime.fromisoformat(iso).replace(hour=12, tzinfo=timezone.utc))
    items = "".join(f"  <item><title>{escape(p['title'])}</title><link>{BASE}{p['url']}</link><guid>{BASE}{p['url']}</guid>"
                    + "".join(f"<category>{escape(t)}</category>" for t in p["tags"])
                    + f"<pubDate>{rss_date(p['date'])}</pubDate><description>{escape(p['summary'])}</description></item>\n" for p in posts)
    write(OUT / "feed.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel>\n'
          f"  <title>Masood Shamsaiee: Writing</title><link>{BASE}/writing/</link><description>{LEAD}</description><language>en</language>\n{items}</channel></rss>\n")

    build_pages.fill(SITE / "index.html", [post_item(p) for p in [p for p in posts if p.get("home") != "no"][:2]], "posts")
    print(f"Built {len(posts)} post(s) and {len(press)} press item(s).")
    build_pages.main()


if __name__ == "__main__":
    main()
