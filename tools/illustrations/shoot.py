"""Three of the welcome card's four pictures (the base, the belt, the thief), full size, cropped upright 3:4.
shoot.py <output folder> <set name>   (state: prepare_studio.py <saved storage>, stage: stage-thief.ts.txt)"""
import sys, time, base64, os
OUT_ROOT, SET = sys.argv[1], sys.argv[2]; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from explorer import call
from PIL import Image
OUT = os.path.join(OUT_ROOT, SET) + '/'; os.makedirs(OUT, exist_ok=True)
# name: camera, look-at, field of view, sideways shift of the crop (share of the frame width)
SHOTS = {
    '1-build': ((122, 2.2, 92), (106, 6.5, 68), 58, 0.0),
    '4-rob': ((79.8, 1.0, 90.8), (82.5, 1.95, 87.2), 40, 0.066),
}
def grab(path):
    for r in call('screenshot', {'maxWidth': 1920, 'worldOnly': True, 'waitForCameraBlend': False}):
        if r.get('type') == 'image': open(path, 'wb').write(base64.b64decode(r['data']))
def crop(src, dst, shift):
    im = Image.open(src).convert('RGB'); w = int(im.height * 3 / 4); x0 = int((im.width - w) / 2 + shift * im.width)
    im.crop((x0, 0, x0 + w, im.height)).save(dst, quality=95)
call('move_to', {'x': 20, 'y': 0.3, 'z': 30}); time.sleep(3)
for name, (cam, look, fov, shift) in SHOTS.items():
    call('set_camera_pose', {'x': cam[0], 'y': cam[1], 'z': cam[2], 'lookAtX': look[0], 'lookAtY': look[1], 'lookAtZ': look[2], 'fov': fov, 'timeoutSec': 10}); time.sleep(1.6)
    grab(OUT + name + '-full.jpg'); crop(OUT + name + '-full.jpg', OUT + name + '.jpg', shift)
# the belt: the crates pass, so a run of frames to choose from
cam, look = (89.5, 2.6, 93.2), (94, 1.6, 96)
call('set_camera_pose', {'x': cam[0], 'y': cam[1], 'z': cam[2], 'lookAtX': look[0], 'lookAtY': look[1], 'lookAtZ': look[2], 'fov': 45, 'timeoutSec': 10}); time.sleep(1.2)
tiles = []
for i in range(12):
    grab(OUT + '2-collect-%02d-full.jpg' % i); crop(OUT + '2-collect-%02d-full.jpg' % i, OUT + '2-collect-%02d.jpg' % i, 0.0)
    tiles.append(Image.open(OUT + '2-collect-%02d.jpg' % i).resize((240, 320))); time.sleep(1.6)
sheet = Image.new('RGB', (240 * 6, 320 * 2))
for i, t in enumerate(tiles): sheet.paste(t, ((i % 6) * 240, (i // 6) * 320))
sheet.save(OUT + 'collect-run.jpg', quality=86)
three = [Image.open(OUT + n + '.jpg').resize((480, 640)) for n in ('1-build', '4-rob')]
s2 = Image.new('RGB', (960, 640))
for i, t in enumerate(three): s2.paste(t, (i * 480, 0))
s2.save(OUT + 'build-and-rob.jpg', quality=86); print('shot', SET)
