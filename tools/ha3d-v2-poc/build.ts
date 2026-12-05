import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const here = import.meta.dir
const out = resolve(here, '../../dist/ha3d-v2-poc/web')
await mkdir(out, { recursive: true })
for (const [entry, name] of [['compiler.tsx', 'compiler.js'], ['compare.mjs', 'compare.js']]) {
  const child = Bun.spawn([process.execPath, 'build', resolve(here, entry), '--target', 'browser', '--format', 'esm', '--outfile', resolve(out, name), '--minify', '--tsconfig-override', resolve(here, 'tsconfig.json'), '--define', 'process.env.NODE_ENV="production"', '--define', 'process.env.NEXT_PUBLIC_ASSETS_CDN_URL=window.location.origin'], { cwd: resolve(here, '../..'), stdout: 'inherit', stderr: 'inherit' })
  if (await child.exited !== 0) throw new Error(`Build failed: ${entry}`)
}
for (const file of ['compiler.html', 'index.html', 'preview.html']) await writeFile(resolve(out, file), await readFile(resolve(here, file)))
console.info(out)
