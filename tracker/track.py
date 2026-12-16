"""Citation tracker.

Pulls my publications and every work that cites them from OpenAlex, then writes:

  site/data/citations.json   compact public data the website renders
  tracker/state/first_seen.json   when each citation link was first seen (drives "new")
  private/report.md           who cited me, newest first (gitignored, for me)

Usage:
  python tracker/track.py                 # needs OPENALEX_API_KEY in the environment
  python tracker/track.py --new-out new.md   # also write new citations as markdown (CI issue body)
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from collections import Counter, defaultdict
from datetime import date, datetime, timezone
from pathlib import Path

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

# ---------------------------------------------------------------- config

AUTHOR_ID = "A5041306568"

# OpenAlex sometimes attaches a wrong paper to an author profile. List work ids here to drop them.
EXCLUDE_WORKS: set[str] = set()

ROOT = Path(__file__).resolve().parent.parent
DATA_OUT = ROOT / "site" / "data" / "citations.json"
STATE_FILE = ROOT / "tracker" / "state" / "first_seen.json"
PRIVATE_DIR = ROOT / "private"

BASE_URL = "https://api.openalex.org"
WORK_FIELDS = ",".join([
    "id", "doi", "display_name", "publication_date", "publication_year", "type",
    "cited_by_count", "authorships", "primary_location", "primary_topic",
])

TODAY = datetime.now(timezone.utc).date().isoformat()

# ---------------------------------------------------------------- API


def make_session() -> requests.Session:
    s = requests.Session()
    s.mount("https://", HTTPAdapter(max_retries=Retry(
        total=5, backoff_factor=2,
        status_forcelist=[429, 500, 502, 503, 504],
        respect_retry_after_header=True,
    )))
    return s


SESSION = make_session()
API_KEY = os.getenv("OPENALEX_API_KEY")


def api_get(endpoint: str, **params) -> dict:
    if API_KEY:
        params["api_key"] = API_KEY
    r = SESSION.get(f"{BASE_URL}/{endpoint}", params=params, timeout=60)
    if not r.ok:
        raise RuntimeError(f"OpenAlex {r.status_code} on {endpoint}: {r.text[:300]}")
    return r.json()


def get_all(endpoint: str, **params) -> list[dict]:
    out, cursor = [], "*"
    while cursor:
        data = api_get(endpoint, cursor=cursor, per_page=100, **params)
        batch = data.get("results", [])
        out.extend(batch)
        nxt = data.get("meta", {}).get("next_cursor")
        if not batch or nxt == cursor:
            break
        cursor = nxt
        time.sleep(0.1)
    return out


# ---------------------------------------------------------------- helpers


def short_id(url: str | None) -> str:
    return (url or "").rstrip("/").split("/")[-1]


def author_ids(work: dict) -> set[str]:
    return {short_id(a["author"]["id"]) for a in work.get("authorships", []) if a.get("author", {}).get("id")}


def author_names(work: dict) -> list[str]:
    return [a["author"].get("display_name") for a in work.get("authorships", []) if a.get("author", {}).get("display_name")]


def unique(seq):
    seen, out = set(), []
    for x in seq:
        if x and x not in seen:
            seen.add(x)
            out.append(x)
    return out


def venue(work: dict) -> str:
    loc = work.get("primary_location") or {}
    src = loc.get("source") or {}
    return src.get("display_name") or loc.get("raw_source_name") or ""


def effective_date(work: dict, first_seen: str) -> str:
    """Journals often date an issue months ahead; never show a citation from the future."""
    d = work.get("publication_date") or f"{work.get('publication_year') or TODAY[:4]}-01-01"
    return min(d, first_seen, TODAY)


def h_index(counts: list[int]) -> int:
    return sum(1 for i, c in enumerate(sorted(counts, reverse=True), 1) if c >= i)


# ---------------------------------------------------------------- main


def run(new_out: Path | None) -> None:
    author = api_get(f"authors/{AUTHOR_ID}")
    print(f"Author: {author['display_name']} ({AUTHOR_ID})")

    works = get_all("works", filter=f"author.id:{AUTHOR_ID}", select=WORK_FIELDS)
    mine = {short_id(w["id"]): w for w in works if short_id(w["id"]) not in EXCLUDE_WORKS}
    print(f"Publications: {len(mine)}")

    coauthors_by_paper = {pid: author_ids(w) - {AUTHOR_ID} for pid, w in mine.items()}
    all_coauthors = set().union(*coauthors_by_paper.values()) if mine else set()

    citing: dict[str, dict] = {}
    links: dict[str, dict[str, str]] = defaultdict(dict)  # citing id -> {cited id: kind}

    for i, (pid, w) in enumerate(mine.items(), 1):
        if not w.get("cited_by_count"):
            continue
        print(f"  [{i}/{len(mine)}] {w['display_name'][:70]}")
        for cw in get_all("works", filter=f"cites:{pid}", select=WORK_FIELDS):
            cid = short_id(cw["id"])
            citing[cid] = cw
            ids = author_ids(cw)
            if AUTHOR_ID in ids:
                kind = "s"  # I am an author of the citing paper
            elif ids & coauthors_by_paper[pid]:
                kind = "c"  # a coauthor of the cited paper wrote it
            else:
                kind = "i"  # independent
            links[cid][pid] = kind

    # ---- first-seen bookkeeping
    first_seen: dict[str, str] = json.loads(STATE_FILE.read_text("utf-8")) if STATE_FILE.exists() else {}
    baseline = not first_seen
    new_keys = []
    for cid, cited in links.items():
        for pid in cited:
            key = f"{cid}|{pid}"
            if key not in first_seen:
                first_seen[key] = TODAY
                if not baseline:
                    new_keys.append(key)

    # ---- per citing-work records
    citation_records = []
    for cid, cw in citing.items():
        seen = min(first_seen[f"{cid}|{pid}"] for pid in links[cid])
        names = author_names(cw)
        auths = cw.get("authorships", [])
        citation_records.append({
            "id": cid,
            "title": cw.get("display_name") or "(untitled)",
            "date": effective_date(cw, seen),
            "venue": venue(cw),
            "doi": cw.get("doi"),
            "authors": names[:6],
            "n_authors": len(names),
            "institutions": unique(inst.get("display_name") for a in auths for inst in a.get("institutions", []))[:4],
            "countries": unique(c for a in auths for c in a.get("countries", [])),
            "network": bool(author_ids(cw) & all_coauthors),
            "cites": links[cid],
            "first_seen": seen,
        })
    citation_records.sort(key=lambda r: r["date"], reverse=True)

    # ---- per paper
    papers = []
    for pid, w in mine.items():
        kinds = [links[c][pid] for c in links if pid in links[c]]
        by_year = Counter(r["date"][:4] for r in citation_records if pid in r["cites"])
        papers.append({
            "id": pid,
            "title": w.get("display_name"),
            "date": w.get("publication_date"),
            "year": w.get("publication_year"),
            "type": w.get("type"),
            "venue": venue(w),
            "doi": w.get("doi"),
            "authors": author_names(w),
            "citations": len(kinds),
            "independent": kinds.count("i"),
            "by_year": dict(sorted(by_year.items())),
            "topic": (w.get("primary_topic") or {}).get("display_name"),
        })
    papers.sort(key=lambda p: p["date"] or "", reverse=True)

    # ---- aggregates (citation links = what Scholar counts)
    all_kinds = [k for cited in links.values() for k in cited.values()]
    year_counter: dict[str, Counter] = defaultdict(Counter)
    for r in citation_records:
        for k in r["cites"].values():
            year_counter[r["date"][:4]][k] += 1
    by_year = [
        {"year": int(y), "independent": c["i"], "self": c["s"] + c["c"]}
        for y, c in sorted(year_counter.items())
    ]
    # fill missing years so the chart axis is continuous
    if by_year:
        have = {b["year"] for b in by_year}
        for y in range(by_year[0]["year"], by_year[-1]["year"] + 1):
            if y not in have:
                by_year.append({"year": y, "independent": 0, "self": 0})
        by_year.sort(key=lambda b: b["year"])

    country_counts = Counter(c for r in citation_records for c in r["countries"])
    inst_counts = Counter(i for r in citation_records for i in r["institutions"])
    inst = (author.get("last_known_institutions") or [{}])[0]

    data = {
        "generated": TODAY,
        "source": "OpenAlex",
        "author": {
            "id": AUTHOR_ID,
            "name": author.get("display_name"),
            "orcid": author.get("orcid"),
            "institution": inst.get("display_name"),
            "openalex": author.get("id"),
        },
        "summary": {
            "papers": len(papers),
            "citations": len(all_kinds),
            "independent": all_kinds.count("i"),
            "self": all_kinds.count("s"),
            "coauthor": all_kinds.count("c"),
            "citing_works": len(citation_records),
            "h_index": h_index([p["citations"] for p in papers]),
            "i10_index": sum(p["citations"] >= 10 for p in papers),
            "countries": len(country_counts),
            "institutions": len(inst_counts),
        },
        "by_year": by_year,
        "countries": [{"code": c, "works": n} for c, n in country_counts.most_common()],
        "institutions": [{"name": i, "works": n} for i, n in inst_counts.most_common(40)],
        "papers": papers,
        "citations": citation_records,
    }

    DATA_OUT.parent.mkdir(parents=True, exist_ok=True)
    DATA_OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8")
    STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps(dict(sorted(first_seen.items())), indent=0), "utf-8")

    # ---- reports
    by_id = {r["id"]: r for r in citation_records}
    titles = {p["id"]: p["title"] for p in papers}
    new_md = render_new(new_keys, by_id, titles)
    PRIVATE_DIR.mkdir(exist_ok=True)
    (PRIVATE_DIR / "report.md").write_text(render_report(data, new_md), "utf-8")
    if new_out:
        new_out.write_text(new_md, "utf-8")

    s = data["summary"]
    print(f"\nCitations {s['citations']} (independent {s['independent']}, self {s['self']}, coauthor {s['coauthor']})")
    print(f"Citing works {s['citing_works']} | h-index {s['h_index']} | countries {s['countries']}")
    print("Baseline run: nothing marked new." if baseline else f"New citation links since last run: {len(new_keys)}")
    print(f"Wrote {DATA_OUT.relative_to(ROOT)} and private/report.md")


KIND_LABEL = {"i": "independent", "s": "self-citation", "c": "coauthor"}


def fmt_authors(r: dict) -> str:
    a = ", ".join(r["authors"][:3])
    return a + (" et al." if r["n_authors"] > 3 else "")


def render_new(new_keys, by_id, titles) -> str:
    if not new_keys:
        return ""
    lines = [f"## {len(new_keys)} new citation(s)\n"]
    for key in sorted(new_keys, key=lambda k: by_id[k.split("|")[0]]["date"], reverse=True):
        cid, pid = key.split("|")
        r = by_id[cid]
        link = r["doi"] or f"https://openalex.org/{cid}"
        lines.append(
            f"- **[{r['title']}]({link})**  \n"
            f"  {fmt_authors(r)} · {r['venue'] or 'n/a'} · {r['date']} · {KIND_LABEL[r['cites'][pid]]}  \n"
            f"  cites: _{titles[pid]}_"
        )
    return "\n".join(lines) + "\n"


def render_report(data: dict, new_md: str) -> str:
    s = data["summary"]
    out = [
        f"# Citation report ({data['generated']})\n",
        f"{s['citations']} citations from {s['citing_works']} works · {s['independent']} independent · "
        f"{s['self']} self · {s['coauthor']} by coauthors · h-index {s['h_index']}\n",
        new_md or "_No new citations since the last run._\n",
        "## Who cited each paper (independent only)\n",
    ]
    for p in sorted(data["papers"], key=lambda p: -p["citations"]):
        if not p["citations"]:
            continue
        out.append(f"### {p['title']} ({p['year']}): {p['independent']}/{p['citations']} independent\n")
        for r in data["citations"]:
            if r["cites"].get(p["id"]) == "i":
                inst = "; ".join(r["institutions"][:2])
                net = " · *in coauthor network*" if r["network"] else ""
                out.append(f"- {r['date']} · {fmt_authors(r)} ({inst}) · {r['title']} · *{r['venue']}*{net}")
        out.append("")
    return "\n".join(out)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--new-out", type=Path, help="write new citations as markdown to this file")
    args = ap.parse_args()
    if not API_KEY:
        print("warning: OPENALEX_API_KEY not set; using anonymous limits", file=sys.stderr)
    run(args.new_out)
