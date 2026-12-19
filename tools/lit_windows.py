"""The "lit windows" artwork: identical windows, different lives, different energy.

Each scene is drawn in a 140 x 150 box and clipped to its window. The sill under a
window is a meter; its level is illustrative, not measured data.
"""
import random

NAVY, INK, BLUE, SKY, ORANGE, AMBER, CREAM = "#1f2d4a", "#17181f", "#2d6fc4", "#84b9f3", "#f47230", "#ffbf58", "#fff1d6"
TAN, BROWN, DEEP, PALE = "#d99a6c", "#a9683f", "#7a482c", "#f0bd97"


def shade(c, k):
    v = [int(c[i:i + 2], 16) for i in (1, 3, 5)]
    return "#" + "".join(f"{max(0, min(255, round(x * k))):02x}" for x in v)


def person(x, top, skin, hair, shirt, style="short", s=1.0, tilt=0):
    """Waist-up figure: x is the centre line, top the crown of the head."""
    cap = f'<path d="M-11.5 15C-13 1-6-3 1-3 9-3 13 4 11.500 15 10 9 6 6.500 1 6.500S-9 9-11.500 15z" fill="{hair}"/>'
    back, front = "", cap
    if style == "long":
        back = f'<path d="M-14 12C-15-2-6-4 0-4S15-2 14 12l2 24q-16 7-32 0z" fill="{hair}"/>'
    if style == "bun":
        front = f'<circle cx="0" cy="-6" r="6.500" fill="{hair}"/>' + cap
    if style == "curly":
        back = "".join(f'<circle cx="{a}" cy="{b}" r="7.500" fill="{hair}"/>' for a, b in [(-10, 10), (-9, 1), (-3, -4), (5, -4), (10, 2), (10, 10)])
        front = f'<path d="M-10 9Q0 0 10 9L8-2H-8z" fill="{hair}"/>'
    if style == "beard":
        front = cap + f'<path d="M-10.500 14C-11 30-4 31 0 31S11 30 10.500 14Q7 21 0 20T-10.500 14z" fill="{hair}"/>'
    if style == "scarf":
        back = f'<path d="M-15 14C-15-2-7-5 0-5S15-2 15 14q0 14 6 24-21 9-42 0 6-10 6-24z" fill="{hair}"/>'
        front = f'<path d="M-11 13C-11 2-6 0 0 0S11 2 11 13Q8 5 0 5T-11 13z" fill="{hair}"/>'
    if style == "behind":
        front = f'<ellipse cx="0" cy="13" rx="11.500" ry="13.500" fill="{hair}"/>'
    if style == "glasses":
        front = cap + '<g fill="none" stroke="#3a2a24" stroke-width="1.400"><circle cx="-4.500" cy="15" r="3.400"/><circle cx="4.500" cy="15" r="3.400"/></g>'
    torso = f'<path d="M-23 130V53C-23 41-14 36-5 33.500H5C14 36 23 41 23 53V130z" fill="{shirt}"/>'
    neck = f'<path d="M-4.500 22h9v12q-4.500 5-9 0z" fill="{shade(skin, .82)}"/>'
    if style == "scarf":
        neck, torso = "", torso + f'<path d="M-13 30h26l5 10q-18 8-36 0z" fill="{shade(hair, .85)}"/>'
    head = f'<g transform="rotate({tilt} 0 28)">{back}<ellipse cx="0" cy="14" rx="10.500" ry="12.500" fill="{skin}"/>{front}</g>'
    if style in ("long", "scarf"):
        head = head.replace(back, "", 1)
        return f'<g transform="translate({x} {top}) scale({s})"><g transform="rotate({tilt} 0 28)">{back}</g>{torso}{neck}{head}</g>'
    return f'<g transform="translate({x} {top}) scale({s})">{torso}{neck}{head}</g>'


def arm(d, shirt, hand, skin, w=10.5):
    return (f'<circle cx="{hand[0]}" cy="{hand[1]}" r="{w * .5:.1f}" fill="{skin}"/>'
            f'<path d="{d}" fill="none" stroke="{shade(shirt, .84)}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>')


def glow(x, y, r, c="#fff3cf", o=.95):
    gid = f"g{abs(hash((x, y, r, c, o))) % 10**8}"
    return (f'<radialGradient id="{gid}" cx="{x}" cy="{y}" r="{r}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="{c}" stop-opacity="{o}"/>'
            f'<stop offset="1" stop-color="{c}" stop-opacity="0"/></radialGradient><rect width="140" height="150" fill="url(#{gid})"/>')


def wall(c):
    return f'<rect width="140" height="150" fill="{c}"/>'


def steam(x, y, c="#fff", o=.75):
    return f'<g fill="none" stroke="{c}" stroke-width="2.600" stroke-linecap="round" opacity="{o}"><path d="M{x} {y}q-5-6 0-12t0-12"/><path d="M{x + 10} {y - 3}q-5-6 0-12t0-12"/></g>'


def reading():
    books = "".join(f'<rect x="{x}" y="{40 - h}" width="{w}" height="{h}" fill="{c}"/>' for x, w, h, c in
                    [(8, 6, 22, BLUE), (15, 5, 18, CREAM), (21, 7, 24, "#b3472a"), (29, 5, 20, NAVY), (35, 6, 16, ORANGE), (42, 5, 22, "#3f6f8f")])
    return (wall("#eda24a") + glow(112, 46, 100) + books + '<rect x="4" y="40" width="50" height="4" fill="#8a4a26"/>'
            '<path d="M112 54V150" stroke="#5a3420" stroke-width="4"/><path d="M102 28h20l9 27H93z" fill="#fff7e0"/>'
            '<path d="M14 150V84q0-26 26-26h24q26 0 26 26V150z" fill="#a8482a"/>'
            + person(52, 44, PALE, "#e9e6e1", "#3f6f8f", "glasses")
            + '<path d="M8 150V112q0-10 10-10t10 10v38zM76 150V112q0-10 10-10t10 10v38z" fill="#8c3a21"/>'
            + arm("M32 98L36 122", "#3f6f8f", (39, 128), PALE) + arm("M72 98L68 122", "#3f6f8f", (65, 128), PALE)
            + '<path d="M52 114l-21-6v24l21 7 21-7v-24z" fill="#fffaf0"/><path d="M52 114v25" stroke="#d8c7a6" stroke-width="2"/><path d="M31 132l21 7 21-7v5l-21 7-21-7z" fill="#1f2d4a"/>')


def away():
    folds = lambda x: "".join(f'<path d="M{x + i * 9} 0V150" stroke="#141c2a" stroke-width="2.500"/>' for i in range(1, 5))
    return (wall("#131b28") + '<path d="M30 150V112q0-9 9-9h62q9 0 9 9v38z" fill="#1c2738"/><path d="M40 103V92q0-8 8-8h44q8 0 8 8v11z" fill="#1a2434"/>'
            + '<rect width="38" height="150" fill="#243247"/>' + folds(0) + '<rect x="102" width="38" height="150" fill="#243247"/>' + folds(100)
            + '<path d="M62 0h26L44 150H18z" fill="#9fc4f2" opacity=".07"/><path d="M98 0h9L63 150h-9z" fill="#9fc4f2" opacity=".07"/>'
            + '<circle cx="84" cy="96" r="2.200" fill="#ff6a4a"/>')


def dinner():
    return (wall("#f4ab4c") + glow(70, 34, 105) + '<rect x="8" y="22" width="26" height="20" fill="#fff6e2"/><path d="M11 39l7-9 5 5 4-4 5 8z" fill="#3f6f8f"/>'
            + '<path d="M70 0v20" stroke="#5a3420" stroke-width="2.500"/><path d="M50 38q2-19 20-19t20 19z" fill="#b3472a"/><ellipse cx="70" cy="38" rx="19" ry="3.500" fill="#fffbe9"/>'
            + person(27, 46, BROWN, INK, BLUE, "beard", tilt=5) + person(113, 48, TAN, "#3b2219", CREAM, "long", tilt=-5)
            + person(70, 58, BROWN, INK, ORANGE, "curly", .82)
            + arm("M42 96Q50 110 54 116", BLUE, (57, 118), BROWN, 9.5) + arm("M98 98Q92 110 87 116", "#e9d3ae", (84, 118), TAN, 9.5)
            + '<rect x="-5" y="122" width="150" height="40" fill="#8f4526"/><rect x="-5" y="122" width="150" height="5" fill="#b86237"/>'
            + '<path d="M56 112h28q-2 12-14 12T56 112z" fill="#fff8ea"/><path d="M58 112q5-6 12-5t12 5z" fill="#7fa650"/>'
            + '<path d="M16 120h20q-2 5-10 5t-10-5zM104 120h20q-2 5-10 5t-10-5z" fill="#fff8ea"/><path d="M42 122v-11h7v11zM93 122v-11h7v11z" fill="#bfe0ff"/>')


def asleep():
    return (wall("#1b2c4a") + glow(118, 66, 58, "#ffb45a", .38) + '<rect x="52" y="20" width="38" height="28" rx="2" fill="#233a5f"/><path d="M76 25a9 9 0 1 0 8 14 8 8 0 0 1-8-14z" fill="#84b9f3"/>'
            + '<path d="M-4 150V84q0-7 7-7t7 7v66z" fill="#3b2a30"/><rect x="8" y="102" width="50" height="22" rx="10" fill="#c9d8ee"/>'
            + f'<g transform="translate(36 101) rotate(-78)"><ellipse rx="11" ry="13" fill="{DEEP}"/><path d="M-12 2C-14-13-5-16 1-16S13-12 12 2Q8-7 0-7T-12 2z" fill="{INK}"/></g>'
            + '<path d="M46 150V118C52 92 74 92 88 97S118 88 145 104V150z" fill="#2d6fc4"/><path d="M46 124C54 100 74 101 88 106S118 97 145 113" fill="none" stroke="#84b9f3" stroke-width="5"/>'
            + '<path d="M0 124H50V150H0z" fill="#a9bfdf"/>'
            + '<g fill="#84b9f3" font-family="Segoe UI" font-weight="700"><text x="54" y="84" font-size="13">z</text><text x="64" y="74" font-size="17">z</text></g>'
            + '<rect x="96" y="74" width="50" height="4" fill="#6f86ad"/><rect x="102" y="58" width="32" height="16" rx="3" fill="#0d1420"/><text x="118" y="70.500" font-family="Consolas" font-size="11" font-weight="700" fill="#ff8a45" text-anchor="middle">23:10</text>')


def cooking():
    tiles = "".join(f'<path d="M0 {y}H140" stroke="#e29a3f" stroke-width="1.500"/>' for y in (62, 78, 94)) + "".join(f'<path d="M{x} 62V112" stroke="#e29a3f" stroke-width="1.500"/>' for x in range(10, 140, 20))
    return (wall("#f7b04c") + tiles + glow(104, 50, 95) + '<path d="M88 0h32v16l14 20H74l14-20z" fill="#3a4a66"/><rect x="74" y="36" width="60" height="6" fill="#55688a"/><rect x="88" y="41" width="32" height="3" fill="#fffbe0"/>'
            + person(42, 34, TAN, "#33201a", CREAM, "beard", 1.08, 4)
            + f'<path d="M28 150V92q14 6 28 0V150z" fill="{ORANGE}"/><path d="M28 94L32 72M56 94L52 72" stroke="{ORANGE}" stroke-width="3.500"/>'
            + '<rect x="-5" y="122" width="150" height="40" fill="#24344f"/><rect x="-5" y="122" width="150" height="5" fill="#e8eef7"/><rect x="78" y="118" width="54" height="4" rx="2" fill="#11161f"/>'
            + '<path d="M86 96h38v17q0 6-6 6H92q-6 0-6-6z" fill="#c9412a"/><rect x="83" y="94" width="44" height="4.500" rx="2" fill="#8e2a1a"/><path d="M83 102h-5M127 102h5" stroke="#8e2a1a" stroke-width="4" stroke-linecap="round"/>' + steam(100, 88)
            + '<path d="M84 72L101 97" stroke="#7a4426" stroke-width="3.500" stroke-linecap="round"/>' + arm("M61 88Q72 96 79 80", CREAM, (83, 74), TAN)
            + '<path d="M8 122V108q0-3 3-3h8q3 0 3 3v14z" fill="#84b9f3"/><path d="M12 105q-5-14 2-20M15 105q0-16 8-18" stroke="#5f8a3c" stroke-width="3" fill="none" stroke-linecap="round"/>')


def working():
    return (wall("#2a3f66") + glow(70, 92, 82, "#cfe3ff", .75) + '<rect x="90" y="18" width="40" height="30" rx="2" fill="#eef4fc"/><path d="M95 42q6-1 8-9t6-2 5 4 5-11 7 14" fill="none" stroke="#f47230" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>'
            + "".join(f'<rect x="{x}" y="{y}" width="11" height="11" fill="{c}"/>' for x, y, c in [(12, 20, AMBER), (27, 24, SKY), (14, 36, ORANGE)])
            + person(70, 38, TAN, "#3fa39a", ORANGE, "scarf", 1.08)
            + arm("M50 100Q40 112 43 121", ORANGE, (48, 125), TAN) + arm("M90 100Q100 112 97 121", ORANGE, (92, 125), TAN)
            + '<rect x="-5" y="126" width="150" height="30" fill="#1a2740"/><rect x="-5" y="126" width="150" height="4" fill="#4a6694"/>'
            + '<rect x="44" y="96" width="52" height="32" rx="3" fill="#b9c7db"/><circle cx="70" cy="112" r="4" fill="#7f93b0"/>'
            + '<path d="M112 126V113h13v13zM125 116q6 0 6 4t-6 4" fill="#f4f5f7" stroke="#f4f5f7" stroke-width="1.500"/>' + steam(115, 108, o=.5))


def cat():
    leaves = "".join(f'<path d="M108 112Q{108 + dx * .3 + 8} {112 + dy * .6} {108 + dx} {112 + dy}Q{108 + dx * .5 - 8} {112 + dy * .5} 108 112z" fill="{c}"/>' for dx, dy, c in
                     [(-26, -40, "#4c7a3f"), (-8, -62, "#5f9150"), (14, -56, "#3f6a36"), (26, -34, "#5f9150"), (-28, -16, "#3f6a36"), (24, -12, "#4c7a3f")])
    return (wall("#8a5630") + glow(30, 20, 120, "#ffc877", .55) + '<path d="M0 0H26Q22 70 10 150H0z" fill="#c98345"/><path d="M8 0Q8 80 4 150M17 0Q16 70 8 150" stroke="#a5652f" stroke-width="2.500" fill="none"/>'
            + leaves + '<path d="M92 112h32l-5 38H97z" fill="#e9e0d0"/><path d="M90 108h36v9H90z" fill="#fffaf0"/>'
            + '<g fill="#17181f"><path d="M34 150C28 122 36 104 46 96H62C72 104 80 122 74 150z"/><path d="M37 92C35 78 38 68 37 60L46 67Q54 64 62 67L71 60C70 68 73 78 71 92Q54 108 37 92z"/><path d="M72 146Q92 146 90 128T98 112" fill="none" stroke="#17181f" stroke-width="7" stroke-linecap="round"/></g>'
            + f'<g fill="{AMBER}"><ellipse cx="46.500" cy="81" rx="4" ry="4.600"/><ellipse cx="61.500" cy="81" rx="4" ry="4.600"/></g><g fill="#17181f"><ellipse cx="46.500" cy="81" rx="1.300" ry="4"/><ellipse cx="61.500" cy="81" rx="1.300" ry="4"/></g><path d="M52 88h4l-2 2.500z" fill="#e79a86"/>')


def tv():
    return (wall("#1e3a6b") + glow(70, 46, 100, "#a9d2ff", .8) + '<rect x="30" y="16" width="80" height="50" rx="3" fill="#0e141f"/><rect x="33" y="19" width="74" height="44" fill="#7fbcff"/>'
            + '<path d="M33 63V50l18-15 14 12 12-8 30 24z" fill="#2d6fc4"/><circle cx="90" cy="31" r="6" fill="#fff4cf"/><rect x="24" y="74" width="92" height="5" fill="#14233f"/>'
            + person(52, 70, TAN, "#2a1a16", NAVY, "behind", 1.05, 9) + person(86, 68, BROWN, "#5a3222", ORANGE, "behind", 1.05, -9) + f'<path d="M74 82q-2 22-5 32h30q0-20-3-34z" fill="#5a3222"/>'
            + '<path d="M2 150V124q0-14 14-14h108q14 0 14 14v26z" fill="#33507f"/><path d="M2 124q0-14 14-14h108q14 0 14 14" fill="none" stroke="#6d94cc" stroke-width="3"/><path d="M70 112V150" stroke="#28416a" stroke-width="2.500"/>')


def laundry():
    def machine(y, c):
        return (f'<rect x="82" y="{y}" width="54" height="56" rx="4" fill="#f5f7fa"/><rect x="82" y="{y}" width="54" height="11" fill="#d5deea"/><circle cx="128" cy="{y + 5.5}" r="2.500" fill="{ORANGE}"/>'
                f'<circle cx="109" cy="{y + 33}" r="17" fill="#9fb3cc"/><circle cx="109" cy="{y + 33}" r="13" fill="#24344f"/>{c}')
    return (wall("#f3a94f") + glow(40, 10, 115) + '<path d="M0 12Q38 22 78 10" fill="none" stroke="#7a4426" stroke-width="2"/>'
            + f'<path d="M6 13l10 2-1 14 6 5-4 5-12-6z" fill="{BLUE}"/><path d="M60 15l11-1.500 1 14 7 3-2 6-14-3z" fill="{ORANGE}"/>'
            + machine(36, f'<path d="M98 72q6-10 12-3t11-3q-1 14-12 14-8 0-11-8z" fill="{ORANGE}"/>') + machine(94, '<path d="M97 127q6-6 12 0t12 0q-1 13-12 13T97 127z" fill="#84b9f3"/><path d="M103 121q4-4 8 0" stroke="#fff" stroke-width="2.500" fill="none"/>')
            + person(40, 40, DEEP, INK, "#3f6f8f", "glasses", 1.1) + f'<path d="M16 118q3-13 13-9 4-10 14-5 12-4 13 6 9 0 9 10z" fill="{CREAM}"/><path d="M30 114q6-13 16-6l2 8z" fill="{SKY}"/>'
            + '<path d="M10 116h60l-6 40H16z" fill="#c98a4b"/><path d="M12 128h56M14 140h52" stroke="#9a6130" stroke-width="2.500"/><rect x="8" y="113" width="64" height="6" rx="3" fill="#e0a765"/>'
            + arm("M19 96Q6 108 10 120", "#3f6f8f", (13, 126), DEEP) + arm("M61 96Q74 108 70 120", "#3f6f8f", (67, 126), DEEP))


def party():
    bulbs = "".join(f'<circle cx="{x}" cy="{y}" r="3.600" fill="{c}"/>' for x, y, c in [(12, 15, "#fff6d8"), (32, 22, SKY), (52, 24, "#fff6d8"), (72, 23, "#ffd46b"), (92, 22, SKY), (112, 17, "#fff6d8"), (130, 10, "#ffd46b")])
    return (wall("#e0662c") + glow(70, 60, 95, "#ffd98c", .9) + '<path d="M0 6Q64 34 140 2" fill="none" stroke="#7c2e14" stroke-width="2"/>' + bulbs
            + arm("M92 98Q80 82 82 58", BLUE, (82, 52), PALE) + arm("M126 98Q136 84 132 60", BLUE, (132, 54), PALE) + person(109, 60, PALE, "#8a4a22", BLUE, "long", tilt=7)
            + arm("M12 96Q0 80 5 56", CREAM, (6, 50), DEEP) + person(29, 50, DEEP, INK, CREAM, "curly", tilt=-8)
            + person(70, 72, TAN, INK, NAVY, "short", 1.0)
            + arm("M52 122Q38 104 50 78", NAVY, (51, 71), TAN)
            + '<path d="M45 50h13l-2 18h-9z" fill="#fff6d8"/><path d="M45.700 56h11.600l-1.400 12h-8.800z" fill="#ffc23d"/>')


def baby():
    return (wall("#593a3c") + glow(118, 104, 92, "#ffb766", .75) + '<path d="M100 0V14M84 22Q100 6 116 22" fill="none" stroke="#e8cfae" stroke-width="2"/><path d="M84 22v12M100 12v28M116 22v10" stroke="#e8cfae" stroke-width="1.500"/>'
            + '<path d="M84 34l2 4 4.500.5-3.300 3 .8 4.500-4-2.200-4 2.200.8-4.500-3.300-3 4.500-.5z" fill="#ffd46b"/><path d="M101 39a6.500 6.500 0 1 0 5 9 6 6 0 0 1-5-9z" fill="#84b9f3"/><circle cx="116" cy="36" r="4.500" fill="#f47230"/>'
            + person(48, 30, TAN, INK, "#3f6f8f", "short", 1.15, 9) + arm("M72 88Q92 104 84 108", "#3f6f8f", (88, 100), TAN, 12)
            + f'<g transform="translate(58 98) rotate(-24)"><ellipse cx="4" cy="2" rx="29" ry="14" fill="{CREAM}"/><path d="M-16-8Q0 4-8 15M6-12Q18 0 14 14" stroke="#e2cca2" stroke-width="2" fill="none"/><circle cx="27" cy="-3" r="10" fill="{PALE}"/><path d="M19-9q8-9 17 1-8-4-17-1z" fill="{INK}"/></g>'
            + arm("M24 92Q16 124 44 119", "#3f6f8f", (54, 116), TAN, 12)
            + '<g stroke="#e0b27c" stroke-width="4" stroke-linecap="round"><path d="M96 122H142M100 122V150M112 122V150M124 122V150M136 122V150"/></g>')


def guitar():
    return (wall("#f0a348") + glow(22, 40, 110) + '<path d="M14 18h18l7 22H7z" fill="#fff7e0"/><path d="M23 40V150" stroke="#7a4426" stroke-width="3.500"/>'
            + '<rect x="98" y="14" width="32" height="40" fill="#1f2d4a"/><circle cx="114" cy="32" r="10" fill="#f47230"/><path d="M102 48h24" stroke="#84b9f3" stroke-width="3"/>'
            + person(70, 34, PALE, "#6a3a1e", BLUE, "beard", 1.08, -7)
            + '<g transform="translate(58 124) rotate(-27) scale(.88)"><rect x="18" y="-4" width="62" height="8" rx="2" fill="#5a3018"/><rect x="78" y="-6" width="15" height="12" rx="2" fill="#3a1e10"/><path d="M-26 0C-28-20-10-22-2-14 6-18 22-18 23 0 22 18 6 18-2 14-10 22-28 20-26 0z" fill="#c9571f"/><circle cx="7" cy="0" r="6.500" fill="#3a1e10"/><path d="M-12-6V6" stroke="#3a1e10" stroke-width="3"/><path d="M-12-1.500H80M-12 1.500H80" stroke="#ffe6b8" stroke-width=".8"/></g>'
            + arm("M50 84Q32 106 50 118", BLUE, (59, 121), PALE) + arm("M91 84Q112 92 103 99", BLUE, (99, 103), PALE)
            + '<g fill="#7c3414"><path d="M44 30v-16l12-3v15" fill="none" stroke="#7c3414" stroke-width="2.600"/><ellipse cx="41" cy="30.500" rx="4" ry="3"/><ellipse cx="53" cy="27" rx="4" ry="3"/></g>')


# scene, meter level, light spilling onto the wall
SCENES = {
    "reading": (reading, .42, AMBER), "away": (away, .05, None), "dinner": (dinner, .78, AMBER), "asleep": (asleep, .16, None),
    "cooking": (cooking, .95, AMBER), "working": (working, .5, "#6ea4ea"), "cat": (cat, .12, "#b06a34"), "tv": (tv, .58, "#4d86d6"),
    "laundry": (laundry, 1, AMBER), "party": (party, .85, ORANGE), "baby": (baby, .34, "#a05a3c"), "guitar": (guitar, .28, AMBER),
}


def window(x, y, name, w):
    draw, level, light = SCENES[name]
    k = w / 140
    bar = ORANGE if level > .7 else AMBER if level > .3 else "#4b97ee"
    spill = f'<rect x="-14" y="-12" width="168" height="186" rx="20" fill="{light}" opacity=".34" filter="url(#spill)"/>' if light else ""
    return (f'<g transform="translate({x:.1f} {y:.1f}) scale({k:.4f})">{spill}<rect x="-6" y="-6" width="152" height="162" rx="3" fill="#0b0f16"/>'
            f'<svg width="140" height="150" viewBox="0 0 140 150">{draw()}</svg>'
            '<g fill="none" stroke="#e6e9ee"><rect x="-2" y="-2" width="144" height="154" rx="2" stroke-width="4.500"/></g>'
            '<rect x="-9" y="156" width="158" height="11" rx="2" fill="#3a465a"/><rect x="-6" y="159" width="152" height="5" rx="2.500" fill="#0f141d"/>'
            f'<rect x="-6" y="159" width="{max(6, 152 * level):.0f}" height="5" rx="2.500" fill="{bar}"/></g>')


def facade(x0, width, height, names, cols, w, dx, dy, left, top):
    brick = (f'<pattern id="brick" width="36" height="20" patternUnits="userSpaceOnUse"><rect width="36" height="20" fill="#222a39"/>'
             '<path d="M0 .5H36M0 10.500H36M9 0V10M27 10V20" stroke="#1a212e" stroke-width="1.500"/></pattern>')
    out = f'<defs>{brick}<filter id="spill" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="17"/></filter></defs>'
    out += f'<rect x="{x0}" width="{width - x0}" height="{height}" fill="url(#brick)"/><rect x="{x0 - 5}" width="9" height="{height}" fill="#39455a"/>'
    return out + "".join(window(left + (i % cols) * dx, top + (i // cols) * dy, n, w) for i, n in enumerate(names))


def sky(x1, height, base, text):
    rnd = random.Random(5)
    spots = [(rnd.uniform(0, x1), rnd.uniform(0, height * .72)) for _ in range(int(x1 / 7))]
    stars = "".join(f'<circle cx="{a:.0f}" cy="{b:.0f}" r="{rnd.choice([.9, 1.2, 1.6])}" fill="#cfe0f7" opacity="{rnd.uniform(.25, .7):.2f}"/>'
                    for a, b in spots if not (text[0] < a < text[2] and text[1] < b < text[3]))
    town, x = "", -10
    while x < x1:
        w, h = rnd.randint(34, 70), rnd.randint(int(base * .3), base)
        town += f'<rect x="{x}" y="{height - h}" width="{w}" height="{h}" fill="#151d2b"/>'
        town += "".join(f'<rect x="{x + 8 + 12 * i}" y="{height - h + 11 + 17 * j}" width="5" height="7" fill="{AMBER}" opacity=".5"/>'
                        for i in range((w - 12) // 12) for j in range((h - 10) // 17) if rnd.random() < .2)
        x += w + rnd.choice([0, 0, 6])
    return (f'<linearGradient id="sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#0c111b"/><stop offset="1" stop-color="#1b2a45"/></linearGradient>'
            f'<rect width="{x1}" height="{height}" fill="url(#sky)"/>{stars}{town}')


def lines(x, y, size, gap):
    return "".join(f'<text x="{x}" y="{y + i * gap}" font-size="{size}" font-weight="700" letter-spacing="-.8" fill="{c}">{t}</text>'
                   for i, (t, c) in enumerate([("Same building.", "#f4f5f7"), ("Different lives.", AMBER), ("Different energy.", "#ff8544")]))


def document(w, h, body):
    return (f'<!doctype html><meta charset="utf-8"><style>*{{margin:0}}body{{width:{w}px;height:{h}px;overflow:hidden;background:#0f131a}}text{{font-family:"Segoe UI",sans-serif}}</style>'
            f'<svg style="display:block" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{body}</svg>')


def preview():
    names = ["reading", "away", "dinner", "asleep", "cooking", "working", "cat", "tv", "laundry", "party", "baby", "guitar"]
    return document(1200, 630, sky(520, 630, 120, (45, 70, 470, 480)) + facade(514, 1200, 630, names, 4, 136, 165, 203, 542, 29)
                    + '<text x="60" y="112" font-size="33" font-weight="600" fill="#f4f5f7">Masood Shamsaiee</text><text x="60" y="148" font-size="23" fill="#aebbd0">Urban energy &amp; people</text>'
                    + lines(58, 268, 50, 63) + '<text x="60" y="466" font-size="25" font-weight="600" fill="#84b9f3">masood.pishi.fyi</text>')


def banner():
    names = ["dinner", "away", "working", "party", "reading", "cat", "cooking", "asleep", "laundry", "tv"]
    return document(1584, 396, sky(770, 396, 110, (375, 45, 735, 255)) + facade(766, 1584, 396, names, 5, 130, 160, 191, 794, 18)
                    + lines(392, 96, 42, 52) + '<text x="394" y="244" font-size="21" font-weight="600" fill="#84b9f3">masood.pishi.fyi</text>')
