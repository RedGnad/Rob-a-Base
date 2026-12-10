"""
Local test of the onboarding: every player of the local preview starts as a brand-new account.

  new      save the local storage once (server-storage.before-onboarding.json, beside it), then
           remove every player's profile and base, and put two neighbours on the street, Mira
           and Nox, each with pieces on show, so the Steal or Gift step can be done alone.
  restore  put the saved storage back and delete the save.

Only the preview's own storage file is touched (node_modules/@dcl/sdk-commands/.runtime-data).
The preview must be closed: a running server keeps its state in memory and writes it back.
Run through tools/test-onboarding.sh, which checks that.
"""
import json, os, shutil, sys, time

ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), '..'))
DATA = os.path.join(ROOT, 'node_modules', '@dcl', 'sdk-commands', '.runtime-data')
STORE = os.path.join(DATA, 'server-storage.json')
SAVED = os.path.join(DATA, 'server-storage.before-onboarding.json')
EMPTY = {'env': {}, 'world': {}, 'players': {}}

# Two squares where bases were placed online during the playtest of 9 Dec 2026, far enough apart.
NEIGHBOURS = [
    ('0x00000000000000000000000000000000000000a1', 'Mira', 112, 114, [400, 502, 300, -1, -1, -1]),
    ('0x00000000000000000000000000000000000000a2', 'Nox', 72, 130, [301, 200, -1, -1, -1, -1]),
]


def base(name, x, z, items):
    now = int(time.time() * 1000)
    return {
        'name': name, 'items': items, 'lastSeen': now - 60_000, 'x': x, 'z': z,
        'floorsBought': 0, 'sentries': 0, 'sentryFloors': [], 'sentryTier': 0, 'rebirths': 0,
        'given': 0, 'received': 0, 'vols': 0, 'skin': 0, 'mines': [], 'lockedUntil': 0,
        'awayLosses': 0, 'awayLossesSince': 0,
    }


def new() -> None:
    store = json.load(open(STORE)) if os.path.exists(STORE) else dict(EMPTY)
    if not os.path.exists(SAVED):
        shutil.copyfile(STORE, SAVED) if os.path.exists(STORE) else json.dump(EMPTY, open(SAVED, 'w'))
        print('saved the local storage to', SAVED)
    else:
        print('a save already exists, kept as it is:', SAVED)
    world = store.setdefault('world', {})
    for key in [k for k in world if k.startswith('base:')]:
        del world[key]
    store['players'] = {}
    for address, name, x, z, items in NEIGHBOURS:
        world['base:' + address] = json.dumps(base(name, x, z, items), separators=(',', ':'))
    json.dump(store, open(STORE, 'w'))
    print('every local player starts new; neighbours on the street:', ', '.join(n[1] for n in NEIGHBOURS))


def restore() -> None:
    if not os.path.exists(SAVED):
        print('nothing to restore: no save at', SAVED)
        return
    shutil.copyfile(SAVED, STORE)
    os.remove(SAVED)
    print('local storage restored')


if __name__ == '__main__':
    {'new': new, 'restore': restore}[sys.argv[1] if len(sys.argv) > 1 else 'new']()
