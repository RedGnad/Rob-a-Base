"""
The tutorial's pointing hand: assets/ui/hand-pointer.png.

The picture is Phosphor's "hand-pointing" icon (MIT, tools/ui/vendor/phosphor/NOTICE.md): the
founder turned down a hand drawn from rounded shapes as unlike any pointing-hand icon he had seen
(10 Dec 2026). Its outline is the game's navy ink and its inside is white, like a cursor's glove.

The hand comes in from the left with its finger up and to the right, so that the fingertip can sit
on the centre of a button in the bottom-right corner of the screen while the glove stays inside the
screen (ui.tsx, `TutorialHand`; pointing up and to the left, the first version lay half off the
edge, 9 Dec 2026). The interface cannot rotate an image, so the turn is drawn in.

The icon is one SVG path of two contours: the glove's outer edge and its inner edge, the stroke
lying between them. It is drawn at eight times the final size (outer contour in navy, inner contour
in white), turned, and reduced once. The fingertip's position in the final image is printed: the
HUD aims with it (HAND_TIP in ui.tsx).

Run: python3 tools/ui/build-hand-icon.py
"""
import math
import os
import re

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'vendor', 'phosphor', 'hand-pointing.svg')
OUT = os.path.join(HERE, '..', '..', 'assets', 'ui', 'hand-pointer.png')
SIZE = 256
K = 8                      # supersampling
NAVY = (16, 26, 43, 255)
WHITE = (255, 255, 255, 255)
# Degrees clockwise: the finger points up and to the right. At 38 the folded fingers sat straight
# under the fingertip and hid the E printed under the button (Explorer, 10 Dec 2026); turned further,
# the hand comes in more from the left and the key stays readable.
ANGLE = 58
TIP = (116.0, 21.0)        # on the icon's 256 grid: the pad of the index finger, inside the ink


def tokens(d):
    return re.findall(r'[MmLlHhVvCcSsAaZz]|-?(?:\d+\.\d*|\.\d+|\d+)(?:[eE]-?\d+)?', d)


def arc(x1, y1, rx, ry, phi, large, sweep, x2, y2):
    """Points along an SVG elliptical arc (endpoint form, SVG 1.1 appendix F.6.5), start excluded."""
    if rx == 0 or ry == 0:
        return [(x2, y2)]
    rx, ry = abs(rx), abs(ry)
    c, s = math.cos(math.radians(phi)), math.sin(math.radians(phi))
    dx, dy = (x1 - x2) / 2, (y1 - y2) / 2
    xp, yp = c * dx + s * dy, -s * dx + c * dy
    lam = xp * xp / (rx * rx) + yp * yp / (ry * ry)
    if lam > 1:
        rx, ry = rx * math.sqrt(lam), ry * math.sqrt(lam)
    num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp
    den = rx * rx * yp * yp + ry * ry * xp * xp
    f = math.sqrt(max(0.0, num / den)) * (-1 if large == sweep else 1)
    cxp, cyp = f * rx * yp / ry, -f * ry * xp / rx
    cx, cy = c * cxp - s * cyp + (x1 + x2) / 2, s * cxp + c * cyp + (y1 + y2) / 2

    def ang(ux, uy, vx, vy):
        a = math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
        return a

    t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry)
    dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry)
    if not sweep and dt > 0:
        dt -= 2 * math.pi
    elif sweep and dt < 0:
        dt += 2 * math.pi
    n = max(4, int(abs(dt) / (math.pi / 64)))
    out = []
    for i in range(1, n + 1):
        t = t1 + dt * i / n
        ex, ey = rx * math.cos(t), ry * math.sin(t)
        out.append((c * ex - s * ey + cx, s * ex + c * ey + cy))
    return out


def contours(d):
    """The path's closed contours as point lists, on the icon's grid."""
    tk = tokens(d)
    i, cmd = 0, None
    x = y = sx = sy = 0.0
    bx = by = None             # the last curve's second handle, which S mirrors
    out, cur = [], []

    def num():
        nonlocal i
        v = float(tk[i])
        i += 1
        return v

    while i < len(tk):
        if re.match(r'[A-Za-z]', tk[i]):
            cmd = tk[i]
            i += 1
        rel = cmd.islower()
        C = cmd.upper()
        if C == 'Z':
            if cur:
                out.append(cur)
            cur = []
            x, y = sx, sy
            continue
        if C == 'M':
            if cur:
                out.append(cur)
            nx, ny = num(), num()
            x, y = (x + nx, y + ny) if rel else (nx, ny)
            sx, sy = x, y
            cur = [(x, y)]
            cmd = 'l' if rel else 'L'
        elif C == 'L':
            nx, ny = num(), num()
            x, y = (x + nx, y + ny) if rel else (nx, ny)
            cur.append((x, y))
        elif C == 'H':
            v = num()
            x = x + v if rel else v
            cur.append((x, y))
        elif C == 'V':
            v = num()
            y = y + v if rel else v
            cur.append((x, y))
        elif C in 'CS':
            p = [num() for _ in range(6 if C == 'C' else 4)]
            if rel:
                p = [v + (x if k % 2 == 0 else y) for k, v in enumerate(p)]
            if C == 'S':
                p = [x if bx is None else 2 * x - bx, y if by is None else 2 * y - by] + p
            x0, y0 = x, y
            for k in range(1, 17):
                t = k / 16
                a, b, c3, d3 = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3
                cur.append((a * x0 + b * p[0] + c3 * p[2] + d3 * p[4], a * y0 + b * p[1] + c3 * p[3] + d3 * p[5]))
            x, y = p[4], p[5]
            bx, by = p[2], p[3]
            continue
        elif C == 'A':
            rx, ry, phi, large, sweep, nx, ny = (num() for _ in range(7))
            if rel:
                nx, ny = x + nx, y + ny
            cur.extend(arc(x, y, rx, ry, phi, int(large), int(sweep), nx, ny))
            x, y = nx, ny
        else:
            raise ValueError('unsupported path command ' + cmd)
        bx = by = None
    if cur:
        out.append(cur)
    return out


def main():
    d = re.search(r'\sd="([^"]+)"', open(SRC).read()).group(1)
    outer, inner = contours(d)
    W = 256 * K
    img = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.polygon([(px * K, py * K) for px, py in outer], fill=NAVY)
    draw.polygon([(px * K, py * K) for px, py in inner], fill=WHITE)

    # Turn clockwise about the centre on a canvas large enough for the corners.
    pad = W // 4
    big = Image.new('RGBA', (W + 2 * pad, W + 2 * pad), (0, 0, 0, 0))
    big.paste(img, (pad, pad))
    big = big.rotate(-ANGLE, resample=Image.BICUBIC, center=(big.width / 2, big.height / 2))
    a = math.radians(ANGLE)
    cx = cy = big.width / 2
    dx, dy = TIP[0] * K + pad - cx, TIP[1] * K + pad - cy
    tx, ty = cx + dx * math.cos(a) - dy * math.sin(a), cy + dx * math.sin(a) + dy * math.cos(a)

    # Into the square, against its top-right corner: the fingertip is the corner the HUD aims with.
    box = big.getbbox()
    crop = big.crop(box)
    f = SIZE * K / max(crop.width, crop.height)
    final = Image.new('RGBA', (SIZE * K, SIZE * K), (0, 0, 0, 0))
    scaled = crop.resize((round(crop.width * f), round(crop.height * f)), Image.LANCZOS)
    ox = SIZE * K - scaled.width
    final.paste(scaled, (ox, 0))
    final = final.resize((SIZE, SIZE), Image.LANCZOS)
    fx = (ox + (tx - box[0]) * f) / (SIZE * K)
    fy = ((ty - box[1]) * f) / (SIZE * K)
    final.save(os.path.normpath(OUT))
    print(f'fingertip at ({fx:.3f}, {fy:.3f}) of the image')
    print('wrote', os.path.normpath(OUT), final.size)


if __name__ == '__main__':
    main()
