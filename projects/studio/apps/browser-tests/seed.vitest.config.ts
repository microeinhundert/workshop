import { NodeServices } from '@effect/platform-node';
import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import siteConfig from '@microeinhundert/studio-site/vite.config.ts';
import { Effect, Path } from 'effect';

/**
 * The module that builds the scenario, which the seeding run executes as its only test file.
 */
const SEED_RUNNER = await Effect.map(Path.Path, (path) => {
  return path.join(import.meta.dirname, 'src/features/seeding/lib/seed-runner.ts');
}).pipe(Effect.provide(NodeServices.layer), Effect.runPromise);

/**
 * The repository root, which holds both this package and the Site.
 */
const REPOSITORY = await workspaceRoot(import.meta.dirname).pipe(Effect.provide(NodeServices.layer), Effect.runPromise);

/**
 * The Site's own Vitest configuration with the seed runner as its only test file. Vitest runs in the Site, so the
 * Site's test helpers resolve as in the Site's suites; the modules of this package share the Site's `effect`.
 */
const SEED_CONFIG = {
  ...siteConfig,
  resolve: {
    ...siteConfig.resolve,
    dedupe: ['effect', '@effect/vitest'],
  },
  server: {
    fs: {
      allow: [REPOSITORY],
    },
  },
  test: {
    ...siteConfig.test,
    dir: REPOSITORY,
    include: [SEED_RUNNER],
  },
};

export default SEED_CONFIG;
