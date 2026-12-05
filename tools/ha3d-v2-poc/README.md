# HA3D V2 architecture POC

The original isolated comparison uses PlayCanvas 2.23.2 and Three.js 0.186.1.
Its POC checkpoints left V1 sources, project persistence, HA WebSocket API and
release packaging unchanged. The later V2-1 preview reuses these private artifacts
and this harness; its installation and acceptance report are linked below.
Generated files stay in ignored `dist/ha3d-v2-poc`; do not publish a private house.

From the repository root (Bun 1.3.12, Python 3.13):

```powershell
npm install --prefix tools/ha3d-v2-poc --ignore-scripts --no-audit --no-fund
bun tools/ha3d-v2-poc/build.ts
bun test tools/ha3d-v2-poc/poc.test.ts
python tools/ha3d-v2-poc/serve.py --project C:/path/to/stored-project.json --port 0
```

Open the printed loopback URL. Wait for Geometry ready and compile. The compiler
uses the existing Pascal portable exporter, retaining prepared world transforms,
CSG openings, material slots, model textures, node identities and animation clips.
Missing source normals are generated on owned export geometry. An unresolved AO
UV channel is copied from the primary material UV with an explicit manifest warning.
Both renderers load exactly the same GLB, verified by SHA-256.
The POC adapter removes invisible door/window selection cutouts and wall collision proxies from the
owned export clone, while retaining hidden structural identities. Clear glass
retains its transmission material and does not cast an opaque shadow in either engine.

Open `/?engine=playcanvas` and `/?engine=three` separately. Keep the measured page
visible and click Run comparison suite. The physical six-source house and the
additional ten labelled stress sources are distinguished in the evidence. Do not
treat the four/no-shadow diagnostic as acceptable indoor occlusion.

The native lamp photometry/falloff and ACES implementations differ. Equal input
settings do not establish equal light output or a colorimetric quality ranking.
GPU times use actual non-disjoint WebGL2 timer queries when available. CPU time
means update and render submission, not processor utilization. Triangle counters
include repeated shadow passes and use the same GL draw instrumentation in both engines.

Optional offline preparation:

```powershell
node tools/ha3d-v2-poc/prepare-uv2.mjs
```

This creates a separate GLB with lightmap UVs using glTF-Transform and watlas.
A triangle fingerprint verifies preservation of positions, normals and primary
material UVs. It does not bake any Home Assistant ON/OFF state or perform GI.
`node tools/ha3d-v2-poc/audit-occluders.mjs` checks ceiling rays, window clearances
and emitter-pair intersections in the shared geometry. It is a geometry audit,
not proof of every GPU shadow or room-to-room path.

Open `/?engine=playcanvas&uv2=1` and click Bake static sun and AO for the native
daytime lightmap experiment. It combines baked direct sun / environment AO with
dynamic HA lamps. It is an engine capability test on the desktop, not the proposed
production offline Cycles pipeline. Reload before changing the baked environment
or swapping scenes. Native cached shadows are only valid while their casters and
light transforms remain unchanged; a production adapter must invalidate them.

Run supplemental checks measures native six-source shadow caching, ON/OFF to a
second animation frame, and a same-asset scene reparse / swap to first submission.
These are CPU-side latency measurements, not display presentation timestamps.

Only the browser compiler loads V1 viewer code. The comparison renderer imports
neither Viewer nor ItemLightSystem; its only V1 dependency is pure HA color parsing.
No Home Assistant connection or token is required. Remote catalog GLBs are loaded
by the compiler; the renderer then uses the embedded local GLB.

## V2-1 production module preview

See [installation, device checklist and results](../../docs/ha3d/v2-dashboard-preview.md).
Use the existing `dist/ha3d-v2-poc/scene.glb` and `manifest.json`; no comparison or
recompile is necessary when they still match the selected HA project revision.

```powershell
node apps/editor/ha-panel/build-panel.ts
python -B tools/ha3d-v2-poc/prepare-preview.py
python -B tools/ha3d-v2-poc/serve.py --port 8780
```

Open `http://127.0.0.1:8780/preview.html?ha3d_v2=1`. Run V2 checks exercises the
actual generated V2 module on the unchanged GLB: four profiles, REAL/STRESS,
individual surface contributions, colors, cache, camera return and context recovery.
Results stay in ignored `dist/ha3d-v2-poc/v2-preview.json`. Measure can record 5–10
minutes and export a local JSON report. Toggle fixture HA states updates the state
adapter without writing a project or invoking HA services.

Add `native=1` to exercise the real panel module, project picker and lazy V2 host.
The HA transport is a read-only local fixture; this does not validate authentication
middleware or a live HA connection. Without `ha3d_v2=1`, the preview button is absent.
The optional `v1=1` smoke reuses the existing four-node replay, which must be copied
from `dist/audit/vr1b-zip-preview/project.json` to `dist/ha3d-v2-poc/v1-smoke.json`.

To test a ZIP verbatim, extract it into an ignored directory and pass the absolute
path of its `custom_components/ha_3d_dashboard/frontend` as `--frontend`. The server
binds loopback only; private artifacts must be installed under `/config/ha3d_v2_preview`
and served by the authenticated integration endpoint for real HA/device testing.
