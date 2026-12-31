/* build.mjs ROOT OUT MODE [ORDER]: the small program as build-daemon-jit-runtime.mjs makes it, with a recorder or another order. */
import { join } from 'node:path'
const [, , ROOT, out, mode, order] = process.argv
const at = (p) => import(join(ROOT, 'config/scripts/desktop-build', p))
if (mode === 'merge') {
  const { mergePortableAotOrderFiles } = await at('bun-aot-order-file.mjs')
  console.log(mergePortableAotOrderFiles(process.argv.slice(5), out))
} else {
  const { bunAotDaemonTrimRemove, runBunAotBuild } = await at('bun-aot-compile.mjs')
  const { BUN_AOT_TSCONFIG } = await at('bun-aot-typed-source.mjs')
  const r = runBunAotBuild(
    join(ROOT, 'node_modules/.bin/bun'),
    {
      entrypoints: [join(ROOT, 'config/scripts/desktop-build/orca-daemon-runtime-bun-entry.ts')],
      minify: true,
      format: 'esm',
      conditions: ['orca-source'],
      tsconfig: BUN_AOT_TSCONFIG,
      define: { __ORCA_BUN_AOT__: 'true', __ORCA_DAEMON_VERSION__: JSON.stringify(process.env.V) },
      external: ['electron', 'node-pty', '@parcel/watcher', 'fsevents', 'cpu-features'],
      compile: {
        outfile: out,
        aot: true,
        ...(mode === 'record'
          ? { aotRecordOrder: true }
          : {
              aotOrder: order || join(ROOT, 'config/scripts/desktop-build/orca-daemon-aot.order')
            }),
        autoloadDotenv: false,
        autoloadBunfig: false,
        functionSource: false,
        disallowCodeGenerationFromStrings: 'strict',
        trim: { remove: bunAotDaemonTrimRemove('linux') }
      }
    },
    ROOT
  )
  process.exit(r.status ?? 1)
}
