"""Own naturalist illustrations: local SVG, drawn for this project, no third-party resource.

They are schematic aids to know what to look at; they are not data, do not show a real place and never accredit a
presence. Colours are the tokens of the page (ink #163d34, leaf #76967f, pale #dbe4d1, accent #a44021).
"""
from __future__ import annotations

INK, LEAF, PALE, ACC, WATER, BARK = "#163d34", "#76967f", "#dbe4d1", "#a44021", "#7fb3c8", "#8a5a3c"


def _svg(body: str, w: int = 240, h: int = 120) -> str:
    return (f'<svg class="art-svg" viewBox="0 0 {w} {h}" aria-hidden="true" focusable="false" fill="none" '
            f'stroke-linecap="round" stroke-linejoin="round">{body}</svg>')


def _bud(x: float, stage: str) -> str:
    """One beech bud on its twig, in one of the four stages of the protocol (A closed scales, B scales apart,
    C green tip, D first blade open)."""
    twig = f'<path d="M{x - 22} 96 L{x + 20} 84" stroke="{BARK}" stroke-width="4"/>'
    spindle = f'M{x} 88 C{x - 9} 70 {x - 5} 44 {x + 6} 24 C{x + 11} 44 {x + 10} 70 {x} 88Z'
    if stage == "A":
        body = (f'<path d="{spindle}" fill="{BARK}" stroke="{INK}" stroke-width="1.5"/>'
                f'<path d="M{x - 3} 72 L{x + 7} 66 M{x - 2} 58 L{x + 8} 52 M{x + 1} 44 L{x + 8} 40" stroke="{INK}" stroke-width="1"/>')
    elif stage == "B":
        body = (f'<path d="{spindle}" fill="{BARK}" stroke="{INK}" stroke-width="1.5"/>'
                f'<path d="M{x - 4} 74 L{x + 8} 66 M{x - 3} 60 L{x + 9} 52 M{x} 46 L{x + 9} 40" stroke="{PALE}" stroke-width="3"/>')
    elif stage == "C":
        body = (f'<path d="{spindle}" fill="{BARK}" stroke="{INK}" stroke-width="1.5"/>'
                f'<path d="M{x + 1} 44 C{x + 1} 34 {x + 4} 26 {x + 7} 16 C{x + 11} 28 {x + 10} 36 {x + 9} 44Z" fill="{LEAF}" stroke="{INK}" stroke-width="1.2"/>')
    else:
        body = (f'<path d="M{x} 88 C{x - 6} 76 {x - 4} 66 {x + 2} 58 C{x + 6} 66 {x + 6} 78 {x} 88Z" fill="{BARK}" stroke="{INK}" stroke-width="1.2"/>'
                f'<path d="M{x + 2} 58 C{x - 16} 44 {x - 12} 22 {x + 8} 10 C{x + 26} 24 {x + 22} 46 {x + 2} 58Z" fill="{LEAF}" stroke="{INK}" stroke-width="1.5"/>'
                f'<path d="M{x + 2} 58 L{x + 8} 10 M{x + 3} 48 L{x - 6} 38 M{x + 4} 40 L{x + 16} 32 M{x + 5} 30 L{x - 2} 22 M{x + 6} 24 L{x + 15} 18" stroke="{INK}" stroke-width="1"/>')
    return twig + body + f'<text x="{x}" y="114" text-anchor="middle" font-family="Georgia,serif" font-size="15" fill="{INK}" stroke="none">{stage}</text>'


BUDS = _svg("".join(_bud(x, s) for x, s in ((34, "A"), (92, "B"), (150, "C"), (206, "D"))))

RIPARIAN = _svg(
    f'<path d="M0 96 Q60 84 120 92 T240 86 V120 H0Z" fill="{WATER}" stroke="none"/>'
    f'<path d="M0 96 Q60 84 120 92 T240 86" stroke="{INK}" stroke-width="1.5"/>'
    f'<path d="M58 92 C56 70 60 50 56 26" stroke="{BARK}" stroke-width="5"/>'
    f'<path d="M56 30 C30 34 24 12 44 8 C52 -2 76 2 76 16 C94 20 88 40 70 36 C66 40 60 38 56 30Z" fill="{LEAF}" stroke="{INK}" stroke-width="1.5"/>'
    f'<path d="M150 60 q8 -8 16 0 M142 52 q16 -16 32 0 M134 44 q24 -24 48 0" stroke="{ACC}" stroke-width="2.5"/>'
    f'<circle cx="158" cy="68" r="3" fill="{ACC}" stroke="none"/>')

FLOWER = _svg(
    f'<path d="M120 116 C118 90 122 70 120 52" stroke="{LEAF}" stroke-width="4"/>'
    f'<path d="M120 92 C100 88 92 76 96 66 C110 68 118 78 120 92Z" fill="{LEAF}" stroke="{INK}" stroke-width="1.2"/>'
    + "".join(f'<ellipse cx="{120 + dx}" cy="{40 + dy}" rx="11" ry="7" transform="rotate({r} {120 + dx} {40 + dy})" fill="{PALE}" stroke="{INK}" stroke-width="1.2"/>'
              for dx, dy, r in ((0, -16, 90), (15, -6, 30), (15, 8, -30), (0, 16, 90), (-15, 8, 30), (-15, -6, -30)))
    + f'<circle cx="120" cy="40" r="7" fill="{ACC}" stroke="{INK}" stroke-width="1.2"/>'
    f'<ellipse cx="176" cy="30" rx="9" ry="5" fill="{INK}" stroke="none"/>'
    f'<path d="M172 26 C166 12 180 12 178 25 M180 26 C186 14 196 20 184 28" fill="{PALE}" stroke="{INK}" stroke-width="1"/>'
    f'<path d="M166 34 Q150 44 136 40" stroke="{INK}" stroke-width="1" stroke-dasharray="3 4"/>')

WATER_REACH = _svg(
    f'<path d="M0 34 L70 62 L100 96 H140 L170 62 L240 34" stroke="{INK}" stroke-width="2"/>'
    f'<path d="M84 78 L100 96 H140 L156 78Z" fill="{WATER}" stroke="none"/>'
    f'<path d="M84 78 H156" stroke="{INK}" stroke-width="1.5"/>'
    f'<path d="M68 61 H172" stroke="{ACC}" stroke-width="1.5" stroke-dasharray="5 5"/>'
    f'<path d="M176 60 C186 46 196 44 206 30 M190 46 l12 2 M184 52 l-2 -10" stroke="{BARK}" stroke-width="2.5"/>'
    f'<path d="M186 50 l8 -3 M192 44 l6 4 M181 55 l7 1" stroke="{ACC}" stroke-width="3"/>'
    f'<rect x="20" y="98" width="26" height="16" rx="3" stroke="{INK}" stroke-width="1.5"/><circle cx="33" cy="106" r="4" stroke="{INK}" stroke-width="1.5"/>'
    f'<path d="M46 102 L84 82" stroke="{INK}" stroke-width="1" stroke-dasharray="3 4"/>')

FOREST_FLOOR = _svg(
    f'<path d="M0 92 Q120 80 240 92 V120 H0Z" fill="{PALE}" stroke="none"/>'
    + "".join(f'<path d="M{x} 96 C{x - 2} 60 {x + 3} 30 {x} 0" stroke="{BARK}" stroke-width="{w}"/>' for x, w in ((34, 9), (86, 6), (176, 11), (218, 5)))
    + f'<path d="M108 0 L150 0 L138 84 L118 84Z" fill="#faf9f2" stroke="none" opacity=".9"/>'
    + "".join(f'<path d="M{x} {y} q5 -6 10 0 q-5 5 -10 0Z" fill="{ACC}" stroke="none"/>' for x, y in ((14, 104), (58, 110), (98, 100), (150, 108), (196, 104), (224, 112), (126, 112)))
    + f'<path d="M128 96 V82 M128 86 C120 84 118 78 120 74 C126 76 128 80 128 86 M128 84 C136 82 138 76 136 72 C130 74 128 78 128 84" stroke="{INK}" stroke-width="1.5" fill="{LEAF}"/>')

# Trunks seen from a path, two of them with a painted band: what a marked stand looks like, without reading the mark.
MARKED_TREES = _svg(
    f'<path d="M0 98 Q120 90 240 98 V120 H0Z" fill="{PALE}" stroke="none"/>'
    + "".join(f'<path d="M{x} 100 C{x - 1} 66 {x + 2} 32 {x} 0" stroke="{BARK}" stroke-width="{w}"/>' for x, w in ((28, 7), (72, 12), (124, 8), (168, 13), (214, 6)))
    + "".join(f'<path d="M{x - 6} {y} h12" stroke="{ACC}" stroke-width="5" stroke-linecap="butt"/>' for x, y in ((72, 58), (168, 52)))
    + f'<path d="M0 108 H240" stroke="{INK}" stroke-width="1" stroke-dasharray="6 6" opacity=".5"/>')

CARD_ART = {"beech-budburst": BUDS, "riparian-song": RIPARIAN, "flower-visitors": FLOWER, "winter-water": WATER_REACH,
            "forest-floor": FOREST_FLOOR, "tree-marking": MARKED_TREES}

# A card without a drawing of its own shows the scene of its habitat: a schematic aid, never a portrait of the species.
HABITAT_ART = {"riparian": RIPARIAN, "meadow": FLOWER, "forest": FOREST_FLOOR, "village": FLOWER, "sky": RIPARIAN}


def _fill() -> None:
    from . import catalog
    try:
        from .illustrations_cards import ART as own
    except ImportError:
        own = {}
    for c in catalog.CARDS:
        if c["id"] not in CARD_ART:
            CARD_ART[c["id"]] = own.get(c["id"]) or HABITAT_ART[c["habitat"]]


_fill()
