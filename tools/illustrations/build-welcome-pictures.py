"""
The welcome card's four pictures, from the frames shot in the game (source/<set>/).

Each is a scene staged in the local preview and photographed with the free camera, world only:
a base, a crate on the belt, pieces on their pedestals with their waiting coins, a thief with a
piece under a neighbour's sign. Two sets, with and without the festive dressing; the card picks
by the FESTIVE switch. How they were shot: README.md beside this file.

TWO FILES PER PICTURE, because the two clients do not show a UI texture the same way. Measured
on 3 Dec 2026: the desktop Explorer shows a file value v as about v^2.2 (four pictures against
their capture: 2.11 to 2.26; the panel file (32, 54, 92) shows as (4, 9, 28)), while a tester's
phone capture of 10 Sep shows the same panel at (32, 51, 80), the file's own values. A frame
shot in the world and put on the card as it is would be right on a phone and much too dark on a
desktop. So the phone gets the frame as shot, and the desktop gets it encoded once more with
the sRGB curve, which the client's own curve then undoes.
"""
import os
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'assets', 'ui')
SIZE = (480, 640)
NAMES = ['1-build', '2-collect', '3-earn', '4-rob']


def srgb_encode(v):
    v /= 255.0
    return int(round(255 * (12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055)))


LIFT = [srgb_encode(v) for v in range(256)]

for folder, suffix in (('plain', ''), ('festive', '-festive')):
    for name in NAMES:
        im = Image.open(os.path.join(HERE, 'source', folder, name + '.jpg')).convert('RGB')
        im = im.resize(SIZE, Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))
        for platform, picture in (('', im), ('-desktop', im.point(LIFT * 3))):
            path = os.path.join(OUT, 'welcome-%s%s%s.jpg' % (name, suffix, platform))
            picture.save(path, quality=88, optimize=True, progressive=False)
            print(os.path.basename(path), os.path.getsize(path))
