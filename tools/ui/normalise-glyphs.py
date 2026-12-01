#!/usr/bin/env python3
"""
Every button glyph leaves this pass at the same optical size, whatever it draws.

The thumb buttons draw their icon in a box that is a fixed fraction of the disc, so the size
a player actually sees is that fraction TIMES however much of its own file each glyph happens
to fill. Measured on the shipped set, that second number ran from 60% (the padlock) to 92%
(the muzzle flash): the same button showed one verb half again as big as another, and the
padlock, the smallest of them, read as thin and far too small on a phone (owner, 5 Sep).

The reference is the platform's own HUD, measured on the client screenshot this repo keeps
(`native-hud-grid.png`, 2412x1080): Decentraland's jump disc is 359 px there and its chevron
spans 215, so the glyph is 59.9% of the diameter; its satellites run 43% (a letter) to 49%
(the hand). Material's icon grid says the same thing in its own units, a 24 dp icon drawn
inside a 20 dp live area, with the square keyline set 10% below the circle one so a solid
shape does not out-weigh an open one.

So: the ink's long axis is scaled to a constant share of the canvas, and a silhouette that
fills its own bounding box is taken down by that same tenth. With the 0.62 box the buttons
use, an open glyph lands at 59.5% of the disc and a solid one at 54.6%, which is the native
pad's own proportion.

Frames of one animation are normalised AS A GROUP, on the union of every pose: the swing is
then centred on the button, which is what a player watches, rather than the resting frame
being centred and the swing drifting up and out of the disc (owner, 5 Sep). The scale is
measured AROUND that same centre, so the two never fight and nothing has to be clamped.

A group therefore holds POSES OF ONE OBJECT and nothing else. The menu's alert picture, which
adds a pip beside the bars rather than moving them, was grouped with the plain one and dragged
the bars off centre for a picture the scene never draws; it is its own group now.

Idempotent: a file already at the target size and already centred is left untouched, so running
it twice costs nothing and never resamples an image twice.

    python3 tools/ui/normalise-glyphs.py [--check]
"""
import os
import sys
from PIL import Image

UI = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'ui')

# The ink's long axis, as a share of the canvas.
EXTENT = 0.96
# A silhouette that fills its own box is drawn smaller, Material's square keyline logic.
DENSE_EXTENT = 0.88
# Above this share of its bounding box covered, a glyph counts as solid rather than open.
DENSE_COVER = 0.62
# Optical exceptions, by group name. Three heavy horizontal bars fill their box more evenly
# than any other glyph in the set, so at the family's extent the menu button reads bigger than
# its neighbours (owner, 5 Sep: "un tout petit peu trop grosse"). It is the same correction
# Material's grid makes between a circle keyline and a square one, applied by hand where the
# coverage rule does not catch it: the bars cover 56 percent of their box, just under the
# threshold that would have taken them down automatically.
SUR_MESURE = {'icon-menu': 0.85,
              # DROP is smaller, and it is the only entry in this table that does not correct an
              # optical illusion: it states a DANGER. Dropping what you carry is one of the most
              # expensive acts in the game and one of the few that cannot be undone, and the new
              # arrow, wide and solid, called the thumb as loudly as PICK UP (owner, 7 Sep: "ca
              # appelle au clic alors que c'est une des pires actions"). A command's visual weight
              # should say how freely it can be pressed; a destructive action is DE-emphasised,
              # which is the practice everywhere an interface offers to destroy something. Eighty
              # percent of the family's extent: still legible, never again the pad's largest glyph.
              'icon-drop': 0.80, 'encre-drop': 0.80}
# Below this much correction, the file is already right and is not touched.
TOLERANCE = 0.02
# And below this much offset, in pixels, the glyph already sits in the middle.
DRIFT = 1.5

VERBS = [
    'build', 'smash', 'crate', 'place', 'give', 'drop', 'recover', 'collect', 'fire',
    'pickup', 'steal', 'up', 'fuse', 'outbid', 'buy', 'lock', 'swap'
]

# One entry is one group scaled together. Single files are their own group.
GROUPS = []
# A verb with poses: the rest pose first, because the group is centred on it.
POSED = {'build': ['-raised', '-mid'], 'smash': ['-raised', '-mid']}
for verb in VERBS:
    if verb in POSED:
        for family in ('icon', 'encre'):
            GROUPS.append([f'{family}-{verb}'] + [f'{family}-{verb}{p}' for p in POSED[verb]])
    else:
        GROUPS.append([f'icon-{verb}'])
        GROUPS.append([f'encre-{verb}'])
# The menu bars stand alone. The alert version carries a pip outside them, and only the
# client's own button could ever show it: the scene draws its own menu disc and puts the pip
# on the rim itself, so grouping the two would shrink and shift the bars for a picture that
# is never displayed.
GROUPS.append(['icon-menu'])
GROUPS.append(['icon-menu-alert'])
# The weapon button swaps between these two when the player aims: a state, not two objects.
GROUPS.append(['icon-gun', 'icon-holster'])
GROUPS.append(['icon-slap'])
GROUPS.append(['icon-taser'])
GROUPS.append(['icon-jump'])
GROUPS.append(['icon-glide'])


def solid(im):
    """The alpha channel as a black and white mask: ink, or nothing."""
    return im.split()[3].point(lambda v: 255 if v > 8 else 0)


def ink_bbox(images):
    """The union of every frame's ink, so a group keeps one common frame of reference."""
    box = None
    for im in images:
        bb = solid(im).getbbox()
        if bb is None:
            continue
        box = bb if box is None else (min(box[0], bb[0]), min(box[1], bb[1]),
                                      max(box[2], bb[2]), max(box[3], bb[3]))
    return box


def coverage(images, box):
    """How much of the bounding box the ink fills, averaged over the frames."""
    area = max(1, (box[2] - box[0]) * (box[3] - box[1]))
    return sum(solid(im).crop(box).histogram()[255] / area for im in images) / max(1, len(images))


def rescale(im, box, k, anchor):
    """
    Resize the group's common window and place it on `anchor`, the point that must end centred.

    Resampling colour and alpha apart mixes in whatever colour the transparent pixels hold and
    leaves a fringe around the glyph, so the two are multiplied together before the resize and
    divided out after: the standard premultiplied path, written out because it is four lines.
    """
    n = im.size[0]
    crop = im.crop(box)
    w, h = crop.size
    src = crop.load()
    pre = Image.new('RGBA', (w, h))
    pp = pre.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = src[x, y]
            pp[x, y] = (r * a // 255, g * a // 255, b * a // 255, a)
    tw, th = max(1, round(w * k)), max(1, round(h * k))
    small = pre.resize((tw, th), Image.LANCZOS)
    sp = small.load()
    for y in range(th):
        for x in range(tw):
            r, g, b, a = sp[x, y]
            if a == 0:
                sp[x, y] = (0, 0, 0, 0)
            else:
                sp[x, y] = (min(255, r * 255 // a), min(255, g * 255 // a), min(255, b * 255 // a), a)
    # Where the anchor lands inside the resized window, and the offset that centres it. The
    # clamp keeps the whole window on the canvas: a pip that would fall off the edge is worth
    # less than the glyph it decorates being straight.
    ax = (anchor[0] - box[0]) * k
    ay = (anchor[1] - box[1]) * k
    ox = min(max(round(n / 2 - ax), n - tw), 0) if tw > n else min(max(round(n / 2 - ax), 0), n - tw)
    oy = min(max(round(n / 2 - ay), n - th), 0) if th > n else min(max(round(n / 2 - ay), 0), n - th)
    out = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    out.alpha_composite(small, (ox, oy))
    return out


def main():
    check = '--check' in sys.argv
    print(f"{'group':34} {'was':>7} {'cover':>7} {'target':>7} {'scale':>6} {'drift':>6}")
    for group in GROUPS:
        paths = [os.path.join(UI, f'{name}.png') for name in group]
        if not all(os.path.exists(p) for p in paths):
            continue
        images = [Image.open(p).convert('RGBA') for p in paths]
        n = images[0].size[0]
        box = ink_bbox(images)
        if box is None:
            continue
        anchor = ((box[0] + box[2]) / 2, (box[1] + box[3]) / 2)
        # The span is measured AROUND THE ANCHOR, which for a single picture is its own middle
        # and for a swing is the middle of the whole movement.
        reach = max(abs(box[0] - anchor[0]), abs(box[2] - anchor[0]),
                    abs(box[1] - anchor[1]), abs(box[3] - anchor[1]))
        span = 2 * reach
        cover = coverage(images, box)
        target = SUR_MESURE.get(group[0], DENSE_EXTENT if cover > DENSE_COVER else EXTENT) * n
        k = target / span
        # How far that centre sits from the middle of the canvas today, in pixels.
        drift = max(abs(anchor[0] - n / 2), abs(anchor[1] - n / 2))
        label = group[0] + (f' (+{len(group) - 1})' if len(group) > 1 else '')
        print(f'{label:34} {span / n * 100:6.1f}% {cover * 100:6.1f}% {target / n * 100:6.1f}% {k:6.3f} {drift:6.1f}')
        if check or (abs(k - 1) < TOLERANCE and drift <= DRIFT):
            continue
        for im, path in zip(images, paths):
            rescale(im, box, k, anchor).save(path, optimize=True)


if __name__ == '__main__':
    main()
