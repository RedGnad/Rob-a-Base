"""
The pictures of the super base's card (client/super-welcome.tsx) and of the Eclipse step's card
(client/step-card.tsx), from the frames in source/super/.

Unlike the title card's, these are not photographs of the running game: they are Blender renders
of the game's own files (the storey models in their super base dress, crate-16.glb, item-7-0.glb),
made on 23 Dec 2026 while the Explorer could not be run. The fourth picture carries the six
Secrets of the fusion under the Eclipse they make, from the game's own icons.

Two files per picture, for the reason build-welcome-pictures.py gives: the desktop client darkens
a UI texture (a file value v shows as about v^2.2) and a phone does not.
"""
import os
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'source', 'super')
OUT = os.path.join(HERE, '..', '..', 'assets', 'ui')
CARD = (480, 640)
STEP = (960, 480)


def srgb_encode(v):
    v /= 255.0
    return int(round(255 * (12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055)))


LIFT = [srgb_encode(v) for v in range(256)]


def fit(im, size):
    w, h = im.size
    r = size[0] / size[1]
    if w / h > r:
        nw = int(h * r); im = im.crop(((w - nw) // 2, 0, (w + nw) // 2, h))
    else:
        nh = int(w / r); im = im.crop((0, (h - nh) // 2, w, (h + nh) // 2))
    return im.resize(size, Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))


def six_secrets(im):
    """Six Secrets on their discs along the foot of the picture: what the fusion takes."""
    im = im.convert('RGBA')
    size, gap = 62, 10
    x0 = (im.size[0] - (6 * size + 5 * gap)) // 2
    y = im.size[1] - size - 26
    icon = Image.open(os.path.join(OUT, 'toy-6.png')).convert('RGBA').resize((size, size), Image.LANCZOS)
    for k in range(6):
        disc = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        ImageDraw.Draw(disc).ellipse((0, 0, size - 1, size - 1), fill=(24, 30, 52, 215), outline=(255, 255, 255, 235), width=3)
        x = x0 + k * (size + gap)
        im.alpha_composite(disc, (x, y))
        im.alpha_composite(icon, (x, y))
    return im.convert('RGB')


def save(im, name):
    for platform, picture in (('', im), ('-desktop', im.point(LIFT * 3))):
        path = os.path.join(OUT, name + platform + '.jpg')
        picture.save(path, quality=88, optimize=True, progressive=False)
        print(os.path.basename(path), os.path.getsize(path))


for name in ('1-earn', '2-floors', '3-box', '4-fuse'):
    im = fit(Image.open(os.path.join(SRC, name + '.jpg')).convert('RGB'), CARD)
    if name == '4-fuse':
        im = six_secrets(im)
    save(im, 'super-welcome-' + name)
save(fit(Image.open(os.path.join(SRC, 'step-eclipse.jpg')).convert('RGB'), STEP), 'step-eclipse')
