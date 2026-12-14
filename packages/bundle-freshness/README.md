# @microeinhundert/bundle-freshness

The guard that keeps a kit's tests from running on a stale `dist/`: it hashes what a bundle is built from (the kit's own sources and the workspace packages it bundles), writes the hashes beside the bundle (`dist/sources.sha256`), compares them before the tests run and builds under a lock, so that runs that start together build once. The package is private; a kit takes it as a devDependency and never imports it at runtime.

## Usage

The package has one entry, `.`, the barrel `src/app/bundle-freshness.ts`: import everything from `@microeinhundert/bundle-freshness`. A kit describes itself with a `BundleConfig`:

```ts
import type { BundleConfig } from '@microeinhundert/bundle-freshness';

export const BUNDLE: BundleConfig = {
  buildAdvice: 'so run `npm run build`.',
  bundledWorkspaces: ['@microeinhundert/effect-kit'],
  entry: 'dist/cli.mjs',
  noBuildVariable: 'MY_KIT_TEST_NO_BUILD',
  ownSources: ['src', 'package.json', 'vite.config.ts'],
};
```

## Reference

| Module under `src/`                 | Gives                                                                                                                                   |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/lib/source-hashes.ts`       | The inputs of a bundle and the manifest fields its hashes cover (`sourceHashes`, `bundledSources`)                                      |
| `shared/lib/recorded-sources.ts`    | A bundling step with `dist/sources.sha256` beside its bundle: the hashes read before the step, written after it (`withRecordedSources`) |
| `shared/lib/write-source-hashes.ts` | The write of `dist/sources.sha256` from the sources as they are at the call (`writeSourceHashes`); a build uses `withRecordedSources`   |
| `shared/lib/build-bundle.ts`        | A kit's build: `vp pack` and the hashes, staged, under the build lock, swapped in once the lock is still held                           |
| `shared/lib/pack.ts`                | `vp pack` into a folder (`pack`, with `packEnvironment`)                                                                                |
| `shared/lib/staged-build.ts`        | A build into a sibling folder, swapped in after the check of the lock (`buildInStaging`)                                                |
| `shared/lib/bundle-problem.ts`      | What is wrong with a bundle: not built, or built from other sources                                                                     |
| `shared/lib/ensure-built.ts`        | Runs a build unless the bundle is current, under the lock, and does nothing where the kit switches it off                               |
| `shared/lib/build-if-stale.ts`      | A kit's `pretest` step                                                                                                                  |
| `shared/lib/bundle-setup.ts`        | The build and the stale-bundle text of a kit's Vitest global setup                                                                      |
| `shared/lib/run-build.ts`           | Runs the build command, passing the lock's token on                                                                                     |
| `shared/lib/build-lock*.ts`         | The build lock                                                                                                                          |
| `shared/model/pack-failures.ts`     | `PackFailed`, `BundledWorkspaceMissing` and `withBuildFailureReport`                                                                    |

## Development

`npm run test`, `npm run test:models` (the lock's model checks), `npm run typecheck` and `npm run lint` in this folder; see [`AGENTS.md`](AGENTS.md).
