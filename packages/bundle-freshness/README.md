# @microeinhundert/bundle-freshness

This package keeps the tests of a kit from running on an old `dist/`. It hashes the sources of a bundle: the kit's own files and the workspace packages that it bundles. It writes the hashes to `dist/sources.sha256` and compares them before the tests run. If the bundle is old, it builds it. A lock makes sure that runs which start together build only once. The package is private.

## Usage

In a kit, add the package as a devDependency and do not import it at runtime. Describe the kit with a `BundleConfig`:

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

### Running a kit's suites without writing into the checkout

`npm run test` of a kit builds a missing or old `dist/` first. `npx vp test` does the same in its global setup. To prevent this build, set the no-build variable of the kit in the kit's folder. Its name is the `noBuildVariable` of the `BundleConfig` (`tooling/pack/bundle-config.ts` of the kit):

```sh
<KIT>_TEST_NO_BUILD=true npm run test
```

Use this for a read-only agent, or for a checkout whose build fails.

- If the bundle is old, the tests that run the bundled bin fail with `dist is not current, run build` and the sources that changed. They are not skipped, so no run passes on an old build.
- The run still writes the caches of Vitest, which git ignores: `node_modules/.vitest-cache` at the root and `node_modules/.vite/` in the package.
- The tests write only into temporary folders.

## Development

`npm run test:model-checks` checks the model of the lock. Contributors read [`AGENTS.md`](AGENTS.md).
