import { build } from 'esbuild'
await build({
  entryPoints: ['electron/main.ts', 'electron/preload.ts'],
  platform: 'node',
  external: ['electron'],
  format: 'cjs',
  target: 'node22',
  bundle: true,
  outdir: 'dist-electron',
  outExtension: { '.js': '.cjs' },
})
