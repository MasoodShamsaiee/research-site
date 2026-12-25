# Handoff: research site on a new computer

Last updated 2026-12-24. Everything needed to keep working on
**https://masood.pishi.fyi** from a fresh machine. Start here, then read
`README.md` for the citation tracker details.

## What is where

| Thing | Lives in | Moves with git? |
|---|---|---|
| Website (`site/`), tracker, tools, workflow | GitHub `MasoodShamsaiee/research-site`, branch `main` | yes |
| Live site | Cloudflare Workers project `research-site`, custom domain `masood.pishi.fyi` | nothing to move |
| Weekly citation update | GitHub Action, Mondays 07:00 UTC, secret `OPENALEX_API_KEY` | nothing to move |
| Visit counts | Cloudflare **Web Analytics** (not the Worker "Metrics" tab, which stays at zero for a static site) | nothing to move |
| `private/` (UrbanFlex run outputs, citation report, drafts) | this computer only, gitignored | **copy by hand** |
| Old `MasoodShamsaiee.github.io` redirect | separate repo, redirects to masood.pishi.fyi | nothing to move |

Every push to `main` redeploys the live site in about a minute. The weekly bot
also pushes, so **run `git pull` before starting work**.

## Set up the new computer

1. Install Git, Python 3.12+, and Google Chrome (Chrome is only needed to redraw images).
2. Clone and create the environment:
   ```bash
   git clone https://github.com/MasoodShamsaiee/research-site.git CitationTracker
   cd CitationTracker
   python -m venv .venv
   .venv/Scripts/python -m pip install -r tracker/requirements.txt -r tools/requirements.txt
   ```
   (On macOS/Linux use `.venv/bin/python`.)
3. Copy the `private/` folder from the old computer into the repo folder (about 130 MB).
   It holds the inputs for the UrbanFlex export and is not on GitHub.
4. Preview the site: `.venv/Scripts/python -m http.server 8765 -d site`, then open
   http://localhost:8765. Press Ctrl+Shift+R if you see old files.
5. Sign in to GitHub on the new machine so `git push` works (Git Credential Manager
   or `gh auth login`).

Accounts used: GitHub (repo + Actions secret), Cloudflare (Workers project,
Web Analytics, DNS for pishi.fyi), OpenAlex (API key, stored only as the GitHub secret).

## Common jobs

| Job | How |
|---|---|
| Edit pages | Edit files in `site/`, preview locally, commit, push. |
| Refresh citations now | GitHub → Actions → *Update citations* → Run workflow. Or locally: `OPENALEX_API_KEY=... python tracker/track.py`. |
| Redraw link-preview images and icons | `.venv/Scripts/python tools/make_images.py` (uses Chrome). Artwork code: `tools/lit_windows.py`. Writes `site/assets/og-*.png`, `apple-touch-icon.png`, `site/favicon.ico`. |
| Update the UrbanFlex showcase from a new run | See below. |
| Make LinkedIn show a new preview | https://www.linkedin.com/post-inspector/ → inspect the URL. In the Featured section, upload `site/assets/og-home.png` as the thumbnail by hand (the Featured form did not pick it up automatically). |

### UrbanFlex showcase (`/urbanflex/`)

Built from population run `20261201T214854Z-68815c49-8946abe6` (Dec 1) and Activity
run `20261214T182451Z-56685c13eb6e` (Dec 14). Only aggregates and a 240-household
sample (donor ids removed) are published. To rebuild the data from new runs:

```bash
.venv/Scripts/python tools/urbanflex_export.py \
  --pop-run private/urbanflex/pop \
  --registry private/urbanflex/montreal_island_ct_registry.csv \
  --activity-run private/urbanflex/actrun \
  --shapes private/urbanflex/montreal_island_da_boundaries.geojson
```

Inputs come from the UrbanFlex repo
(https://ngci.encs.concordia.ca/gitea/m_shamsaiee/urbanflex): a run's `release_data`,
`validation`, `tables`, `run_manifest.json`, plus the CT registry and DA boundaries
in `configs/geography/`. Never publish `run_manifest.json` (it contains local paths).

## Design decisions to keep

- Plain HTML/CSS/JS, no build step, free services only.
- Charts: thin marks, one blue ramp `#cce3fd #84b9f3 #338ced #1b64be #0e3d7e`, legends for
  2+ series, a table view for every chart, text never in a series colour.
- External links open in a new tab (`target="_blank" rel="noopener"`); links between
  the site's own pages stay in the same tab.
- Main preview image: "Same building. Different lives. Different energy." (lit windows;
  meter levels are illustrative). UrbanFlex keeps its own map image.
- No phone number on the site; the email is assembled in JavaScript.
- Analytics: Cloudflare Web Analytics only (cookie-free, no banner).

## Open items

- UrbanFlex results are alpha: 287 DAs fail the fit check and 6 the integrity check;
  the Activity run exceeds the 1% single-diary limit (1.86%). Confirm the lab is fine
  with them being public.
- Resumes say "20+ publications"; OpenAlex lists 15. Add missing works or adjust the wording.
- Optional: mirror UrbanFlex to GitHub and mint a Zenodo DOI; move the export script
  into the UrbanFlex repo.
- `README.md` still mentions Cloudflare *Pages* and a CV with TODO brackets; the site is
  now on Cloudflare *Workers* and the CV is complete.
