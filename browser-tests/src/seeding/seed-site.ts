import { Effect } from 'effect';
import { ChildProcess } from 'effect/process';

import { packagePath, sitePath } from '#src/package-paths.ts';
import type { ScenarioName } from '#src/scenarios/scenario-names.ts';
import { seedEnvironment } from '#src/seeding/seed-environment.ts';
import { requireSuccess, runTool } from '#src/tools/tool-run.ts';

/**
 * The Vitest configuration of a seeding run, in this package.
 */
const SEED_CONFIG = 'src/seeding/seed.vitest.config.ts';

/**
 * The Site's Vite+ executable, in the Site package.
 */
const SITE_VP = 'node_modules/.bin/vp';

/**
 * Seeds the running dev server with a scenario. The scenario is built by the Site's own test helpers, which run
 * under the Site's Vitest and write through the app, so the state is one the app itself produced.
 */
export const seedSite = Effect.fn('seedSite')(function* (siteOrigin: string, scenario: ScenarioName) {
  const vp = yield* sitePath(SITE_VP);
  const config = yield* packagePath(SEED_CONFIG);
  const cwd = yield* sitePath('.');

  const command = ChildProcess.make(vp, ['test', '--config', config], {
    cwd,
    env: seedEnvironment(siteOrigin, scenario),
    extendEnv: true,
  });

  yield* Effect.flatMap(runTool(`seeding of ${scenario}`, command), requireSuccess);
});
