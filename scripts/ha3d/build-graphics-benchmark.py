from pathlib import Path
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import zipfile

root = Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser(description='Build the existing graphics benchmark or a production-ZIP fidelity fixture')
parser.add_argument('--production-zip', type=Path)
parser.add_argument('--replay', type=Path, help='JSON with project, states, events, probes, quality and camera presets')
parser.add_argument('--output', type=Path, help='Production fixture directory; keep BEFORE/AFTER evidence separate')
args = parser.parse_args()
if args.replay and not args.production_zip:
    parser.error('--replay requires --production-zip')
if args.production_zip:
    output = args.output or root / 'dist/audit/r1-test-production'
    output.mkdir(parents=True, exist_ok=True)
    prefix = 'custom_components/ha_3d_dashboard/frontend/'
    hashes = {}
    with zipfile.ZipFile(args.production_zip) as archive:
        for member in archive.namelist():
            if not member.startswith(prefix) or member.endswith('/'):
                continue
            target = (output / 'frontend' / member[len(prefix):]).resolve()
            if not target.is_relative_to((output / 'frontend').resolve()):
                raise ValueError('Archive path escapes fixture')
            target.parent.mkdir(parents=True, exist_ok=True)
            content = archive.read(member)
            target.write_bytes(content)
            hashes[member[len(prefix):]] = hashlib.sha256(content).hexdigest()
        version = json.loads(archive.read('custom_components/ha_3d_dashboard/manifest.json'))['version']
    if not all(name in hashes for name in ['ha3d-panel.js', 'ha3d-panel.css']):
        raise ValueError('ZIP has no complete production frontend')
    for folder in ['icons', 'material']:
        shutil.copytree(output / 'frontend' / folder, output.parent / 'ha3d_static' / folder, dirs_exist_ok=True)
    if args.replay:
        replay = json.loads(args.replay.read_text(encoding='utf-8-sig'))
    else:
        result = subprocess.run(['bun', 'scripts/ha3d/graphics-fidelity-scene.ts'], cwd=root, check=True, capture_output=True, text=True)
        replay = json.loads(result.stdout)
    if not all(key in replay for key in ['project', 'states', 'probes']):
        raise ValueError('Replay requires project, states and surface probes')
    for binding in replay['project']['ha_config']['bindings']:
        if binding['nodeId'] not in replay['project']['scene']['nodes']:
            raise ValueError(f'Binding references missing model: {binding["nodeId"]}')
        if binding['domain'] == 'light' and binding['enabled'] and binding['entityId'] not in replay['states']:
            raise ValueError(f'Missing recorded state: {binding["entityId"]}')
    (output / 'replay.json').write_text(json.dumps(replay, indent=2), encoding='utf-8')
    identity = {'version': version, 'zipSha256': hashlib.sha256(args.production_zip.read_bytes()).hexdigest(), 'files': hashes}
    (output / 'identity.json').write_text(json.dumps(identity, indent=2), encoding='utf-8')
    shutil.copyfile(root / 'scripts/ha3d/graphics-production-fixture.html', output / 'index.html')
    if replay.get('solar'):
        env = os.environ.copy()
        env['PATH'] = str(root / 'dist/tools/node_modules/bun/bin') + os.pathsep + env['PATH']
        subprocess.run([
            'bun', 'build', 'apps/editor/lib/ha3d/solar-time.ts', '--target', 'browser',
            '--format', 'esm', '--outfile', str(output / 'solar.js'),
        ], cwd=root, env=env, check=True)
    print(f'Production bytes verified/extracted: {version}, {len(hashes)} frontend files')
    print(f'Serve {output.parent}; open /{output.name}/?ha3dRenderingDebug=1&ha3dCameraDebug=1&backend=webgl&initial=Top')
    raise SystemExit(0)

output = root / 'dist/audit/g1b-preview'
output.mkdir(parents=True, exist_ok=True)
env = os.environ.copy()
local_bun = root / 'dist/tools/node_modules/bun/bin'
if local_bun.exists():
    env['PATH'] = str(local_bun) + os.pathsep + env['PATH']
subprocess.run([
    'bun', 'build', 'scripts/ha3d/graphics-benchmark.ts', '--target', 'browser',
    '--format', 'esm', '--tsconfig-override', 'apps/editor/ha-panel/tsconfig.build.json',
    '--define', 'process.env.NODE_ENV="production"',
    '--define', 'process.env.NEXT_PUBLIC_ASSETS_CDN_URL=window.location.origin',
    '--outfile', str(output / 'benchmark.js'),
], cwd=root, env=env, check=True)
bundle = output / 'benchmark.js'
source = bundle.read_text(encoding='utf-8')
bundle.write_text(';var process = (globalThis.process ??= { env: {} }); process.env ??= {};\n' + source.replace('/icons/', '/ha3d_static/icons/').replace('/material/', '/ha3d_static/material/'), encoding='utf-8')
static = output / 'ha3d_static'
static.mkdir(exist_ok=True)
frontend = root / 'custom_components/ha_3d_dashboard/frontend'
original = {path: path.read_bytes() for path in frontend.rglob('*') if path.is_file()}
try:
    subprocess.run(['bun', 'run', 'apps/editor/ha-panel/build-panel.ts'], cwd=root, env=env, check=True)
    shutil.copyfile(frontend / 'ha3d-panel.css', static / 'ha3d-panel.css')
finally:
    for path in frontend.rglob('*'):
        if path.is_file() and path not in original:
            assert path.resolve().is_relative_to(frontend.resolve())
            path.unlink()
    for path, data in original.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    assert all(path.read_bytes() == data for path, data in original.items())
for folder in ['icons', 'material']:
    shutil.copytree(root / 'apps/editor/public' / folder, static / folder, dirs_exist_ok=True)
(output / 'index.html').write_text('<!doctype html><html><head><meta charset="utf-8"><title>HA3D G1-B graphics benchmark</title><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#12161f}ha3d-dashboard-panel{height:100vh}</style></head><body><script type="module" src="benchmark.js"></script></body></html>', encoding='utf-8')
print('Serve dist/audit/g1b-preview on localhost; choose ?scenario=A|B|C|D, open project, then Benchmark profiles.')
