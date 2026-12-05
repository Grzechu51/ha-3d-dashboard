from pathlib import Path
import argparse
import json
from PIL import Image

parser = argparse.ArgumentParser(description='Compare production-fixture surfaces in compositor screenshots')
parser.add_argument('before', type=Path)
parser.add_argument('after', type=Path)
parser.add_argument('--probes', required=True, help='Comma-separated probe IDs verified to be visible surfaces in both screenshots')
parser.add_argument('--identical-inputs', action='store_true')
parser.add_argument('--expect-equivalent', action='store_true', help='Require complete allocation and equivalent measured surfaces')
parser.add_argument('--expect-source-influence', metavar='ENTITY', help='Require OFF/ON states, complete source allocation and a brighter verified surface')
parser.add_argument('--tolerance', type=float, default=3, help='Maximum allowed RGB channel delta for equivalent surfaces')
parser.add_argument('--output', type=Path)
args = parser.parse_args()
captures = [json.loads(path.read_text(encoding='utf-8')) for path in [args.before, args.after]]
assert not any(capture['coverage'].startswith('INCONCLUSIVE') for capture in captures), 'Source/light attribution is ambiguous'
images = [Image.open(path.with_suffix('.png') if path.with_suffix('.png').exists() else path.with_suffix('.jpg')).convert('RGB') for path in [args.before, args.after]]
same_states = captures[0]['states'] == captures[1]['states']
camera_delta = max(abs(a-b) for a, b in zip(captures[0]['snapshot']['camera'], captures[1]['snapshot']['camera']))
assert not (args.identical_inputs and args.expect_equivalent), 'Choose reproduction or equivalence assertion'
assert not (args.expect_source_influence and (args.identical_inputs or args.expect_equivalent)), 'Source influence requires OFF/ON comparison'
if args.expect_source_influence:
    entity = args.expect_source_influence
    assert captures[0]['states'][entity]['state'] == 'off' and captures[1]['states'][entity]['state'] == 'on', 'Expected OFF/ON source states'
    assert {k:v for k,v in captures[0]['states'].items() if k != entity} == {k:v for k,v in captures[1]['states'].items() if k != entity}, 'Other entity states differ'
    assert camera_delta < 1e-6, 'Final cameras differ'
    for key in ['quality', 'backend']:
        assert captures[0]['snapshot'][key] == captures[1]['snapshot'][key], f'{key} differs'
    assert captures[0]['surfaces']['buffer'] == captures[1]['surfaces']['buffer'] and images[0].size == images[1].size, 'Viewports differ'
    sources = [s for s in captures[1]['snapshot']['sources'] if s['allocationGroup'] == entity and s['eligible'] and s['intensity'] > 0]
    assert sources and all(s['key'] in captures[1]['assigned'] for s in sources), 'Active physical source omitted'
if args.identical_inputs or args.expect_equivalent:
    assert same_states, 'Final HA states differ'
    assert camera_delta < 1e-6, 'Final cameras differ'
    assert captures[0]['snapshot']['quality'] == captures[1]['snapshot']['quality'], 'Quality differs'
    assert captures[0]['snapshot']['backend'] == captures[1]['snapshot']['backend'], 'Backend differs'
    assert captures[0]['surfaces']['buffer'] == captures[1]['surfaces']['buffer'], 'Drawing buffers differ'
    assert images[0].size == images[1].size, 'Viewports differ'
measurements = {}
for probe_id in args.probes.split(','):
    means = []
    for capture, image in zip(captures, images):
        surface = capture['surfaces']
        probe = next(p for p in surface['probes'] if p['id'] == probe_id)
        assert probe.get('pixel'), f'{probe_id} is outside projection'
        rect = surface['rect']
        x = round(rect['x'] + probe['pixel'][0] * rect['width'] / surface['buffer'][0])
        y = round(rect['y'] + probe['pixel'][1] * rect['height'] / surface['buffer'][1])
        assert 2 <= x < image.width-2 and 2 <= y < image.height-2, 'Probe outside screenshot'
        patch = [image.getpixel((x+dx, y+dy)) for dx in range(-2, 3) for dy in range(-2, 3)]
        means.append([round(sum(pixel[c] for pixel in patch)/len(patch), 2) for c in range(3)])
    measurements[probe_id] = {'before': means[0], 'after': means[1], 'maxChannelDelta': max(abs(a-b) for a,b in zip(*means))}
changed = sorted(captures[0]['assigned']) != sorted(captures[1]['assigned'])
surface_delta = max(m['maxChannelDelta'] for m in measurements.values())
result = {
    'classification': 'REPRODUCED_LIMITATION' if args.identical_inputs and changed and surface_delta >= 5 else 'MEASURED_COMPARISON',
    'sameFinalStates': same_states, 'cameraMaxDelta': camera_delta, 'assignmentChanged': changed,
    'beforeAssigned': captures[0]['assigned'], 'afterAssigned': captures[1]['assigned'],
    'beforeOmitted': captures[0]['omitted'], 'afterOmitted': captures[1]['omitted'],
    'surfaces': measurements, 'surfaceMaxChannelDelta': surface_delta,
    'surfaceValidity': 'Caller must verify visible surface ROIs; projection alone cannot detect occlusion or HTML overlays',
}
if args.expect_equivalent:
    assert not changed and not any(c['omitted'] for c in captures), 'Physical emitters omitted or assignment changed'
    assert surface_delta <= args.tolerance, 'Verified surface samples differ beyond renderer tolerance'
    result['classification'] = 'EQUIVALENT_ON_VERIFIED_SURFACES'
    result['tolerance'] = args.tolerance
if args.identical_inputs:
    assert result['classification'] == 'REPRODUCED_LIMITATION', 'No visual reproduction; do not claim lighting PASS'
if args.expect_source_influence:
    assert all(max(m['after']) - max(m['before']) >= 10 for m in measurements.values()), 'ON source did not brighten every verified surface'
    result['classification'] = 'VISIBLE_SOURCE_INFLUENCE_ON_VERIFIED_SURFACES'
    result['entity'] = args.expect_source_influence
if args.output:
    args.output.write_text(json.dumps(result, indent=2), encoding='utf-8')
print(json.dumps(result, indent=2))
