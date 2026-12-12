"""The step cards' pictures (src/client/step-card.tsx), full size, cropped 2:1.
shoot_steps.py <output folder> <set name> [names...]
State: prepare_studio.py <saved storage> own. Stage: studio-steps.ts.txt as src/client/studio.ts, with
stage-thief.index.patch on src/index.ts. Shoot between two rushes: a rush paints the floor."""
import sys, time, base64, os
OUT_ROOT, SET = sys.argv[1], sys.argv[2]; ONLY = sys.argv[3:]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from explorer import call
from PIL import Image
OUT = os.path.join(OUT_ROOT, SET) + '/'; os.makedirs(OUT, exist_ok=True)
# name: camera, look-at, field of view, frames (a run where something moves), where the test player stands
# (out of frame; the owner's waiting coins only show near the owner)
FAR = (20, 0.3, 30)
SHOTS = {
    'open': ((101.6, 1.7, 61.2), (104.6, 0.75, 64.7), 44, 1, FAR),
    'shelve': ((57.5, 2.0, 74.5), (60.0, 1.2, 69.5), 44, 1, FAR),
    'collect': ((105.6, 1.6, 73.4), (106.6, 1.6, 66.5), 44, 3, (106, 0.3, 79)),
    'buy': ((89.5, 2.4, 93.2), (94, 1.9, 96), 45, 10, FAR),
    'steal': ((85.0, 1.35, 91.8), (82.5, 1.5, 87.2), 42, 3, FAR),
    'lock': ((103.0, 1.5, 70.9), (99.6, 1.6, 72.85), 42, 1, FAR),
    'fuse': ((93.5, 2.1, 91.6), (87.0, 1.9, 89.0), 44, 1, FAR),
}
def grab(path):
    for r in call('screenshot', {'maxWidth': 1920, 'worldOnly': True, 'waitForCameraBlend': False}):
        if r.get('type') == 'image': open(path, 'wb').write(base64.b64decode(r['data']))
def crop(src, dst):
    im = Image.open(src).convert('RGB'); h = im.width // 2; y0 = (im.height - h) // 2
    im.crop((0, y0, im.width, y0 + h)).save(dst, quality=95)
tiles = []
stood = None
for name, (cam, look, fov, frames, stand) in SHOTS.items():
    if ONLY and name not in ONLY: continue
    if stand != stood:
        call('move_to', {'x': stand[0], 'y': stand[1], 'z': stand[2]}); time.sleep(3); stood = stand
    call('set_camera_pose', {'x': cam[0], 'y': cam[1], 'z': cam[2], 'lookAtX': look[0], 'lookAtY': look[1], 'lookAtZ': look[2], 'fov': fov, 'timeoutSec': 10}); time.sleep(1.8)
    for i in range(frames):
        stem = OUT + '%s-%02d' % (name, i)
        grab(stem + '-full.jpg'); crop(stem + '-full.jpg', stem + '.jpg')
        tiles.append(Image.open(stem + '.jpg').resize((480, 240)))
        if frames > 1: time.sleep(1.4)
cols = 4
sheet = Image.new('RGB', (480 * cols, 240 * ((len(tiles) + cols - 1) // cols)))
for i, t in enumerate(tiles): sheet.paste(t, ((i % cols) * 480, (i // cols) * 240))
sheet.save(OUT + 'steps-run.jpg', quality=86); print('shot', SET, len(tiles))
