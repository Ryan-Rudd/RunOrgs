import { build } from 'esbuild'
await build({
  entryPoints: {
    main: 'electron/main.ts',
    preload: 'electron/preload.ts',
    runorgsd: 'electron/runtime/runorgsd.ts',
  },
  platform: 'node',
  external: ['electron'],
  format: 'cjs',
  target: 'node22',
  bundle: true,
  outdir: 'dist-electron',
  outExtension: { '.js': '.cjs' },
})
