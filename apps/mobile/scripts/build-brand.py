#!/usr/bin/env python3
"""
Builds the Learn Kanuri logo and every app icon from one source.

The mark: the Kanuri letter "ǝ" (outline taken from Noto Sans Bold, SIL Open
Font License) inside a speech bubble, on deep indigo, with a woven-diamond band.
Run from apps/mobile:  python3 scripts/build-brand.py
Needs: pip install cairosvg fonttools
Writes: assets/brand/*.svg, assets/images/*.png, src/ui/brand/logoMarkup.ts
"""
import glob
import os

import cairosvg
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont

SAND50, SAND100, SAND200 = "#FBF7F0", "#F4EBDD", "#E8D6BC"
INDIGO600, INDIGO700, INDIGO900 = "#33408C", "#28326E", "#161C40"
GREEN600, CLAY600, GOLD = "#2F6B3A", "#A8432A", "#D9A441"

os.makedirs("assets/brand", exist_ok=True)
os.makedirs("src/ui/brand", exist_ok=True)


def schwa_path():
    font = TTFont(glob.glob("node_modules/@expo-google-fonts/noto-sans/700Bold/*.ttf")[0])
    gs = font.getGlyphSet()
    glyph = gs[font.getBestCmap()[0x01DD]]
    pen = SVGPathPen(gs)
    glyph.draw(pen)
    bounds = BoundsPen(gs)
    glyph.draw(bounds)
    return pen.getCommands(), bounds.bounds


GLYPH, (gx0, gy0, gx1, gy1) = schwa_path()


def glyph(cx, cy, height, fill):
    """Place the ǝ outline centred at (cx, cy) with the given cap height (font y-axis flipped)."""
    s = height / (gy1 - gy0)
    tx = cx - (gx0 + gx1) / 2 * s
    ty = cy + (gy0 + gy1) / 2 * s
    return f'<path transform="translate({tx:.2f} {ty:.2f}) scale({s:.4f} {-s:.4f})" d="{GLYPH}" fill="{fill}"/>'


def bubble(x, y, w, h, r, fill, tail=True):
    """Rounded speech bubble with a tail at the lower left."""
    t = ""
    if tail:
        x0, x1, ty = x + w * 0.2, x + w * 0.4, y + h - 60
        tip_x, tip_y = x + w * 0.12, y + h + h * 0.17
        t = (f'<path d="M{x0:.1f} {ty:.1f} Q{x0 + 6:.1f} {ty + h*0.2:.1f} {tip_x:.1f} {tip_y:.1f} '
             f'Q{x0 + w*0.1:.1f} {ty + h*0.22:.1f} {x1:.1f} {ty:.1f} Z" fill="{fill}"/>')
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}"/>' + t


def diamonds(cx, y, size, count, colors, gap=1.35):
    """A woven band of small diamonds centred on cx."""
    out, step = [], size * gap
    start = cx - step * (count - 1) / 2
    for i in range(count):
        x = start + i * step
        c = colors[i % len(colors)]
        out.append(f'<path d="M{x:.1f} {y - size/2:.1f} L{x + size/2:.1f} {y:.1f} L{x:.1f} {y + size/2:.1f} L{x - size/2:.1f} {y:.1f} Z" fill="{c}"/>')
    return "".join(out)


def mark(scale=1.0, ox=0, oy=0, bubble_fill=SAND100, glyph_fill=INDIGO700, band=True):
    """The mark drawn in a 1024 box; scale/offset fit it into other canvases."""
    g = bubble(232, 196, 560, 470, 150, bubble_fill) + glyph(512, 431, 330, glyph_fill)
    g += f'<circle cx="752" cy="236" r="46" fill="{GOLD}"/>'
    if band:
        g += diamonds(512, 842, 46, 7, [GOLD, SAND100, CLAY600, SAND100])
    return f'<g transform="translate({ox} {oy}) scale({scale})">{g}</g>'


def background(rounded=True):
    r = ' rx="224"' if rounded else ""
    return (
        '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">'
        f'<stop offset="0" stop-color="{INDIGO600}"/><stop offset="1" stop-color="{INDIGO900}"/>'
        "</linearGradient></defs>"
        f'<rect width="1024" height="1024"{r} fill="url(#bg)"/>'
    )


def svg(body, size=1024):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 1024 1024">{body}</svg>'


files = {
    # Full icon (Play listing, legacy launchers, iOS): square, full bleed (stores apply their own mask).
    "icon": svg(background(rounded=False) + mark()),
    # Rounded preview used in docs / web.
    "logo-rounded": svg(background(rounded=True) + mark()),
    # Android adaptive icon: foreground kept inside the central 66% safe zone.
    "android-icon-foreground": svg(mark(scale=0.8, ox=100, oy=90)),
    "android-icon-background": svg(background(rounded=False)),
    # Monochrome (themed icons): white bubble, letter cut out, no band.
    # Monochrome (themed icons): drawn white-on-black, then turned into alpha below.
    "android-icon-monochrome": svg(
        '<rect width="1024" height="1024" fill="black"/>'
        + mark(scale=0.8, ox=100, oy=150, bubble_fill="white", glyph_fill="black", band=False).replace(f'fill="{GOLD}"', 'fill="white"')
    ),
    # Native splash image (on indigo background set in app.json).
    "splash-icon": svg(mark()),
    "favicon": svg(background(rounded=True) + mark()),
}

sizes = {"icon": 1024, "logo-rounded": 1024, "android-icon-foreground": 1024, "android-icon-background": 1024,
         "android-icon-monochrome": 1024, "splash-icon": 1024, "favicon": 64}

for name, data in files.items():
    open(f"assets/brand/{name}.svg", "w").write(data)
    if name != "logo-rounded":
        cairosvg.svg2png(bytestring=data.encode(), write_to=f"assets/images/{name}.png",
                         output_width=sizes[name], output_height=sizes[name])
# Monochrome: luminance becomes alpha (white = visible, black = transparent).
from PIL import Image
mono = Image.open("assets/images/android-icon-monochrome.png").convert("L")
out = Image.new("RGBA", mono.size, (255, 255, 255, 0))
out.putalpha(mono)
out.save("assets/images/android-icon-monochrome.png")

cairosvg.svg2png(bytestring=files["logo-rounded"].encode(), write_to="assets/brand/logo-rounded-512.png",
                 output_width=512, output_height=512)

# In-app logo (react-native-svg SvgXml): same markup, generated, never edited by hand.
with open("src/ui/brand/logoMarkup.ts", "w") as f:
    f.write("// GENERATED by scripts/build-brand.py from the brand source. Do not edit by hand.\n")
    f.write(f"export const LOGO_ROUNDED_XML = {files['logo-rounded']!r};\n".replace("'", "`"))
    f.write(f"export const LOGO_MARK_XML = {files['splash-icon']!r};\n".replace("'", "`"))
print("brand assets written")
