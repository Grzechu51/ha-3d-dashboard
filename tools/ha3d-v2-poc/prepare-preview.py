"""Stage existing private POC artifacts for authenticated HA preview installation."""

import argparse
import hashlib
import json
import re
import shutil
from pathlib import Path


def main():
    repo = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', type=Path, default=repo / 'dist/ha3d-v2-poc')
    parser.add_argument('--output', type=Path, default=repo / 'dist/ha3d-v2-preview-private')
    args = parser.parse_args()
    raw = (args.input / 'manifest.json').read_bytes()
    manifest = json.loads(raw)
    source = manifest.get('source', {})
    project_id = source.get('id', '')
    revision = source.get('revision')
    if (manifest.get('version') != 1 or
            not isinstance(project_id, str) or
            not re.fullmatch(r'[A-Za-z0-9_-]{1,128}', project_id) or
            type(revision) is not int or revision < 1):
        raise ValueError('Invalid preview project identity')
    glb = (args.input / 'scene.glb').read_bytes()
    identity = manifest.get('glb', {})
    if (len(glb) < 20 or len(glb) > 128 * 1024 * 1024 or
            identity.get('bytes') != len(glb) or
            identity.get('sha256') != hashlib.sha256(glb).hexdigest()):
        raise ValueError('GLB size/hash mismatch')
    destination = args.output.resolve() / 'ha3d_v2_preview' / project_id
    if destination.exists():
        if ((destination / 'manifest.json').read_bytes() != raw or
                (destination / 'scene.glb').read_bytes() != glb):
            raise FileExistsError('Different artifacts already staged; choose another --output')
    else:
        destination.mkdir(parents=True)
        shutil.copyfile(args.input / 'scene.glb', destination / 'scene.glb')
        (destination / 'manifest.json').write_bytes(raw)
    print(f'Private files staged: {destination}')
    print(f'Project revision: {revision}; GLB SHA256 verified')
    print('Copy ha3d_v2_preview into HA /config, never /config/www or the integration frontend.')
    print('No compiler or HA project write was performed. Keep these private files out of Git/ZIP.')


if __name__ == '__main__':
    main()
