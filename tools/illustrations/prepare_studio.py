"""Local state for the welcome card's pictures: demonstration bases on the street.

  prepare_studio.py <saved storage>      : the test player owns no base (the base, the belt, the thief)
  prepare_studio.py <saved storage> own  : the test player owns the middle base, its pot full, so a coin waits over each piece

<saved storage> is a copy of the local server's storage taken before the session, which this script never changes:
it writes the staged state to the preview's own storage file, and the copy is put back afterwards.
"""
import json, time, copy, sys
SAVED = sys.argv[1]; OWN = len(sys.argv) > 2 and sys.argv[2] == 'own'
import os
F = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'node_modules', '@dcl', 'sdk-commands', '.runtime-data', 'server-storage.json')
d = json.load(open(SAVED))
me = next(iter(d['players']))
now = int(time.time() * 1000)
b = json.loads(d['world'].pop('base:' + me))
p = json.loads(d['players'][me]['profile'])
p.pop('x', None); p.pop('z', None); p.pop('annonceHL', None)
p.update(tuto=7, tutorialVersion=3, welcomed=True, vuA=now, pending=0, alerts=[], coins=50_000)
# code = traits x 1000 + rarity x 100 + mutation
BASES = [
    # name, spot, floors bought, skin, sentries, items
    ('Juno', (106, 68), 2, 5, 0, [401, 302, 408, 502, 304, 201, 402, 306, 301, 202, 407, 309, 501, 310, 204, 411, 305, 412]),
    ('Nox', (84, 74), 1, 9, 2, [402, 301, 205, 308, 201, 104, 302, 203, 101, 404, 206, 102]),
    ('Mira', (60, 69), 0, 6, 0, [201, 102, 301, 101, 100, 202]),
    ('Sable', (130, 72), 2, 12, 0, [301, 202, 401, 203, 302, 204, 101, 205, 102, 306, 201, 103, 402, 104, 303, 105, 304, 207]),
    ('Kato', (108, 124), 1, 11, 0, [302, 201, 401, 202, 303, 101, 203, 102, 301, 204, 103, 205]),
    ('Lux', (82, 118), 0, 1, 0, [201, 101, 202, 102, 100, 301]),
]
for i, (name, (x, z), floors, skin, sentries, items) in enumerate(BASES):
    if OWN and i == 0:
        # The first base becomes the test player's own: only an owner sees the waiting coins.
        mine = copy.deepcopy(b); mine.update(items=items, x=x, z=z, floorsBought=floors, skin=skin, lastSeen=now, sentries=0, sentryFloors=[], sentryTier=0, rebirths=1)
        d['world']['base:' + me] = json.dumps(mine, separators=(',', ':'))
        p.update(x=x, z=z, items=items, floorsBought=floors, rebirths=1, pending=10_000_000)
        continue
    n = copy.deepcopy(b)
    n.update(name=name, items=items, x=x, z=z, floorsBought=floors, skin=skin, lastSeen=now - 60_000, newcomer=False,
             sentries=sentries, sentryFloors=list(range(sentries)), sentryTier=1 if sentries else 0, rebirths=1 if floors == 2 else 0)
    d['world']['base:0x' + ('b%d' % i).rjust(40, '0')] = json.dumps(n, separators=(',', ':'))
d['players'][me]['profile'] = json.dumps(p, separators=(',', ':'))
d['world']['journal'] = '[]'
json.dump(d, open(F, 'w'))
print('prepared the studio:', len(BASES), 'bases')
