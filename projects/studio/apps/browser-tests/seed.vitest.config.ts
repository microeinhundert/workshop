import siteConfig from '@microeinhundert/studio-site/vite.config.ts';
import { Result } from 'effect';
import { Url } from 'effect/http';

/**
 * The module that builds the scenario, which the seeding run executes as its only test file.
 */
const SEED_RUNNER = Result.getOrThrow(Url.fromString('src/features/seeding/lib/seed-runner.ts', import.meta.url)).pathname;

/**
 * The repository root, which holds both this package and the Site.
 */
const REPOSITORY = Result.getOrThrow(Url.fromString('../../../..', import.meta.url)).pathname;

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
