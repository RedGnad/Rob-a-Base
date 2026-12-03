"""The third picture, "Earn coins": the owner's view of the ground floor, a coin waiting over each piece.
shoot_earn.py <output folder> <set name>   (state: prepare_studio.py <saved storage> own)"""
import sys, time, base64, os
OUT_ROOT, SET = sys.argv[1], sys.argv[2]; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from explorer import call
from PIL import Image
OUT = os.path.join(OUT_ROOT, SET) + '/'; os.makedirs(OUT, exist_ok=True)
CAM, LOOK, FOV = (105.6, 1.5, 73.2), (106.9, 1.8, 66.5), 40
# The upright window inside the frame, in shares of the frame: left, top, height (the width follows, 3:4).
LEFT, TOP, HEIGHT = 0.233, 0.14, 0.86
call('move_to', {'x': 106, 'y': 0.3, 'z': 79}); time.sleep(3)
call('set_camera_pose', {'x': CAM[0], 'y': CAM[1], 'z': CAM[2], 'lookAtX': LOOK[0], 'lookAtY': LOOK[1], 'lookAtZ': LOOK[2], 'fov': FOV, 'timeoutSec': 10}); time.sleep(1.6)
tiles = []
for i in range(6):
    for r in call('screenshot', {'maxWidth': 1920, 'worldOnly': True, 'waitForCameraBlend': False}):
        if r.get('type') == 'image': open(OUT + '3-earn-%02d-full.jpg' % i, 'wb').write(base64.b64decode(r['data']))
    im = Image.open(OUT + '3-earn-%02d-full.jpg' % i).convert('RGB')
    h = int(im.height * HEIGHT); w = int(h * 3 / 4); x0 = int(im.width * LEFT); y0 = int(im.height * TOP)
    im.crop((x0, y0, x0 + w, y0 + h)).save(OUT + '3-earn-%02d.jpg' % i, quality=95)
    tiles.append(Image.open(OUT + '3-earn-%02d.jpg' % i).resize((320, 427))); time.sleep(0.9)
sheet = Image.new('RGB', (320 * 6, 427))
for i, t in enumerate(tiles): sheet.paste(t, (i * 320, 0))
sheet.save(OUT + 'earn-run.jpg', quality=86); print('shot earn', SET, tiles[0].size)
