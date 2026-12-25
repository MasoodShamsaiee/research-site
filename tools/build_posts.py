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
  ---
"""

from __future__ import annotations

import json
import re
import shutil
import sys
from datetime import date, datetime, timezone
from email.utils import format_datetime
from html import escape

import markdown

import build_pages
from build_pages import BASE, ROOT, SITE, read, write

SRC = ROOT / "writing"
OUT = SITE / "writing"
MARK = "<!-- Built by tools/build_posts.py. Edits here are overwritten. -->"
LEAD = "Short pieces on energy, homes and the people in them, plus coverage of my research in the press."


def nice_date(iso: str) -> str:
    d = date.fromisoformat(iso)
    return f"{d:%B} {d.day}, {d.year}"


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
        p["slug"] = re.sub(r"^\d{4}-\d{2}-\d{2}-", "", f.stem)
        p["url"] = f"/writing/{p['slug']}/"
        p["html"] = markdown.markdown(m[2], extensions=["tables", "footnotes", "smarty"], output_format="html")
        p["minutes"] = max(1, round(len(re.sub(r"<[^>]+>", " ", p["html"]).split()) / 220))
        posts.append(p)
    return sorted(posts, key=lambda p: p["date"], reverse=True)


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
    return f"""      <li class="post-item">
        <div class="meta">{nice_date(p['date'])} · {p['minutes']} min read</div>
        <a class="title" href="{p['url']}">{escape(p['title'])}</a>
        <p>{escape(p['summary'])}</p>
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
            "datePublished": p["date"], "url": BASE + p["url"], "image": f"{BASE}/assets/og-home.png",
            "author": {"@type": "Person", "@id": f"{BASE}/#person", "name": "Masood Shamsaiee", "url": f"{BASE}/"},
        }, ensure_ascii=False).replace("</", "<\\/")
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
  </article>"""
        html = page(shell, title=p["title"], desc=p["summary"], path=p["url"], kind="article", head=head, body=body,
                    scripts='\n<script type="module" src="/projects/visuals.js"></script>\n' if has_chart else "")
        if has_chart:
            html = html.replace("</head>", '  <link rel="stylesheet" href="/projects/projects.css">\n</head>', 1)
        write(OUT / p["slug"] / "index.html", html)

    listing = "\n".join(map(post_item, posts)) or '      <li class="muted">Nothing here yet.</li>'
    body = f"""  <section>
    <h1 class="page-title">Writing</h1>
    <p class="muted">{LEAD} <a href="/writing/feed.xml">RSS feed</a></p>
    <ul class="post-list">
{listing}
    </ul>
  </section>

  <section id="press">
    <h2>In the news</h2>
    <ul class="post-list">
{chr(10).join(map(press_item, press))}
    </ul>
  </section>"""
    write(OUT / "index.html", page(shell, title="Writing", desc=LEAD, path="/writing/", kind="website", head="", body=body))

    rss_date = lambda iso: format_datetime(datetime.fromisoformat(iso).replace(hour=12, tzinfo=timezone.utc))
    items = "".join(f"  <item><title>{escape(p['title'])}</title><link>{BASE}{p['url']}</link><guid>{BASE}{p['url']}</guid>"
                    f"<pubDate>{rss_date(p['date'])}</pubDate><description>{escape(p['summary'])}</description></item>\n" for p in posts)
    write(OUT / "feed.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel>\n'
          f"  <title>Masood Shamsaiee: Writing</title><link>{BASE}/writing/</link><description>{LEAD}</description><language>en</language>\n{items}</channel></rss>\n")

    build_pages.fill(SITE / "index.html", [post_item(p) for p in posts[:2]], "posts")
    print(f"Built {len(posts)} post(s) and {len(press)} press item(s).")
    build_pages.main()


if __name__ == "__main__":
    main()
