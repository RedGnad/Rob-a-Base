"""
Dress the staged characters in the local preview: preview_wearables.py apply | revert

The preview (sdk-commands 7.x, `npm run start`) serves /content/contents/<hash> for the project's own
files only. The Explorer asks it for the wearables' files too, gets a 404, and draws the avatar in
its underwear (seen 11 Dec 2026 on the step cards' thief). `apply` makes that endpoint fetch any other
hash from the catalyst; `revert` puts the original file back. It edits node_modules, so revert before
any build that ships, and after any `npm install` apply again.
"""
import os, shutil, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
FILE = os.path.join(ROOT, 'node_modules', '@dcl', 'sdk-commands', 'dist', 'commands', 'start', 'server', 'endpoints.js')
BACKUP = FILE + '.orig'
MARK = 'TEMPORARY (Rob a Base illustrations)'
BEFORE = """                body: components.fs.createReadStream(fullPath)
            };
        }
        return next();
    });
    async function pointerRequestHandler(pointers) {"""
AFTER = """                body: components.fs.createReadStream(fullPath)
            };
        }
        // TEMPORARY (Rob a Base illustrations): what the project does not hold comes from the catalyst.
        const res = await components.fetch.fetch(`${catalystUrl}/content/contents/${ctx.params.hash}`);
        if (!res.ok) return next();
        return { status: 200, headers: { 'content-type': res.headers.get('content-type') ?? 'application/octet-stream' }, body: Buffer.from(await res.arrayBuffer()) };
    });
    async function pointerRequestHandler(pointers) {"""

if sys.argv[1:] == ['apply']:
    text = open(FILE).read()
    if MARK in text: sys.exit('already applied')
    if text.count(BEFORE) != 1: sys.exit('endpoints.js changed with the SDK: read it and adapt the patch')
    shutil.copyfile(FILE, BACKUP)
    open(FILE, 'w').write(text.replace(BEFORE, AFTER))
    print('applied; restart the preview')
elif sys.argv[1:] == ['revert']:
    if not os.path.exists(BACKUP): sys.exit('no backup: nothing applied')
    shutil.move(BACKUP, FILE)
    print('reverted')
else:
    sys.exit(__doc__)
