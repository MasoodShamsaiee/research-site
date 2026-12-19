"""Draw the link-preview images and bitmap icons with headless Chrome.

    .venv/Scripts/python.exe tools/make_images.py [--chrome PATH]

Reads site/urbanflex/data and site/assets/favicon.svg; writes
site/assets/og-home.png, og-urbanflex.png, apple-touch-icon.png, site/favicon.ico
and private/brand/linkedin-banner.png.
"""
import argparse, json, math, struct, subprocess, tempfile
from pathlib import Path

import lit_windows

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
RAMP = ["#cce3fd", "#84b9f3", "#338ced", "#1b64be", "#0e3d7e"]


def map_svg(width):
    table = json.loads((SITE / "urbanflex/data/das.json").read_text(encoding="utf-8"))
    ids, val = table["fields"].index("da"), table["fields"].index("renters")
    renters = {r[ids]: r[val] for r in table["rows"] if r[val] is not None}
    ranked = sorted(renters.values())
    breaks = [ranked[len(ranked) * k // 5] for k in range(1, 5)]
    feats = json.loads((SITE / "urbanflex/data/da_shapes.geojson").read_text(encoding="utf-8"))["features"]
    kx = math.cos(math.radians(45.5))

    def rings(g):
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        return [ring for poly in polys for ring in poly]

    pts = [p for f in feats for r in rings(f["geometry"]) for p in r]
    x0, x1 = min(p[0] for p in pts) * kx, max(p[0] for p in pts) * kx
    y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
    s = width / (x1 - x0)
    out = []
    for f in feats:
        v = renters.get(f["properties"]["da"])
        if v is None:
            continue
        d = "".join("M" + "L".join(f"{(x * kx - x0) * s:.1f} {(y1 - y) * s:.1f}" for x, y in r) + "Z"
                    for r in rings(f["geometry"]))
        out.append(f'<path fill="{RAMP[sum(v >= b for b in breaks)]}" d="{d}"/>')
    h = (y1 - y0) * s
    return (f'<svg class="map" width="{width}" height="{h:.0f}" fill-rule="evenodd" '
            f'stroke="#111" stroke-width=".35">{"".join(out)}</svg>')


CSS = """*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;background:#111;
color:#efefef;font-family:"Segoe UI",system-ui,sans-serif;position:relative}
.map{position:absolute}.t{position:absolute;left:72px;top:72px;bottom:64px;display:flex;flex-direction:column}
.icon{width:72px;height:72px}h1{font-weight:700;letter-spacing:-.02em;line-height:1.08}
p{color:#c4c4c4;line-height:1.35}.foot{margin-top:auto;color:#84b9f3;font-size:28px;font-weight:600}"""


def page(body, css=CSS):
    return f'<!doctype html><meta charset="utf-8"><style>{css}</style>{body}'


def shoot(chrome, html, out, w, h, scale=1):
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        src = Path(tmp) / "p.html"
        src.write_text(html, encoding="utf-8")
        subprocess.run([chrome, "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={tmp}/u",
                        "--default-background-color=00000000", f"--force-device-scale-factor={scale}",
                        f"--window-size={w},{h}", f"--screenshot={out}", src.as_uri()],
                       check=True, capture_output=True, timeout=60)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--chrome", default="C:/Program Files/Google/Chrome/Application/chrome.exe")
    chrome = ap.parse_args().chrome
    icon = (SITE / "assets/favicon.svg").read_text(encoding="utf-8").strip()
    badge = icon.replace("<svg ", '<svg class="icon" ', 1)
    svg = map_svg(640)
    place = "<style>.map{right:36px;top:64px}</style>"

    shoot(chrome, lit_windows.preview(), SITE / "assets/og-home.png", 1200, 630)
    banner = ROOT / "private/brand/linkedin-banner.png"  # uploaded by hand, not part of the site
    banner.parent.mkdir(parents=True, exist_ok=True)
    shoot(chrome, lit_windows.banner(), banner, 1584, 396)

    shoot(chrome, page(f"""{place}{svg}<div class="t">{badge}
<h1 style="font-size:84px;margin-top:40px">UrbanFlex</h1>
<p style="font-size:33px;margin-top:20px;width:520px">A synthetic population of Montréal, built step by step from public data</p>
<p style="font-size:27px;margin-top:22px"><b style="color:#fff">910,145</b> households<br><b style="color:#fff">3,212</b> neighbourhood areas</p>
<div class="foot">masood.pishi.fyi/urbanflex</div></div>"""), SITE / "assets/og-urbanflex.png", 1200, 630)

    fill = "*{margin:0}svg{display:block;width:512px;height:512px}"
    # iOS rounds the corners itself, so its icon is a full square.
    shoot(chrome, page(icon.replace('rx="14"', 'rx="0"', 1), fill), SITE / "assets/apple-touch-icon.png", 512, 512, 0.3515625)
    with tempfile.TemporaryDirectory() as tmp:
        png = Path(tmp) / "i.png"
        shoot(chrome, page(icon, fill), png, 512, 512, 0.125)
        data = png.read_bytes()
    w, h = struct.unpack(">II", data[16:24])
    (SITE / "favicon.ico").write_bytes(struct.pack("<HHHBBBBHHII", 0, 1, 1, w % 256, h % 256, 0, 0, 1, 32, len(data), 22) + data)


if __name__ == "__main__":
    main()
