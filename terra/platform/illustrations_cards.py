"""Own schematic illustrations for the 36 calendar cards: hand-drawn SVG, nothing taken from a third party.

Each drawing shows the diagnostic trait the card names, as a field-guide plate would: a schematic aid to know what to
look at, not a portrait of a species, not data and never evidence of presence. Palette: the tokens of the page plus,
at most, two extra colours per drawing where the trait demands it (yellow, violet blue, cream white, orange).
"""
from __future__ import annotations

import math

from .illustrations import _svg, INK, LEAF, PALE, ACC, WATER, BARK

WHITE, YEL, VIO = "#faf9f2", "#e0b84a", "#6c6fb5"


def _f(v: float) -> str:
    s = f"{v:.1f}"
    return s[:-2] if s.endswith(".0") else s


def _a(fill, stroke, sw, extra=""):
    out = f' fill="{fill or "none"}"'
    if stroke:
        out += f' stroke="{stroke}" stroke-width="{_f(sw)}"'
    return out + extra


def P(d, fill=None, stroke=None, sw=1.5, x=""):
    return f'<path d="{d}"{_a(fill, stroke, sw, x)}/>'


def E(cx, cy, rx, ry, fill=None, stroke=None, sw=1.5, rot=0):
    t = f' transform="rotate({_f(rot)} {_f(cx)} {_f(cy)})"' if rot else ""
    return f'<ellipse cx="{_f(cx)}" cy="{_f(cy)}" rx="{_f(rx)}" ry="{_f(ry)}"{_a(fill, stroke, sw, t)}/>'


def C(cx, cy, r, fill=None, stroke=None, sw=1.5):
    return f'<circle cx="{_f(cx)}" cy="{_f(cy)}" r="{_f(r)}"{_a(fill, stroke, sw)}/>'


def L(x1, y1, x2, y2, stroke=INK, sw=1.5):
    return (f'<line x1="{_f(x1)}" y1="{_f(y1)}" x2="{_f(x2)}" y2="{_f(y2)}" stroke="{stroke}" '
            f'stroke-width="{_f(sw)}"/>')


def PG(pts, fill=None, stroke=None, sw=1.5):
    return P("M" + " L".join(f"{_f(x)} {_f(y)}" for x, y in pts) + "Z", fill, stroke, sw)


def G(body, tx=0, ty=0, s=1.0, rot=0, sx=None, sy=None):
    sx = s if sx is None else sx
    sy = s if sy is None else sy
    return (f'<g transform="translate({_f(tx)} {_f(ty)}) rotate({_f(rot)}) scale({_f(sx)} {_f(sy)})">'
            f'{body}</g>')


# ---------------------------------------------------------------------------------------------------- birds

def perch(back, belly, head=None, wing=None, tail=None, bill=INK, rot=20, tail_len=44, tail_w=9, ry=20,
          body_extra="", over="", tx=111, ty=50, s=1.45, flip=False, eye=INK, ring=None, leg_len=34,
          headr=12, bill_len=11, bill_h=3.2, wl=0):
    """A perched songbird in profile, facing left (right when flip). Outline is drawn first as a single silhouette so
    head, body and tail merge without seams."""
    head, wing, tail = head or back, wing or back, tail or back
    k = ry / 20
    tl = f'M22 -6 L{22 + tail_len} {_f(1 - tail_w / 2)} L{22 + tail_len} {_f(1 + tail_w / 2)} L22 7Z'
    hx, hy = -27, -16
    legs = (L(-8, 14, -9, leg_len, INK, 2.2) + L(4, 15, 4, leg_len, INK, 2.2)
            + P(f"M-16 {leg_len} L-6 {leg_len} M-3 {leg_len} L7 {leg_len}", stroke=INK, sw=2.2))
    outline = G(P(tl, INK, INK, 3) + E(0, 0, 30, ry, INK, INK, 3), rot=rot) + C(hx, hy, headr, INK, INK, 3)
    wingp = P(f"M-14 {_f(-9 * k)} C2 {_f(-16 * k)} {24 + wl * .6} {_f(-10 * k)} {38 + wl} {_f(2 * k)} "
              f"C22 {_f(7 * k)} 2 {_f(5 * k)} -14 {_f(-9 * k)}Z", wing, INK, 1)
    fills = (P(tl, tail) + E(0, 0, 30, ry, back) + E(-6, .5 * ry, 19, .46 * ry, belly) + wingp + body_extra)
    beak = P(f"M{hx - headr + 2} {_f(hy - bill_h)} L{hx - headr - bill_len} {hy + 1} L{hx - headr + 2} {_f(hy + bill_h)}Z", bill)
    eyes = (C(hx - 4, hy - 2, 3.6, ring) if ring else "") + C(hx - 4, hy - 2, 2.1, eye)
    bird = legs + outline + G(fills, rot=rot) + C(hx, hy, headr, head) + over + beak + eyes
    return G(bird, tx, ty, s, sx=-s if flip else s)


def vbird(back, belly, head=None, tail=None, bill=INK, wing=None, over="", extra_body="", tx=0, ty=0, s=1.0,
          down=False, eye=INK, ring=None, bill_pts=(1, -30, -18, -27, 1, -23), ry=21):
    """A bird clinging to a vertical trunk that lies on its left (x < 0); head up, or head down when `down`."""
    head, tail, wing = head or back, tail or back, wing or back
    tl = "M8 17 L-1 48 L6 50 L20 19Z"
    outline = P(tl, INK, INK, 3) + G(E(0, 0, 11, ry, INK, INK, 3), 13, 2, rot=-8) + C(8, -25, 9.5, INK, INK, 3)
    body = G(E(0, 0, 11, ry, back) + E(-4, 2, 6, ry - 5, belly)
             + P("M-1 -14 C9 -10 11 6 3 20 C10 14 12 -6 -1 -14Z", wing, INK, 1) + extra_body, 13, 2, rot=-8)
    feet = L(5, 2, -3, 0, INK, 2) + L(7, 12, -1, 11, INK, 2)
    x1, y1, x2, y2, x3, y3 = bill_pts
    beak = P(f"M{x1} {y1} L{x2} {y2} L{x3} {y3}Z", bill)
    eyes = (C(5, -27, 3.2, ring) if ring else "") + C(5, -27, 1.9, eye)
    bird = feet + outline + P(tl, tail) + body + C(8, -25, 9.5, head) + over + beak + eyes
    return G(bird, tx, ty, s, sx=s, sy=-s if down else s)


def _bough(y=99, x1=8, x2=232, w=5):
    return (P(f"M{x1} {y + 2} Q{(x1 + x2) // 2} {y - 4} {x2} {y}", stroke=BARK, sw=w)
            + P(f"M{x2 - 40} {y - 2} l10 -12 M{x1 + 50} {y} l-8 -10", stroke=BARK, sw=2.5))


def _notes(x, y):
    return (C(x, y, 3, INK) + P(f"M{x + 3} {y} V{y - 13} q6 0 6 6", stroke=INK, sw=1.6)
            + C(x + 14, y + 9, 3, INK) + P(f"M{x + 17} {y + 9} V{y - 4} q6 0 6 6", stroke=INK, sw=1.6))


def _robin():
    olive = "#7d6a4a"
    bib = P("M-38 -17 C-39 -3 -28 7 -14 10 C-7 2 -11 -12 -19 -22 C-26 -27 -35 -25 -38 -17Z", ACC, LEAF, 3)
    return _svg(_bough(100) + perch(olive, WHITE, over=bib, tail_len=36, rot=18, tx=122, ty=51, s=1.45)
                + _notes(24, 44))


def _dipper():
    dark = "#5b4636"
    waves = "".join(P(f"M{x} {y} q8 -4 16 0 t16 0", stroke=WHITE, sw=1.6) for x, y in ((6, 108), (150, 106), (184, 113), (30, 115)))
    return _svg(P("M0 98 H240 V120 H0Z", WATER) + waves + E(118, 99, 66, 13, PALE, INK, 1.8)
                + perch(dark, dark, over=E(-17, -1, 11, 12, WHITE), rot=14, tail_len=22, tail_w=10, tx=120, ty=45,
                        s=1.3, leg_len=33))


def _wagtail():
    over = E(-21, -3, 8, 9, INK) + P("M-37 -21 Q-30 -26 -21 -22", stroke=WHITE, sw=2)
    waves = "".join(P(f"M{x} {y} q8 -4 16 0 t16 0", stroke=WHITE, sw=1.6) for x, y in ((8, 108), (150, 107), (184, 114)))
    return _svg(P("M0 98 H240 V120 H0Z", WATER) + waves + E(96, 92, 50, 10, PALE, INK, 1.8)
                + perch(LEAF, YEL, wing=INK, tail=INK, ry=14, rot=9, tail_len=96, tail_w=4, headr=10,
                        over=over, body_extra=E(22, 4, 9, 5, YEL), tx=70, ty=44, s=1.25, leg_len=30))


def _great_tit():
    cheek = E(-29, -12, 8.5, 6.5, WHITE)
    stripe = P("M-22 13 C-10 19 6 18 18 11", stroke=INK, sw=3.2)
    bar = P("M-2 -9 C6 -12 14 -10 22 -4", stroke=WHITE, sw=2)
    bird = perch(LEAF, YEL, head=INK, wing=WATER, tail=INK, over=cheek, body_extra=stripe + bar, tail_len=40,
                 tx=118, ty=50, s=1.45)
    snow = "".join(C(x, y, 1.8, PALE) for x, y in ((40, 20), (60, 60), (200, 30), (214, 70), (28, 80), (190, 14)))
    return _svg(snow + _bough(99) + bird)


def _blue_tit_nuthatch():
    trunk = (P("M150 0 H178 V120 H150Z", BARK) + P("M158 0 C156 40 160 80 157 120 M168 0 C170 40 166 80 169 120", stroke=INK, sw=1.2)
             + P("M150 0 V120 M178 0 V120", stroke=INK, sw=1.6))
    twig = P("M150 76 C120 72 80 76 24 70", stroke=BARK, sw=4.5)
    cap = P("M-39 -16 A12 12 0 0 1 -15 -16Z", WATER)
    tit_over = cap + P("M-38 -16 L-20 -16 M-31 -16 L-17 -9", stroke=INK, sw=2)
    tit = perch(LEAF, YEL, head=WHITE, wing=WATER, tail=WATER, over=tit_over, tail_len=30, tx=86, ty=42, s=.88,
                flip=True, leg_len=33)
    nut_over = P("M-2 -27 L17 -25", stroke=INK, sw=3.4) + E(5, -19, 6, 3.5, PALE)
    nut = vbird(WATER, PALE, tail=INK, over=nut_over, extra_body=E(2, 15, 6, 4, ACC), tx=178, ty=66, s=1.25, down=True)
    return _svg(twig + tit + trunk + nut)


def _jay():
    ocre = "#c9987a"
    patch = P("M-2 -11 C8 -15 20 -9 25 -2 L8 -1Z", WATER) + "".join(P(f"M{x} -12 l1.6 8", stroke=INK, sw=1.3) for x in (3, 8, 13, 18))
    over = (P("M-34 -12 C-32 -6 -29 -3 -25 -2", stroke=INK, sw=4) + P("M-31 -27 l2 5 M-26 -28 l2 5 M-21 -27 l2 4", stroke=INK, sw=1.1))
    bird = perch(ocre, ocre, wing=INK, tail=INK, ring=WHITE, over=over, body_extra=patch + E(25, -5, 6, 5, WHITE),
                 tail_len=40, tx=134, ty=48, s=1.3)
    acorn = (P("M12 70 C28 70 36 76 46 82", stroke=BARK, sw=3.5) + P("M40 78 L40 86", stroke=BARK, sw=2)
             + P("M31 90 C30 106 50 106 49 90Z", BARK, INK, 1.4) + P("M28 90 C30 80 50 80 52 90Z", PALE, INK, 1.4)
             + P("M32 84 l4 5 M38 83 l4 6 M44 84 l3 5", stroke=INK, sw=.9))
    return _svg(_bough(99, 66, 220) + acorn + bird)


def _brambling():
    orange = "#d98a3c"
    patch = E(-14, 2, 17, 12, orange) + P("M-2 -9 C6 -12 14 -10 22 -4", stroke=WHITE, sw=2.2)
    perched = perch(INK, WHITE, wing=INK, tail=INK, body_extra=patch, tail_len=34, tx=96, ty=50, s=1.4, ring=None,
                    over=P("M-37 -12 C-34 -6 -30 -4 -25 -3", stroke=orange, sw=1))
    fl = (P("M-4 -4 C-20 -16 -40 -12 -54 -2 C-38 0 -20 6 -4 6Z", INK) + P("M4 -4 C20 -16 40 -12 54 -2 C38 0 20 6 4 6Z", INK)
          + P("M-4 10 L-7 30 L0 25 L7 30 L4 10Z", INK) + E(0, 0, 6, 11, INK) + E(0, 9, 5, 4, WHITE) + E(0, -13, 4.5, 4.5, INK))
    flock = G(fl, 192, 36, .72) + G(fl, 208, 86, .5)
    return _svg(_bough(99, 8, 170) + perched + flock)


def _redwing():
    olive = "#7a6548"
    streaks = "".join(P(f"M{x} {y} l1 5", stroke=INK, sw=1.5) for x, y in
                      ((-24, 5), (-18, 8), (-12, 10), (-6, 12), (0, 12), (-21, 11), (-15, 13), (-9, 15), (-3, 16), (4, 13)))
    flank = E(8, 8, 10, 6, ACC)
    over = P("M-40 -20 C-33 -25 -24 -23 -15 -18", stroke=WHITE, sw=2.6) + P("M-36 -9 C-33 -5 -28 -4 -24 -5", stroke=INK, sw=1.3)
    return _svg(_bough(99) + perch(olive, WHITE, wing=olive, over=over, body_extra=streaks + flank,
                                   tail_len=38, ry=21, tx=114, ty=48, s=1.5))


def _cuckoo():
    grey = LEAF
    bars = "".join(P(f"M{x} {y} l6 2", stroke=INK, sw=1.4) for x, y in
                   ((-24, 4), (-20, 8), (-16, 12), (-10, 14), (-4, 16), (2, 15), (-14, 8), (-8, 10), (-2, 11), (4, 10), (10, 8)))
    dots = "".join(C(x, 1, 1.7, WHITE) for x in (38, 48, 58, 68, 78))
    over = P("M-37 -13 C-34 -7 -30 -5 -26 -6", stroke=LEAF, sw=1)
    bird = perch(grey, WHITE, wing=grey, tail=INK, ring=YEL, rot=7, ry=17, tail_len=76, tail_w=7, wl=16,
                 body_extra=bars + dots, over=over, tx=72, ty=46, s=1.35, headr=11, leg_len=30)
    return _svg(_bough(92, 8, 200) + bird + _notes(190, 30))


def _crane_one(x, y, s, up):
    wing = P("M-8 -3 C-6 -22 4 -36 18 -44 C24 -40 32 -36 40 -34 L32 -29 L40 -26 L30 -22 L36 -16 L22 -13 C18 -9 14 -6 12 -3Z", LEAF, INK, 1.3)
    tip = P("M18 -44 C24 -40 32 -36 40 -34 L32 -29 L40 -26 L30 -22 L34 -18 L26 -22 C22 -30 20 -38 18 -44Z", INK)
    w = G(wing + tip, sy=1 if up else -1, sx=1)
    body = (P("M-12 -1 C-22 -2 -30 -4 -36 -4", stroke=INK, sw=2.8) + C(-37.5, -4, 2.8, INK) + L(-40, -4, -49, -3, INK, 1.8)
            + L(13, 1, 42, 4, INK, 1.5) + L(12, 2, 40, 7, INK, 1.5) + E(0, 0, 16, 6, LEAF, INK, 1.3) + E(-9, -2, 4, 2.5, WHITE))
    return G(body + w, x, y, s)


def _cranes():
    spots = ((70, 58, 1), (124, 42, 1), (178, 26, 0), (124, 76, 0), (178, 94, 1))
    return _svg("".join(_crane_one(x, y, .62, bool(u)) for x, y, u in spots)
                + P("M14 14 q6 -5 12 0 M30 104 q6 -5 12 0 M214 60 q6 -5 12 0", stroke=LEAF, sw=1.5))


def _woodpecker():
    trunk = (P("M80 0 H124 V120 H80Z", BARK) + P("M90 0 C87 40 93 80 89 120 M108 0 C111 40 105 80 109 120", stroke=INK, sw=1.2)
             + P("M80 0 V120 M124 0 V120", stroke=INK, sw=1.6) + E(100, 100, 3, 6, INK))
    over = E(10, -22, 6.5, 5, WHITE) + P("M2 -27 L13 -21", stroke=INK, sw=2.2) + P("M13 -31 C17 -29 18 -24 16 -20 L11 -22Z", ACC)
    wingx = E(2, -6, 7.5, 9, WHITE) + P("M-1 -2 l5 0 M-1 4 l5 0 M-1 10 l5 0", stroke=INK, sw=1.8)
    bird = vbird(INK, WHITE, tail=INK, over=over, extra_body=wingx + E(0, 17, 6.5, 4.5, ACC), tx=124, ty=60, s=1.17,
                 bill_pts=(1, -31, -22, -27, 1, -22))
    taps = P("M168 36 q8 4 0 10 M176 32 q12 8 0 18 M184 28 q16 12 0 26", stroke=LEAF, sw=1.8)
    return _svg(trunk + taps + bird)


def _swallow():
    far = P("M100 58 C112 76 134 92 168 100 C150 88 140 78 128 62Z", LEAF, INK, 1)
    tail = P("M154 58 L230 40 L198 62 L226 84 L154 66Z", INK)
    body = P("M50 60 C58 50 80 48 108 54 C130 58 150 60 160 62 C150 66 120 72 96 72 C74 72 56 68 50 60Z", PALE, INK, 1.8)
    back = P("M54 58 C70 50 96 50 112 55 C140 58 150 60 160 62 C130 56 100 60 70 60Z", INK)
    face = P("M50 60 C54 55 62 53 68 55 C68 62 62 66 56 66Z", ACC) + P("M68 56 C70 62 70 66 66 68", stroke=INK, sw=3)
    wing = P("M96 54 C104 36 130 20 180 8 C160 24 146 40 132 58Z", INK)
    beak = P("M49 60 L42 61 L50 63Z", INK)
    return _svg(far + tail + body + back + face + wing + beak + C(60, 59, 1.6, WHITE)
                + P("M16 100 q8 -5 16 0 M196 104 q8 -5 16 0", stroke=LEAF, sw=1.5))


def _swift():
    wl = P("M116 46 C92 40 56 44 14 76 C58 62 92 62 116 64Z", INK)
    wr = P("M124 46 C148 40 184 44 226 76 C182 62 148 62 124 64Z", INK)
    body = E(120, 62, 7, 32, INK)
    tail = P("M116 90 L106 110 L120 98 L134 110 L124 90Z", INK)
    head = C(120, 28, 5.5, INK)
    throat = E(120, 34, 3, 3.2, LEAF)
    return _svg(wl + wr + body + tail + head + throat + P("M30 20 q8 -5 16 0 M196 22 q8 -5 16 0", stroke=LEAF, sw=1.5))


# ---------------------------------------------------------------------------------------------------- leaves

def _outline(L_, W, und=1.3, nund=7, pw=.75):
    left, right = [], []
    N = 44
    for i in range(N + 1):
        t = i / N
        w = W * math.sin(math.pi * t ** pw) + und * math.sin(t * 2 * math.pi * nund) * math.sin(math.pi * t)
        y = -L_ * t
        left.append((-w, y))
        right.append((w, y))
    return left, right


def _beech_leaf(fill=LEAF, hairs=True, vein=INK, Lh=80, W=34):
    left, right = _outline(Lh, W)
    pts = left + right[::-1][1:]
    d = "M" + " L".join(f"{_f(x)} {_f(y)}" for x, y in pts) + "Z"
    out = P(d, fill, INK, 1.6)
    out += P(f"M0 0 L0 {-Lh}", stroke=vein, sw=1.4)
    for k in range(1, 9):
        y0 = -Lh * k / 9.5
        w = W * math.sin(math.pi * (-y0 / Lh) ** .75) * .8
        out += P(f"M0 {_f(y0)} L{_f(-w)} {_f(y0 - Lh * .09)} M0 {_f(y0)} L{_f(w)} {_f(y0 - Lh * .09)}", stroke=vein, sw=.9)
    if hairs:
        h = ""
        for i in range(3, 42, 2):
            for side in (left, right):
                x, y = side[i]
                sgn = -1 if x < 0 else 1
                h += f"M{_f(x)} {_f(y)} l{_f(sgn * 3.2)} {_f(-1.3)}"
        out += P(h, stroke=INK, sw=.8)
    out += P("M0 0 L0 7", stroke=BARK, sw=2.4)
    return out


def _oak_leaf(fill=LEAF, Lh=80, vein=INK, petiole=3):
    k = Lh / 80
    ys = [-7 * k, -19 * k, -31 * k, -43 * k, -55 * k, -67 * k, -Lh]
    hs = [3, 8, 7, 8, 7, 6, 0]
    ctrl = [26, 54, 62, 56, 46, 28, 0]
    segs, py = [], 0
    for y, h, c in zip(ys, hs, ctrl):
        segs.append((c, (py + y) / 2, h, y))
        py = y
    d = "M0 0 " + "".join(f"Q{_f(-c)} {_f(cy)} {_f(-h)} {_f(y)} " for c, cy, h, y in segs) + f"L0 {_f(-Lh)} "
    nxt = [(h, y) for c, cy, h, y in segs][::-1][1:] + [(0, 0)]
    prev = -Lh
    for (c, cy, h, y), (hn, yn) in zip(reversed(segs), nxt):
        d += f"Q{_f(c)} {_f((prev + yn) / 2)} {_f(hn)} {_f(yn)} "
        prev = yn
    out = P(d + "Z", fill, INK, 1.6) + P(f"M0 0 L0 {_f(-Lh + 4)}", stroke=vein, sw=1.4)
    for i in range(1, 6):
        reach = .8 * (hs[i - 1] + ctrl[i]) / 2
        out += P(f"M0 {_f(ys[i - 1])} L{_f(-reach)} {_f((ys[i - 1] + ys[i]) / 2)} M0 {_f(ys[i - 1])} L{_f(reach)} {_f((ys[i - 1] + ys[i]) / 2)}", stroke=vein, sw=.9)
    return out + P(f"M0 0 L0 {petiole}", stroke=BARK, sw=2.4)


def _beech_leaf_out():
    twig = P("M16 112 L128 96", stroke=BARK, sw=4.5) + P("M56 103 C52 92 56 80 63 68 C65 82 65 96 63 102Z", BARK, INK, 1.2)
    young = G(_beech_leaf("#a6c48f", Lh=84, W=33), 134, 98, 1, rot=8)
    lens = (C(206, 34, 20, WHITE, INK, 1.5) + P("M190 42 Q206 32 222 42", stroke=INK, sw=1.8)
            + "".join(P(f"M{x} {_f(40 - 9 * math.sin((x - 190) / 32 * math.pi) * 0 - 2 * math.sin((x - 190) / 32 * math.pi))} l2 -7", stroke=INK, sw=1) for x in range(194, 221, 5))
            + L(190, 52, 168, 74, INK, 1))
    small_oak = G(_oak_leaf(Lh=80), 214, 112, .38)
    return _svg(twig + young + lens + small_oak)


def _oak_leaf_out():
    twig = P("M6 14 C40 20 80 18 112 26", stroke=BARK, sw=4.5)
    peduncle = (P("M52 20 C50 36 52 48 56 56", stroke=BARK, sw=2) + P("M56 56 C46 56 44 76 56 82 C68 76 66 56 56 56Z", BARK, INK, 1.2)
                + P("M44 58 C46 48 66 48 68 58Z", PALE, INK, 1.2) + P("M48 54 l4 4 M54 52 l4 5 M60 52 l4 5", stroke=INK, sw=.8))
    oak = G(_oak_leaf(Lh=90, petiole=2), 150, 110, 1)
    beech = G(_beech_leaf(Lh=80, hairs=False), 214, 104, .36)
    return _svg(twig + peduncle + oak + beech)


def _maple(fill, vein=INK):
    pts = [(0, -6), (-10, -12), (-38, -22), (-16, -30), (-42, -56), (-14, -54), (0, -86), (14, -54), (42, -56),
           (16, -30), (38, -22), (10, -12)]
    out = PG(pts, fill, INK, 1.5) + P("M0 0 L0 -84 M0 -10 L-34 -24 M0 -10 L34 -24 M0 -30 L-38 -54 M0 -30 L38 -54", stroke=vein, sw=1)
    return out + P("M0 0 L0 -6", stroke=BARK, sw=2.4)


def _autumn_colours():
    orange = "#d98a3c"
    beech = G(_beech_leaf(orange, hairs=False, Lh=74, W=31), 44, 108, 1, rot=-10)
    oak_body = _oak_leaf(YEL, Lh=76)
    oak = G(oak_body + P("M0 -2 L0 -50 M0 -14 L-14 -20 M0 -14 L14 -20 M0 -28 L-16 -34 M0 -28 L16 -34", stroke=LEAF, sw=4), 120, 108, 1)
    maple = G(_maple(ACC), 194, 108, .95, rot=8)
    return _svg(beech + oak + maple + P("M8 114 H232", stroke=INK, sw=1, x=' stroke-dasharray="5 6"'))


# ---------------------------------------------------------------------------------------------------- plants

def _catkin(x, y, h, rot=0):
    body = P(f"M-6 0 C-8 {h * .4} -7 {h * .85} 0 {h} C7 {h * .85} 8 {h * .4} 6 0Z", YEL, INK, 1.3)
    seg = "".join(P(f"M{-7 + abs(i - 5) * .1:.1f} {_f(i * h / 10)} Q0 {_f(i * h / 10 + 3)} 7 {_f(i * h / 10)}", stroke=INK, sw=.9)
                  for i in range(1, 10))
    return G(P("M0 0 L0 -4", stroke=BARK, sw=2) + body + seg, x, y, 1, rot=rot)


def _hazel():
    twig = P("M6 24 C60 18 150 22 232 36", stroke=BARK, sw=5)
    cats = _catkin(40, 24, 62, 4) + _catkin(84, 22, 70, -3) + _catkin(128, 23, 58, 5) + _catkin(168, 26, 64, -4)
    bud = P("M194 34 C196 52 212 56 214 40 C214 32 202 30 194 34Z", BARK, INK, 1.4)
    red = "".join(P(f"M{x} 36 l{dx} {dy}", stroke=ACC, sw=1.6) for x, dx, dy in ((200, -3, 8), (204, 0, 10), (208, 3, 9), (212, 5, 7)))
    lens = (C(206, 92, 22, WHITE, INK, 1.4) + P("M190 100 C194 88 212 86 222 98 C214 108 196 108 190 100Z", BARK, INK, 1.2)
            + "".join(P(f"M{200 + i * 4} 88 l{(i - 1.5) * 4} -14", stroke=ACC, sw=2) for i in range(4)))
    return _svg(twig + cats + bud + red + lens + P("M196 38 L206 70", stroke=INK, sw=1, x=' stroke-dasharray="3 4"'))


def _anemone_leaf(x, y, rot):
    lobe = lambda a: G(P("M0 0 C-5 -8 -6 -22 0 -32 C6 -22 5 -8 0 0Z M0 -8 L-3 -14 M0 -8 L3 -14", LEAF, INK, 1.2), rot=a)
    return G(P("M0 0 C0 -6 0 -10 0 -12", stroke=LEAF, sw=2) + G(lobe(-40) + lobe(0) + lobe(40), 0, -10, .8), x, y, 1, rot=rot)


def _anemone():
    petals = "".join(E(120 + 17 * math.cos(math.radians(a)), 38 + 17 * math.sin(math.radians(a)), 13, 6.5, WHITE, INK, 1.3, rot=a)
                     for a in [i * 360 / 7 - 90 for i in range(7)])
    stamens = "".join(C(120 + 5.5 * math.cos(math.radians(a)), 38 + 5.5 * math.sin(math.radians(a)), 1.7, YEL, INK, .6) for a in range(0, 360, 40))
    stem = P("M120 52 C119 66 121 78 120 88", stroke=LEAF, sw=3)
    return _svg(P("M0 112 Q120 104 240 112 V120 H0Z", PALE) + stem + _anemone_leaf(120, 90, 0) + _anemone_leaf(120, 88, -62)
                + _anemone_leaf(120, 88, 62) + petals + C(120, 38, 5, LEAF, INK, 1) + stamens)


def _bez(p0, p1, p2, p3, t):
    u = 1 - t
    return (u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0],
            u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1])


def _bluebell():
    p = ((84, 114), (88, 44), (128, 4), (176, 50))
    stem = P(f"M{p[0][0]} {p[0][1]} C{p[1][0]} {p[1][1]} {p[2][0]} {p[2][1]} {p[3][0]} {p[3][1]}", stroke=LEAF, sw=3)
    leaves = (P("M82 114 C50 104 28 84 18 52 C44 70 70 88 86 106Z", LEAF, INK, 1.2) + P("M86 114 C110 100 140 96 168 106 C138 106 112 112 90 116Z", LEAF, INK, 1.2))
    bells = ""
    n = 12
    for i in range(n):
        t = .30 + .70 * i / (n - 1)
        x, y = _bez(*p, t)
        sc = 1 - .45 * (i / (n - 1))
        bells += G(P("M0 0 C1 3 2 5 1 8", stroke=LEAF, sw=1.2)
                   + P("M1 8 C-6 9 -5 20 -8 24 Q0 19 8 24 C5 20 7 9 1 8Z", VIO, INK, 1.1), x, y, sc)
    return _svg(leaves + stem + bells)


def _elder_leaf(x, y, rot, s=1.0):
    leaflet = lambda a, l: G(P(f"M0 0 C-7 {-l * .4} -7 {-l * .8} 0 {-l} C7 {-l * .8} 7 {-l * .4} 0 0Z", LEAF, INK, 1.1), rot=a)
    body = "".join(leaflet(a, l) for a, l in ((-62, 20), (62, 20), (-30, 26), (30, 26), (0, 30)))
    return G(body + P("M0 0 L0 -18", stroke=INK, sw=.9), x, y, s, rot=rot)


def _elder_flowering():
    flowers = ""
    for i in range(18):
        a = math.pi * (i / 17)  # across the flat top
        x = 120 - 56 * math.cos(a)
        y = 44 - 14 * math.sin(a) * .0 - 12 * math.sin(a)
        flowers += P(f"M120 70 Q{_f((120 + x) / 2)} {_f(52)} {_f(x)} {_f(y + 6)}", stroke=LEAF, sw=1.3)
        for dx, dy in ((0, 0), (-6, 3), (6, 3), (0, 6)):
            fx, fy = x + dx, y + dy
            flowers += "".join(C(fx + 3 * math.cos(b), fy + 3 * math.sin(b), 2.2, CREAM, INK, .7) for b in (0, 1.26, 2.51, 3.77, 5.03))
            flowers += C(fx, fy, 1.1, YEL)
    cut = E(206, 98, 11, 6.5, BARK, INK, 1.2, rot=-22) + E(206, 98, 5, 3, CREAM, None, 1, rot=-22) + P("M196 104 L160 112", stroke=BARK, sw=5)
    return _svg(P("M120 70 L120 100", stroke=BARK, sw=4) + _elder_leaf(120, 100, -58, 1.15) + _elder_leaf(120, 100, 58, 1.15)
                + flowers + cut)


CREAM = "#f1e6bf"


def _elder_berries():
    stalks = berries = ""
    cx, cy = 150, 24
    for i in range(13):
        a = math.radians(14 + i * (152 / 12))
        r = 36 + (i % 3) * 8
        x, y = cx + r * math.cos(a), cy + r * math.sin(a) * 1.5 + 8
        stalks += P(f"M{cx} {cy} Q{_f((cx + x) / 2)} {_f(cy + 4)} {_f(x)} {_f(y - 4)}", stroke=ACC, sw=1.6)
        for dx, dy in ((0, 0), (-7, 6), (7, 6), (0, 8), (-3, -3), (4, -2)):
            berries += C(x + dx, y + dy, 4.6, INK) + C(x + dx - 1.4, y + dy - 1.6, 1, WHITE)
    leaf = _elder_leaf(60, 56, -75, 1.2)
    twig = P("M150 0 L150 24", stroke=ACC, sw=3) + P("M150 20 C130 14 100 20 80 40", stroke=BARK, sw=3)
    return _svg(twig + leaf + stalks + berries)


def _ivy_leaf(x, y, rot, s=1.0):
    return G(P("M0 0 C-22 -4 -26 -26 0 -42 C26 -26 22 -4 0 0Z", LEAF, INK, 1.3)
             + P("M0 0 L0 -38 M0 -10 L-11 -17 M0 -10 L11 -17 M0 -22 L-9 -28 M0 -22 L9 -28", stroke=INK, sw=.9), x, y, s, rot=rot)


def _hoverfly(x, y, s=1.0, rot=0):
    wings = P("M0 -2 C-14 -18 -34 -16 -30 -4 C-24 2 -8 2 0 -2Z", PALE, INK, 1) + P("M0 -2 C8 -22 26 -26 28 -14 C26 -6 10 -2 0 -2Z", PALE, INK, 1)
    abd = (E(14, 3, 14, 6, YEL, INK, 1.2) + P("M8 -2 V8 M15 -3 V9 M22 -2 V8", stroke=INK, sw=2.4))
    return G(wings + abd + E(-4, 0, 7, 6, INK) + C(-14, -1, 6, ACC, INK, 1) + C(-12, 4, 1.4, INK), x, y, s, rot=rot)


def _ivy_bloom():
    cx, cy, R = 118, 44, 28
    rays = flw = ""
    for i in range(16):
        a = i * 2 * math.pi / 16
        x, y = cx + R * math.cos(a), cy + R * math.sin(a)
        rays += L(cx, cy + 4, x, y, LEAF, 1.3)
        flw += C(x, y, 4.6, "#c3c46a", INK, .9) + "".join(C(x + 3 * math.cos(b), y + 3 * math.sin(b), 1, YEL) for b in (0.5, 2.6, 4.7))
    flw += C(cx, cy, 6, "#c3c46a", INK, .9)
    stem = P("M118 74 C116 90 100 100 70 112", stroke=BARK, sw=4)
    return _svg(stem + _ivy_leaf(100, 100, -52, 1.2) + _ivy_leaf(128, 88, 55, 1.1) + rays + flw + _hoverfly(182, 40, 1.0, 8)
                + P("M196 50 q-8 8 -20 8", stroke=INK, sw=1, x=' stroke-dasharray="3 4"'))


def _bee_colletes(x, y, s=1.0, rot=0):
    wings = (P("M-4 -6 C-10 -28 -34 -32 -40 -22 C-38 -10 -16 -6 -4 -6Z", PALE, INK, 1) + P("M-4 -6 C-2 -26 -26 -40 -34 -34", "none", INK, .8)
             + P("M4 -6 C8 -28 30 -34 36 -24 C34 -12 14 -6 4 -6Z", PALE, INK, 1) + P("M-2 -2 C-14 -8 -30 -2 -32 6 C-24 10 -8 4 -2 -2Z", PALE, INK, 1)
             + P("M2 -2 C14 -8 28 -2 30 6 C22 10 8 4 2 -2Z", PALE, INK, 1))
    abd = E(0, 26, 11, 17, INK, INK, 1.2) + "".join(P(f"M-10 {yy} Q0 {yy + 4} 10 {yy}", stroke=PALE, sw=3) for yy in (18, 26, 34))
    thorax = E(0, 0, 10.5, 9, BARK, INK, 1.2) + "".join(P(f"M{xx} -5 l1 8", stroke=BARK, sw=1) for xx in (-6, -2, 2, 6))
    return G(wings + abd + thorax + C(0, -12, 6.5, INK) + P("M-3 -16 L-9 -26 M3 -16 L9 -26", stroke=INK, sw=1.4), x, y, s, rot=rot)


def _ivy_hoverflies():
    dome = P("M20 120 C30 90 90 78 120 78 C150 78 210 90 220 120Z", "#c3c46a", INK, 1.3) + "".join(
        C(x, y, 4, YEL, INK, .8) for x, y in ((50, 104), (72, 96), (96, 92), (122, 90), (146, 92), (170, 98), (194, 106), (84, 106), (136, 104)))
    fly = _hoverfly(78, 56, 1.8, -12)
    bee = _bee_colletes(172, 54, 1.05, 30)
    marks = P("M80 100 L80 108", stroke=INK, sw=0)
    return _svg(dome + fly + bee)


def _beech_mast():
    nutc = "#b06a38"
    outer = "M116 98 C80 96 48 70 54 26 C80 38 108 62 120 92Z"
    inner = "M114 94 C86 90 62 70 60 40 C84 52 104 68 116 90Z"
    valve = P(outer, BARK, INK, 1.6) + P(inner, PALE)
    spines = ""
    for i in range(3, 20):
        t = i / 21
        x, y = _bez((116, 98), (80, 96), (48, 70), (54, 26), t)
        x2, y2 = _bez((116, 98), (80, 96), (48, 70), (54, 26), t + .02)
        dx, dy = x2 - x, y2 - y
        n = math.hypot(dx, dy)
        spines += L(x, y, x + 6 * dy / n, y - 6 * dx / n, INK, 1.5)
    nut = lambda x, rot: G(PG([(-13, 0), (0, -44), (13, 0)], nutc, INK, 1.6) + P("M0 -44 L0 -2", stroke=INK, sw=1.1) + P("M-13 0 Q0 7 13 0", stroke=INK, sw=1.5), x, 94, 1, rot=rot)
    half = valve + spines
    return _svg(P("M120 120 L120 100", stroke=BARK, sw=4.5) + E(120, 98, 17, 8, BARK, INK, 1.4) + half
                + G(half, 240, 0, 1, sx=-1) + nut(108, -8) + nut(132, 8)
                + G(PG([(-9, 0), (0, -28), (9, 0)], nutc, INK, 1.3) + P("M0 -28 L0 -2", stroke=INK, sw=.9), 220, 112, .8, rot=62))


# ---------------------------------------------------------------------------------------------------- insects

def _brimstone():
    def butterfly(x, y, s, col, rot=0):
        wing = P("M0 0 C-30 -20 -34 -62 -4 -96 C0 -92 6 -88 10 -86 C32 -62 26 -28 2 0Z", col, INK, 1.7)
        hind = P("M0 0 C-14 8 -18 20 -12 30 C4 20 8 8 2 0Z", col, INK, 1.5)
        veins = P("M0 0 L-4 -92 M0 -10 L-16 -34 M2 -14 L14 -40 M-2 -34 L-20 -60 M2 -40 L18 -66", stroke=INK, sw=.9)
        return G(hind + wing + veins + C(-8, -52, 2.4, ACC) + E(0, 6, 3, 9, INK) + C(0, -4, 3, INK)
                 + P("M-1 -6 C-4 -18 -4 -28 -8 -36 M1 -6 C6 -18 10 -26 16 -30", stroke=INK, sw=1.2) + C(-8, -36, 1.6, INK) + C(16, -30, 1.6, INK), x, y, s, rot=rot)
    twig = P("M6 108 C60 100 120 104 168 98 C196 94 220 90 236 80", stroke=BARK, sw=4.5)
    return _svg(twig + butterfly(100, 88, .88, YEL, 8) + butterfly(184, 94, .5, PALE, -6))


def _peacock():
    def half():
        fore = P("M120 60 C102 30 62 8 30 18 C22 36 34 54 52 60 C76 64 100 62 120 62Z", ACC, INK, 1.6)
        hind = P("M120 62 C100 68 60 72 42 86 C48 106 84 112 112 92 C118 82 120 72 120 62Z", ACC, INK, 1.6)
        edge = (P("M30 18 C22 36 34 54 52 60", stroke=INK, sw=4) + P("M42 86 C48 106 84 112 112 92", stroke=INK, sw=4))
        eye = lambda x, y, r: C(x, y, r, INK) + C(x, y, r * .78, YEL) + C(x, y, r * .56, WATER) + C(x, y, r * .26, INK)
        return fore + hind + edge + eye(56, 36, 12) + eye(82, 88, 11)
    body = E(120, 62, 4.5, 24, INK) + C(120, 34, 4.5, INK) + P("M118 32 C112 22 104 16 98 14 M122 32 C128 22 136 16 142 14", stroke=INK, sw=1.4)
    return _svg(half() + G(half(), 240, 0, 1, sx=-1) + body)


def _orange_tip():
    fore = P("M120 60 C102 36 66 16 36 22 C28 34 32 52 48 60 C70 64 100 62 120 62Z", WHITE, INK, 1.6)
    patch = P("M38 24 C54 20 68 24 76 34 C72 48 60 58 48 60 C36 54 28 40 34 28Z", "#e8892c") + P("M36 22 C28 34 32 52 48 60", stroke=INK, sw=4)
    hind = P("M120 62 C100 66 60 70 46 80 C50 98 84 104 112 90 C118 80 120 72 120 62Z", WHITE, INK, 1.6)
    spot = P("M40 26 C34 32 32 44 40 54", "none", INK, 0)
    left = hind + fore + patch + P("M36 22 C28 34 32 52 48 60 C70 64 100 62 120 62", stroke=INK, sw=1.6) + C(58, 42, 2, INK)
    body = E(120, 60, 4, 22, INK) + C(120, 36, 4, INK) + P("M118 34 C112 24 104 20 100 18 M122 34 C128 24 136 20 140 18", stroke=INK, sw=1.4)
    # closed wing seen from below: green marbling on white
    wing = P("M0 0 C-26 -14 -30 -50 -6 -78 C16 -60 28 -28 2 0Z", WHITE, INK, 1.5)
    marb = "".join(E(x, y, 5, 3, LEAF, None, 0, rot=r) for x, y, r in ((-6, -14, 20), (4, -26, -20), (-10, -36, 30), (2, -46, 0), (-8, -56, -30), (-2, -66, 10), (6, -10, 0)))
    tipo = P("M-6 -78 C-12 -70 -10 -62 -6 -58", "#e8892c", None, 0)
    closed = G(wing + marb + P("M-4 -76 C-10 -66 -8 -62 -4 -58 C0 -64 0 -70 -4 -76Z", "#e8892c") + E(0, 5, 3, 8, INK), 190, 104, .95, rot=8)
    return _svg(G(left + G(left, 240, 0, 1, sx=-1) + body, -20, 6, .9) + closed)


def _bumblebee():
    wings = (P("M92 52 C80 18 120 4 152 20 C146 34 120 50 96 56Z", PALE, INK, 1.3) + P("M96 56 C112 56 134 52 150 36", stroke=INK, sw=.9)
             + P("M104 54 C108 30 140 20 160 34 C150 46 126 56 108 58Z", PALE, INK, 1.2))
    abd = E(156, 72, 44, 28, INK, None, 0, rot=14)
    bands = E(138, 64, 13, 24, YEL, None, 0, rot=14) + E(190, 79, 9, 14, WHITE, None, 0, rot=14) + E(156, 72, 44, 28, None, INK, 1.5, rot=14)
    body = E(116, 70, 34, 28, YEL, INK, 1.4) + P("M108 44 C116 70 112 92 104 98", stroke=INK, sw=14)
    fuzz = "".join(P(f"M{x} {y} l{dx} {dy}", stroke=INK, sw=1) for x, y, dx, dy in ((84, 56, -5, -3), (90, 46, -4, -5), (84, 80, -6, 1), (92, 92, -4, 5), (120, 42, 1, -5), (130, 98, 1, 5), (110, 98, -1, 5)))
    head = E(66, 66, 17, 15, INK, INK, 1.4) + E(58, 60, 4, 6, PALE, None, 0, rot=20) + P("M52 54 L36 36 M58 52 L50 34", stroke=INK, sw=1.8) + P("M52 76 L38 84", stroke=INK, sw=3)
    legs = P("M104 92 L98 108 L90 112 M120 94 L120 110 L114 114 M138 90 L144 106 L152 108", stroke=INK, sw=2.2)
    grass = P("M6 118 C10 104 14 100 18 98 M20 118 C24 108 28 104 32 102 M210 118 C214 106 218 102 222 100", stroke=LEAF, sw=2.5)
    return _svg(grass + legs + abd + bands + wings + body + fuzz + head)


def _demoiselle():
    leaf = P("M0 84 C30 66 110 66 150 80 C110 100 30 102 0 84Z", LEAF, INK, 1.5) + P("M6 84 C50 80 100 80 142 80", stroke=INK, sw=1.2)
    water = P("M0 104 H240 V120 H0Z", WATER) + P("M10 112 q8 -4 16 0 t16 0 M120 114 q8 -4 16 0 t16 0 M190 110 q8 -4 16 0", stroke=WHITE, sw=1.5)
    abdomen = P("M2 0 C40 -2 76 2 118 10", stroke=WATER, sw=6) + P("M2 0 C40 -2 76 2 118 10", stroke=INK, sw=1, x=' stroke-dasharray="1 7"')
    thorax = E(0, 0, 14, 9, WATER, INK, 1.3, rot=-10)
    head = C(-24, -6, 8.5, WATER, INK, 1.3) + C(-28, -9, 3.6, INK)
    wings = P("M-4 -5 C14 -11 56 -10 90 3 C60 5 24 6 -2 2Z", "#3a3a52", INK, 1.2) + P("M0 -7 C22 -12 60 -10 88 2", stroke=LEAF, sw=1)
    legs = P("M-8 8 L-14 28 M2 8 L0 30 M10 6 L14 26", stroke=INK, sw=1.8)
    insect = G(legs + abdomen + wings + thorax + head, 62, 38, 1.25, rot=14)
    return _svg(water + leaf + insect)


# ---------------------------------------------------------------------------------------------------- other

def _lichens():
    branch = P("M0 78 C60 70 150 76 240 66 V92 C150 100 60 96 0 100Z", BARK, INK, 1.6) + P("M10 90 C60 86 120 92 190 86", stroke=INK, sw=.9)
    crust = (P("M20 72 C26 62 44 62 52 68 C60 66 70 72 66 78 C54 80 30 80 20 72Z", YEL, INK, 1.2)
             + "".join(C(x, y, 1.6, INK) for x, y in ((30, 70), (40, 67), (50, 72), (58, 72), (36, 74))) + P("M26 72 l8 3 M44 66 l4 8 M52 70 l8 4", stroke=ACC, sw=.8))
    fol = "".join(E(110 + 17 * math.cos(math.radians(a)), 64 + 9.5 * math.sin(math.radians(a)), 9, 5, "#c9cfb6", INK, 1, rot=a) for a in range(0, 360, 30))
    fol += "".join(E(110 + 7 * math.cos(math.radians(a)), 64 + 4 * math.sin(math.radians(a)), 6, 3.6, "#c9cfb6", INK, .9, rot=a) for a in range(15, 360, 40))
    fol += "".join(C(110 + r * math.cos(math.radians(a)), 64 + .55 * r * math.sin(math.radians(a)), 1.7, BARK, INK, .6) for r, a in ((0, 0), (4, 40), (4, 160), (4, 280)))
    foliose = P("M0 0", stroke=INK, sw=0)
    moss = P("M158 76 C150 40 176 22 198 26 C226 30 232 60 226 72 C200 80 176 80 158 76Z", LEAF, INK, 1.6) + "".join(
        L(x, 76 - h, x - 1, 24 + (x - 160) % 7 + 2 * ((x // 6) % 3), INK, .0) for x, h in ())
    caps = ""
    for x, y in ((170, 50), (182, 36), (194, 30), (206, 32), (216, 44), (176, 62), (200, 50), (190, 64), (214, 62)):
        caps += P(f"M{x} {y + 14} L{x} {y}", stroke=BARK, sw=1.2) + E(x, y - 3, 2.4, 3.6, ACC, INK, .8)
    return _svg(branch + crust + fol + moss + caps)


def _tracks():
    ground = P("M0 14 H240 V120 H0Z", PALE)
    hoof = lambda x, rot: G(P("M0 0 C-11 -3 -12 -22 0 -42 C12 -22 11 -3 0 0Z", BARK, INK, 1.4), x, 0, 1, rot=rot)
    roe = G(hoof(-10, 5) + hoof(10, -5), 68, 82, 1.3)
    pad = P("M-9 0 C-14 -10 -8 -16 0 -16 C8 -16 14 -10 9 0 C4 4 -4 4 -9 0Z", BARK, INK, 1.3)
    toe = lambda x, y, rot: G(E(0, 0, 4.2, 6, BARK, INK, 1.2) + PG([(-1.4, -5), (0, -10), (1.4, -5)], INK), x, y, 1, rot=rot)
    fox = G(pad + toe(-14, -20, -28) + toe(-5, -29, -6) + toe(5, -29, 6) + toe(14, -20, 28), 168, 74, 1.55)
    ruler = P("M24 98 H216 V111 H24Z", WHITE, INK, 1.3) + "".join(L(24 + i * 9.6, 98, 24 + i * 9.6, 98 + (7 if i % 5 == 0 else 4), INK, 1) for i in range(21))
    return _svg(ground + roe + fox + ruler)


PROF = "M0 60 L56 62 C78 66 90 88 100 98 L140 98 C150 88 162 66 184 62 L240 60"


def _gauge(low=False):
    post = P("M152 22 V90", stroke=BARK, sw=5) + "".join(L(149, y, 155, y, INK, 1) for y in range(28, 90, 8))
    ref = L(143, 52, 161, 52, ACC, 3.2)
    dash = P("M0 52 H143 M161 52 H240", stroke=ACC, sw=1.4, x=' stroke-dasharray="5 5"')
    return post + ref + dash


def _flood():
    water = P("M0 52 H240 V104 H0Z", WATER)
    ground = P(PROF + " V120 H0Z", PALE) + P(PROF, stroke=INK, sw=2)
    tree = lambda x: P(f"M{x} 62 V34", stroke=BARK, sw=3.5) + E(x, 26, 13, 11, LEAF, INK, 1.3) + P(f"M{x - 6} 52 l12 0", stroke=ACC, sw=2)
    wrack = (P("M24 50 l12 -3 M44 53 l14 2 M196 50 l12 -3 M210 54 l14 2 M80 51 l10 -3 M104 53 l12 2", stroke=BARK, sw=2.2)
             + C(40, 51, 1.8, ACC) + C(206, 52, 1.8, ACC))
    ripples = P("M70 64 q6 -3 12 0 t12 0 M96 76 q6 -3 12 0 t12 0 M20 56 q6 -3 12 0 M200 56 q6 -3 12 0", stroke=WHITE, sw=1.5)
    arrows = P("M100 88 h26 m-7 -4 l7 4 l-7 4", stroke=INK, sw=1.6)
    return _svg(water + ground + tree(30) + tree(212) + ripples + arrows + wrack + _gauge())


def _low_water():
    water = P("M60 90 H180 V104 H60Z", WATER)
    ground = P(PROF + " V120 H0Z", PALE) + P(PROF, stroke=INK, sw=2)
    bars = E(112, 96, 13, 4.5, PALE, INK, 1.3) + E(126, 96, 6, 3.2, PALE, INK, 1)
    pools = E(34, 72, 10, 3.4, WATER, INK, 1.1) + E(206, 70, 9, 3.2, WATER, INK, 1.1) + E(84, 70, 8, 3, WATER, INK, 1.1)
    cracks = P("M24 82 l8 -3 M44 90 l10 -2 M190 84 l10 -3 M214 92 l8 -2", stroke=INK, sw=1.1)
    drop = P("M100 56 V84 m-4 -6 l4 6 l4 -6", stroke=INK, sw=1.6)
    return _svg(water + ground + bars + pools + cracks + drop + _gauge())


def _frost():
    pts = []
    out = ""
    cx, cy, a, b, ang = 120, 62, 82, 40, -12
    ca, sa = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    def pt(t, k=1.0):
        x, y = k * a * math.cos(t), k * b * math.sin(t) * (abs(math.sin(t)) ** .45)
        return cx + x * ca - y * sa, cy + x * sa + y * ca
    leaf = P("M" + " L".join(f"{_f(pt(i * 2 * math.pi / 60)[0])} {_f(pt(i * 2 * math.pi / 60)[1])}" for i in range(60)) + "Z", LEAF, WATER, 4)
    needles = ""
    for i in range(48):
        t = i * 2 * math.pi / 48
        x0, y0 = pt(t, 1.0)
        x1, y1 = pt(t, 1.14)
        needles += f"M{_f(x0)} {_f(y0)} L{_f(x1)} {_f(y1)}"
        xm, ym = pt(t, 1.07)
        nx, ny = x1 - x0, y1 - y0
        needles += f"M{_f(xm)} {_f(ym)} l{_f(ny * .5 + nx * .4)} {_f(-nx * .5 + ny * .4)} M{_f(xm)} {_f(ym)} l{_f(-ny * .5 + nx * .4)} {_f(nx * .5 + ny * .4)}"
    stars = ""
    for x, y, r in ((96, 54, 9), (140, 70, 11), (118, 62, 7), (160, 50, 6), (84, 74, 6), (126, 44, 6)):
        stars += P("".join(f"M{x} {y} l{_f(r * math.cos(k * math.pi / 3))} {_f(r * math.sin(k * math.pi / 3))}" for k in range(6)), stroke=WHITE, sw=1.5)
        stars += P("".join(f"M{_f(x + .6 * r * math.cos(k * math.pi / 3))} {_f(y + .6 * r * math.sin(k * math.pi / 3))} l{_f(.3 * r * math.cos(k * math.pi / 3 + 1))} {_f(.3 * r * math.sin(k * math.pi / 3 + 1))}" for k in range(6)), stroke=WHITE, sw=1)
    vein = P(f"M{_f(pt(math.pi)[0])} {_f(pt(math.pi)[1])} L{_f(pt(0)[0])} {_f(pt(0)[1])}", stroke=INK, sw=1.4)
    return _svg(P(needles, stroke=WATER, sw=1.6) + leaf + vein + stars + P("M200 106 L230 112", stroke=INK, sw=0))


def _fog():
    far = P("M0 70 C30 50 60 56 90 62 C130 40 170 46 200 54 C220 56 232 60 240 62 V120 H0Z", LEAF)
    sun = C(196, 28, 12, ACC)
    fog1 = P("M0 84 C30 74 60 90 100 80 C140 70 180 88 240 76 V120 H0Z", PALE)
    left = P("M0 52 C20 44 40 50 60 68 C76 82 90 96 104 106 V120 H0Z", INK)
    right = P("M240 40 C222 40 206 50 190 70 C176 86 166 98 150 108 V120 H240Z", INK)
    trees = "".join(PG([(x - 5, y + 10), (x, y), (x + 5, y + 10)], INK) for x, y in ((12, 44), (26, 40), (40, 48), (226, 34), (212, 38), (198, 50)))
    fog2 = P("M0 100 C30 94 56 104 90 98 C130 92 160 104 200 96 C220 93 232 96 240 98 V120 H0Z", WHITE) + P("M0 100 C30 94 56 104 90 98 C130 92 160 104 200 96 C220 93 232 96 240 98", stroke=LEAF, sw=1.2)
    wisps = P("M70 84 q14 -5 28 0 t28 0 M120 92 q14 -4 28 0 t28 0 M60 108 q14 -4 28 0", stroke=LEAF, sw=1.4)
    return _svg(sun + far + fog1 + left + right + trees + wisps + fog2)


def _spipoll():
    def frame(x, inner):
        return P(f"M{x} 8 H{x + 68} V76 H{x} Z", WHITE, INK, 1.8) + inner
    flower = ("".join(E(34 + 13 * math.cos(math.radians(a)), 44 + 13 * math.sin(math.radians(a)), 9, 5, PALE, INK, 1, rot=a) for a in range(0, 360, 45))
              + C(34, 44, 6, YEL, INK, 1) + G(_hoverfly(0, 0, .4), 56, 22))
    leaf = G(_beech_leaf(LEAF, hairs=False, Lh=50, W=20), 120, 66, 1)
    plant = (P("M190 70 C188 54 192 40 190 28", stroke=LEAF, sw=3) + P("M190 56 C174 52 170 44 174 38 C184 42 190 48 190 56Z", LEAF, INK, 1)
             + P("M190 46 C204 42 208 34 204 28 C196 32 190 38 190 46Z", LEAF, INK, 1) + "".join(E(190 + 7 * math.cos(math.radians(a)), 22 + 7 * math.sin(math.radians(a)), 5, 3, ACC, INK, .8, rot=a) for a in range(0, 360, 60)) + C(190, 22, 3, YEL))
    sunicon = P("M20 100 h0", stroke=INK, sw=0) + C(46, 96, 8, YEL, INK, 1.2) + "".join(L(46 + 12 * math.cos(math.radians(a)), 96 + 12 * math.sin(math.radians(a)), 46 + 15 * math.cos(math.radians(a)), 96 + 15 * math.sin(math.radians(a)), INK, 1.4) for a in range(0, 360, 45)) \
        + P("M60 108 C60 98 68 96 74 100 C78 94 90 96 90 104 C96 104 96 112 90 112 H64 C60 112 60 110 60 108Z", PALE, INK, 1.3)
    land = P("M130 112 C140 96 154 92 164 100 C172 90 188 90 200 112Z", LEAF, INK, 1.3) + C(194, 92, 5, YEL, INK, 1)
    return _svg(frame(8, flower) + frame(86, leaf) + frame(164, plant) + sunicon + land)


ART = {
    "robin-winter-song": _robin(),
    "dipper-river": _dipper(),
    "grey-wagtail-stream": _wagtail(),
    "great-tit-flocks": _great_tit(),
    "blue-tit-nuthatch": _blue_tit_nuthatch(),
    "jay-acorns": _jay(),
    "brambling-flocks": _brambling(),
    "redwing-thrush": _redwing(),
    "crane-autumn-passage": _cranes(),
    "great-spotted-drumming": _woodpecker(),
    "swallow-arrival": _swallow(),
    "swift-summer": _swift(),
    "cuckoo-song": _cuckoo(),
    "hazel-catkins": _hazel(),
    "wood-anemone": _anemone(),
    "bluebell-forest": _bluebell(),
    "beech-leaf-out": _beech_leaf_out(),
    "oak-leaf-out": _oak_leaf_out(),
    "elder-flowering": _elder_flowering(),
    "elder-berries": _elder_berries(),
    "ivy-bloom": _ivy_bloom(),
    "beech-mast-year": _beech_mast(),
    "autumn-colours": _autumn_colours(),
    "brimstone-late-winter": _brimstone(),
    "peacock-early": _peacock(),
    "orange-tip-spring": _orange_tip(),
    "bumblebee-queens": _bumblebee(),
    "demoiselle-river": _demoiselle(),
    "ivy-hoverflies": _ivy_hoverflies(),
    "spipoll-session": _spipoll(),
    "lichens-mosses-winter": _lichens(),
    "tracks-snow-mud": _tracks(),
    "river-winter-flood": _flood(),
    "river-low-water": _low_water(),
    "frost-patterns": _frost(),
    "valley-fog": _fog(),
}
