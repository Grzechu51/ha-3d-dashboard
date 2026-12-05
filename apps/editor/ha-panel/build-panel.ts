import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/postcss'
import postcss, { type AcceptedPlugin } from 'postcss'

const here = dirname(fileURLToPath(import.meta.url))
const outputDir = resolve(here, '../../../custom_components/ha_3d_dashboard/frontend')
const jsEntry = resolve(here, 'ha3d-panel.ts')
const previewEntry = resolve(here, '../components/ha3d/ha3d-v2-preview.tsx')
const compilerEntry = resolve(here, 'ha3d-scene-compiler.tsx')
const responseWorkerEntry = resolve(here, 'ha3d-response-worker.ts')
const tsconfig = resolve(here, 'tsconfig.build.json')
const cssSource = resolve(here, '../app/globals.css')
const cssOutput = resolve(outputDir, 'ha3d-panel.css')
const jsOutput = resolve(outputDir, 'ha3d-panel.js')
const assetSource = resolve(here, '../public/ha3d-assets')
const staticAssetDirectories = ['icons', 'material', 'ha3d-assets']
const browserProcessPrelude = `;var process = (globalThis.process ??= { env: {} });
process.env ??= {};
process.env.NODE_ENV ??= 'production';`

await rm(outputDir, { recursive: true, force: true })
await mkdir(outputDir, { recursive: true })

for (const entry of [jsEntry, previewEntry, compilerEntry, responseWorkerEntry]) {
  const exitCode = await new Promise<number>((resolveExit, reject) => {
    const child = spawn(
      'bun',
      [
        'build',
        entry,
        '--target',
        'browser',
        '--format',
        'esm',
        '--tsconfig-override',
        tsconfig,
        '--outdir',
        outputDir,
        '--minify',
        '--define',
        'process.env.NODE_ENV="production"',
        '--define',
        'process.env.NEXT_PUBLIC_ASSETS_CDN_URL=window.location.origin',
      ],
      {
        cwd: resolve(here, '..'),
        stdio: 'inherit',
      },
    )

    child.once('error', reject)
    child.once('close', (code) => resolveExit(code ?? 1))
  })

  if (exitCode !== 0) process.exit(exitCode)
}

const previewBundle = await readFile(resolve(outputDir, 'ha3d-v2-preview.js'), 'utf8')
const responseWorkerBundle = await readFile(resolve(outputDir, 'ha3d-response-worker.js'), 'utf8')
if (
  previewBundle.includes('ItemLightSystem') ||
  previewBundle.includes('@react-three/fiber') ||
  previewBundle.includes('WebGLRenderer')
)
  throw new Error('V2 preview contains a V1 renderer dependency')

const browserBundle = await readFile(jsOutput, 'utf8')
const nextImageRuntimeMarkers = ['/_next/image', 'Image with src']
const leakedNextImageMarkers = nextImageRuntimeMarkers.filter((marker) =>
  browserBundle.includes(marker),
)
if (leakedNextImageMarkers.length > 0) {
  throw new Error(
    `[ha3d-panel] standalone bundle still contains next/image runtime marker(s): ${leakedNextImageMarkers.join(', ')}`,
  )
}

const processEnvReferences = browserBundle.split('process.env').length - 1
const iconReferences = browserBundle.split('/icons/').length - 1
const materialReferences = browserBundle.split('/material/').length - 1
const manifest = JSON.parse(await readFile(resolve(outputDir, '../manifest.json'), 'utf8')) as {
  version: string
}
const iconAssetPath = `/ha3d_static_build/${manifest.version}/icons/`
const browserBundleForHa = browserBundle
  .replaceAll('/icons/', iconAssetPath)
  .replaceAll('/material/', '/ha3d_static/material/')
  .replaceAll('/ha3d-assets/', '/ha3d_static/ha3d-assets/')
console.info(
  `[ha3d-panel] injected browser process.env shim; bundle contains ${processEnvReferences} process.env reference(s)`,
)
console.info(`[ha3d-panel] rewrote ${iconReferences} /icons/ reference(s) to ${iconAssetPath}`)
console.info(
  `[ha3d-panel] rewrote ${materialReferences} /material/ reference(s) to /ha3d_static/material/`,
)

const css = await readFile(cssSource, 'utf8')
const tailwindPlugin = tailwindcss() as unknown as AcceptedPlugin
const processed = await postcss([tailwindPlugin]).process(css, {
  from: cssSource,
  to: cssOutput,
})
const stylesheet = processed.css
  .replaceAll('/icons/', iconAssetPath)
  .replaceAll('/material/', '/ha3d_static/material/')
const compilerBundle = `${browserProcessPrelude}\n${(
  await readFile(resolve(outputDir, 'ha3d-scene-compiler.js'), 'utf8')
)
  .replaceAll('/icons/', iconAssetPath)
  .replaceAll('/material/', '/ha3d_static/material/')}`
const compilerHtml =
  '<!doctype html><html><head><meta charset="utf-8"><title>HA3D scene conversion</title><link rel="stylesheet" href="./ha3d-panel.css"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}</style></head><body class="dark"><script type="module" src="./ha3d-scene-compiler.js"></script></body></html>'
for (const directory of staticAssetDirectories)
  await cp(resolve(here, '../public', directory), resolve(outputDir, directory), {
    recursive: true,
  })
const assetHashes: [string, string][] = []
for (const file of (await readdir(assetSource, { recursive: true })).sort()) {
  const path = resolve(assetSource, file)
  if ((await stat(path)).isFile())
    assetHashes.push([
      file.replaceAll('\\', '/'),
      createHash('sha256')
        .update(await readFile(path))
        .digest('hex'),
    ])
}
const buildId = createHash('sha256')
  .update(`${browserProcessPrelude}\n`)
  .update(browserBundleForHa)
  .update('\0')
  .update(stylesheet)
  .update('\0')
  .update(previewBundle)
  .update('\0')
  .update(responseWorkerBundle)
  .update('\0')
  .update(compilerBundle)
  .update('\0')
  .update(compilerHtml)
  .update(JSON.stringify(assetHashes))
  .digest('hex')
for (const marker of ['__HA3D_FRONTEND_VERSION__', '__HA3D_FRONTEND_BUILD_ID__']) {
  if (browserBundleForHa.split(marker).length !== 2)
    throw new Error(`Expected one frontend build marker: ${marker}`)
}
const identifiedBundle = browserBundleForHa
  .replace('__HA3D_FRONTEND_VERSION__', manifest.version)
  .replace('__HA3D_FRONTEND_BUILD_ID__', buildId)
const identifiedOutput = `${jsOutput}.identified`
await writeFile(identifiedOutput, `${browserProcessPrelude}\n${identifiedBundle}`)
await rename(identifiedOutput, jsOutput)
await writeFile(cssOutput, stylesheet)
const compilerOutput = resolve(outputDir, 'ha3d-scene-compiler.js')
await writeFile(`${compilerOutput}.identified`, compilerBundle)
await rename(`${compilerOutput}.identified`, compilerOutput)
await writeFile(resolve(outputDir, 'ha3d-scene-compiler.html'), compilerHtml)
console.info(`[ha3d-panel] executed build identity: ${manifest.version} / ${buildId}`)

for (const file of (await readdir(outputDir)).sort()) {
  const path = resolve(outputDir, file)
  const info = await stat(path)
  if (info.isFile()) console.info(`[ha3d-panel] /${file} ${info.size} bytes`)
}
