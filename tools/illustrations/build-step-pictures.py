"""
The step cards' pictures (src/client/step-card.tsx), from the frames shot in the game (source/<set>/step-*.jpg).

One photograph per step the cards teach, in the welcome card's manner (founder, 11 Dec 2026: "mettre une
image comme pour l'image d'onboarding du debut"): a Good Box standing in a base, pieces on their stands,
the coins waiting over them, a box on the belt, the welcome card's thief under a neighbour's sign, the
padlock on its post, the fuser. Staged in the local preview and shot with the free camera, world only, 2:1;
how: README.md beside this file. Two sets, festive and plain, as for the welcome card, and two files per
picture for the same reason (build-welcome-pictures.py): the desktop client darkens a UI texture, a phone
does not.
"""
import os
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'assets', 'ui')
SIZE = (960, 480)
NAMES = ['open', 'shelve', 'collect', 'buy', 'steal', 'lock', 'fuse']


def srgb_encode(v):
    v /= 255.0
    return int(round(255 * (12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055)))


LIFT = [srgb_encode(v) for v in range(256)]

for folder, suffix in (('plain', ''), ('festive', '-festive')):
    for name in NAMES:
        im = Image.open(os.path.join(HERE, 'source', folder, 'step-' + name + '.jpg')).convert('RGB')
        im = im.resize(SIZE, Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))
        for platform, picture in (('', im), ('-desktop', im.point(LIFT * 3))):
            path = os.path.join(OUT, 'step-%s%s%s.jpg' % (name, suffix, platform))
            picture.save(path, quality=84, optimize=True, progressive=False)
            print(os.path.basename(path), os.path.getsize(path))
