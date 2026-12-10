#!/usr/bin/env python3
"""
The festive pistol, the snow blaster: tools/model/blender/build-snow-blaster.py says what it is and why.

Builds it in Blender (headless), flattens it to one mesh and one texture like every model of the game
(aplatir-glb.py), then cuts the first-person copy without its outline (build-gun-view.py):

    assets/Models/festive-gun.glb        held in third person, with its toon outline
    assets/Models/festive-gun-view.glb   held in first person, the body alone

    python3 tools/model/build-festive-gun.py
"""
import os
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
BLENDER = os.environ.get('BLENDER', '/Applications/Blender.app/Contents/MacOS/Blender')
DST = os.path.join(ROOT, 'assets', 'Models', 'festive-gun.glb')


def main():
    with tempfile.TemporaryDirectory() as tmp:
        raw = os.path.join(tmp, 'snow-blaster.glb')
        subprocess.run([BLENDER, '-b', '--factory-startup', '--python', os.path.join(HERE, 'blender', 'build-snow-blaster.py'), '--', raw],
                       check=True, stdout=subprocess.DEVNULL)
        subprocess.run([sys.executable, os.path.join(HERE, 'aplatir-glb.py'), raw, DST], check=True)
    subprocess.run([sys.executable, os.path.join(HERE, 'build-gun-view.py'), 'festive-gun.glb', 'festive-gun-view.glb'], check=True)


if __name__ == '__main__':
    main()
