"""
The small cannon of the GUARDED plate: assets/ui/icon-sentry.png.

Pinhead's "cartoon-cannon" (CC0, tools/ui/vendor/pinhead/NOTICE.md), white on nothing, cropped to its
ink. Contours are filled even-odd, so the mouth and the wheel's hub stay open.

Run: python3 tools/ui/build-sentry-icon.py
"""
import importlib.util
import os
import re

from PIL import Image, ImageChops, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'vendor', 'pinhead', 'cartoon-cannon.svg')
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'assets', 'ui', 'icon-sentry.png'))
SIZE = 128
K = 8                      # supersampling

spec = importlib.util.spec_from_file_location('hand', os.path.join(HERE, 'build-hand-icon.py'))
hand = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hand)


def main():
    shapes = hand.contours(re.search(r'\sd="([^"]+)"', open(SRC).read()).group(1))
    xs = [x for c in shapes for x, _ in c]
    ys = [y for c in shapes for _, y in c]
    w, h = max(xs) - min(xs), max(ys) - min(ys)
    side = SIZE * K
    f = side * 0.98 / max(w, h)
    ox, oy = (side - w * f) / 2 - min(xs) * f, (side - h * f) / 2 - min(ys) * f
    ink = Image.new('1', (side, side), 0)
    for c in shapes:
        one = Image.new('1', (side, side), 0)
        ImageDraw.Draw(one).polygon([(x * f + ox, y * f + oy) for x, y in c], fill=1)
        ink = ImageChops.logical_xor(ink, one)
    alpha = ink.convert('L').resize((SIZE, SIZE), Image.LANCZOS)
    white = Image.new('L', (SIZE, SIZE), 255)
    Image.merge('RGBA', (white, white, white, alpha)).save(OUT)
    print('wrote', OUT)


if __name__ == '__main__':
    main()
