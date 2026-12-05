(async () => {
  if (new URLSearchParams(location.search).get('ha3dRenderingDebug') !== '1') {
    throw new Error('Open HA with ha3d_v2=1&ha3dRenderingDebug=1 first');
  }
  const runtime = window.ha3dV2Preview;
  if (!runtime) throw new Error('Open V2 Preview and wait for the house first');
  const find = (root, selector) => {
    const match = root.querySelector(selector);
    if (match) return match;
    for (const element of root.querySelectorAll('*')) {
      if (element.shadowRoot) {
        const nested = find(element.shadowRoot, selector);
        if (nested) return nested;
      }
    }
    return null;
  };
  const panel = find(document, 'ha3d-dashboard-panel');
  const scope = panel?.shadowRoot ?? document;
  const canvas = scope.querySelector('canvas[aria-label="PlayCanvas house preview"]');
  if (!canvas) throw new Error('V2 canvas not found');
  const digest = async (input) => {
    const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
    if (globalThis.crypto?.subtle) {
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
        .map((value) => value.toString(16).padStart(2, '0')).join('');
    }
    // HA can use a plain HTTP LAN origin, where Web Crypto is unavailable.
    const data = new Uint8Array(bytes);
    const padded = new Uint8Array(Math.ceil((data.length + 9) / 64) * 64);
    padded.set(data);
    padded[data.length] = 0x80;
    const view = new DataView(padded.buffer);
    view.setUint32(padded.length - 8, Math.floor(data.length / 0x20000000));
    view.setUint32(padded.length - 4, data.length * 8);
    const constants = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    const state = new Uint32Array([
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ]);
    const words = new Uint32Array(64);
    const rotate = (n, bits) => (n >>> bits) | (n << (32 - bits));
    for (let offset = 0; offset < padded.length; offset += 64) {
      for (let i = 0; i < 16; i++) words[i] = view.getUint32(offset + i * 4);
      for (let i = 16; i < 64; i++) {
        const x = words[i - 15], y = words[i - 2];
        words[i] = words[i - 16] + (rotate(x, 7) ^ rotate(x, 18) ^ (x >>> 3))
          + words[i - 7] + (rotate(y, 17) ^ rotate(y, 19) ^ (y >>> 10));
      }
      let [a, b, c, d, e, f, g, h] = state;
      for (let i = 0; i < 64; i++) {
        const sum = h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25))
          + ((e & f) ^ (~e & g)) + constants[i] + words[i];
        const majority = ((a & b) ^ (a & c) ^ (b & c))
          + (rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22));
        h = g; g = f; f = e; e = (d + sum) >>> 0;
        d = c; c = b; b = a; a = (sum + majority) >>> 0;
      }
      for (const [i, value] of [a, b, c, d, e, f, g, h].entries()) state[i] += value;
    }
    return Array.from(state).map((value) => value.toString(16).padStart(8, '0')).join('');
  };
  const snapshot = runtime.snapshot();
  const rect = canvas.getBoundingClientRect();
  const projectId = canvas.dataset.runtimeKey?.replace(/:\d+$/, '');
  const report = {
    schema: 'ha3d-render-parity-1',
    capturedAt: new Date().toISOString(),
    executedPanel: window.ha3dFrontendBuild ?? null,
    configuredVersion: panel?.panel?.config?.version ?? null,
    runtime: {
      engine: snapshot.engine,
      backend: snapshot.backend,
      quality: snapshot.quality,
      presentation: snapshot.presentation ?? null,
      lightingModel: snapshot.lightingModel,
      lights: {
        mode: snapshot.lights.mode, test: snapshot.lights.test,
        active: snapshot.lights.active, real: snapshot.lights.real,
        mood: snapshot.lights.mood, singleIndex: snapshot.lights.singleIndex,
        windowLight: snapshot.lights.windowLight,
        localShadowLights: snapshot.lights.localShadowLights,
        shadowMaps: snapshot.lights.shadowMaps,
      },
      camera: snapshot.camera,
      resolution: snapshot.resolution,
      antialiasSamples: snapshot.antialiasSamples,
      context: snapshot.context,
      sceneHashAtLoad: snapshot.sceneHash,
      objectsAtLoad: snapshot.objects,
      hardware: snapshot.hardware,
      materialAudit: 'Not exposed by installed local.18/.19 runtime; source GLB below is not the assigned runtime material',
      exposureAmbientToneMapping: 'Not exposed by installed runtime; infer only after verifying executing V2 source',
    },
    viewport: {
      window: [innerWidth, innerHeight], devicePixelRatio,
      canvasCss: [rect.width, rect.height],
    },
    ui: Object.fromEntries(Array.from(scope.querySelectorAll('select[aria-label]'))
      .filter((element) => ['Visual style', 'Quality', 'Lights', 'Light test', 'Scene mood'].includes(element.getAttribute('aria-label')))
      .map((element) => [element.getAttribute('aria-label'), element.value])),
    runtimeFunctionSha256: {},
    resources: [],
    artifacts: null,
    limitations: [
      'Resource SHA256 is a fresh no-store response, not proof of bytes already executed. Save V2 from DevTools Sources as well.',
      'Function fingerprints are sampled from executing closures; they do not hash every closed-over helper or palette.',
      'Manifest SHA256 is freshly fetched; local.18/.19 snapshots retain only the GLB hash from initial loading.',
      'No project names, entity IDs, raw mesh IDs, tokens, model bytes or full project records are exported.',
    ],
  };
  for (const [key, value] of Object.entries(runtime)) {
    if (typeof value === 'function') report.runtimeFunctionSha256[key] = await digest(value.toString());
  }
  const entries = performance.getEntriesByType('resource').filter((entry) => {
    const url = new URL(entry.name);
    return url.origin === location.origin && /\/ha3d-(panel|v2-preview)\.js$/.test(url.pathname);
  });
  for (const entry of entries) {
    const row = { file: new URL(entry.name).pathname.split('/').pop(), initiator: entry.initiatorType };
    try {
      const response = await fetch(entry.name, { cache: 'no-store' });
      row.status = response.status;
      if (response.ok) {
        const bytes = await response.arrayBuffer();
        row.freshResponseSha256 = await digest(bytes);
        row.bytes = bytes.byteLength;
        row.cacheControl = response.headers.get('cache-control');
      }
    } catch {
      row.error = 'Cannot read same-origin JS response';
    }
    report.resources.push(row);
  }
  if (projectId && panel?.hass?.fetchWithAuth) {
    try {
      const response = await panel.hass.fetchWithAuth(
        `/api/ha_3d_dashboard/v2-preview/${encodeURIComponent(projectId)}/manifest.json`, { cache: 'no-store' });
      if (!response.ok) throw new Error('Manifest unavailable');
      const bytes = await response.arrayBuffer();
      const manifest = JSON.parse(new TextDecoder().decode(bytes));
      const project = await panel.hass.callWS({ type: 'ha_3d_dashboard/project/get', project_id: projectId });
      report.artifacts = {
        projectIdSha256: await digest(projectId),
        liveRevision: project.revision,
        manifestRevision: manifest.source.revision,
        sourceExportSha256: manifest.source.sha256,
        projectMatches: manifest.source.id === projectId && project.revision === manifest.source.revision,
        freshManifestSha256: await digest(bytes),
        declaredGlbSha256: manifest.glb.sha256,
        declaredGlbBytes: manifest.glb.bytes,
        runtimeGlbMatches: snapshot.sceneHash === manifest.glb.sha256,
        semanticIdsSha256: await digest(JSON.stringify(manifest.objects.map((o) => [o.id, o.type]).sort())),
        objects: manifest.objects.length, rooms: manifest.rooms.length,
        sourceEmitters: manifest.emitters.length,
        lampStates: manifest.emitters.map((source, index) => {
          const state = panel.hass.states[source.entityId];
          const attributes = state?.attributes ?? {};
          return {
            index,
            state: ['on', 'off', 'unavailable', 'unknown'].includes(state?.state) ? state.state : 'missing',
            attributes: Object.fromEntries(
              ['brightness', 'rgb_color', 'rgbw_color', 'rgbww_color', 'color_temp_kelvin', 'color_temp', 'hs_color', 'color_mode']
                .filter((key) => attributes[key] !== undefined).map((key) => [key, attributes[key]])),
          };
        }),
      };
      const glbResponse = await panel.hass.fetchWithAuth(
        `/api/ha_3d_dashboard/v2-preview/${encodeURIComponent(projectId)}/scene.glb`, { cache: 'no-store' });
      if (!glbResponse.ok) throw new Error('GLB unavailable');
      const glb = await glbResponse.arrayBuffer();
      report.artifacts.freshGlbSha256 = await digest(glb);
      report.artifacts.freshGlbBytes = glb.byteLength;
      const view = new DataView(glb);
      const jsonLength = view.getUint32(12, true);
      if (view.getUint32(0, true) !== 0x46546c67 || 20 + jsonLength > glb.byteLength) throw new Error('Invalid GLB');
      const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLength)));
      report.artifacts.sourceGlb = {
        meshes: json.meshes?.length ?? 0,
        primitives: (json.meshes ?? []).reduce((sum, mesh) => sum + mesh.primitives.length, 0),
        materials: json.materials?.length ?? 0, textures: json.textures?.length ?? 0,
        meshIdsSha256: await digest(JSON.stringify((json.nodes ?? []).filter((n) => n.mesh !== undefined).map((n) => [n.name, n.mesh]).sort())),
        materialSlotsSha256: await digest(JSON.stringify((json.meshes ?? []).map((m) => m.primitives.map((p) => p.material ?? null)))),
      };
      const current = await panel.hass.callWS({ type: 'ha_3d_dashboard/project/get', project_id: projectId });
      report.artifacts.revisionStableDuringCapture = current.revision === project.revision;
      report.artifacts.runtimeStillCurrent = window.ha3dV2Preview === runtime;
    } catch {
      report.artifactError = 'Authenticated artifact capture incomplete; no raw error or project data exported';
    }
  }
  const overlay = document.createElement('section');
  overlay.id = 'ha3d-parity-diagnostic';
  overlay.style.cssText = 'position:fixed;inset:12px;z-index:2147483647;background:#18221f;color:white;padding:16px;font:14px system-ui;display:flex;flex-direction:column;gap:12px';
  const title = document.createElement('strong');
  title.textContent = 'HA3D parity diagnostic — Ctrl+A / Ctrl+C in the text box, or Save JSON';
  const text = document.createElement('textarea');
  text.setAttribute('aria-label', 'Parity diagnostic JSON');
  text.readOnly = true;
  text.style.cssText = 'flex:1;min-height:0;width:100%;box-sizing:border-box;font:12px monospace';
  text.value = JSON.stringify(report, null, 2);
  const save = document.createElement('button');
  save.textContent = 'Save parity JSON';
  save.onclick = () => {
    const url = URL.createObjectURL(new Blob([text.value], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ha3d-parity.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const close = document.createElement('button');
  close.textContent = 'Close';
  close.onclick = () => overlay.remove();
  scope.querySelector('#ha3d-parity-diagnostic')?.remove();
  overlay.append(title, text, save, close);
  (panel?.shadowRoot ?? document.body).append(overlay);
  window.ha3dParityDiagnostic = report;
  text.focus();
  text.select();
})();
