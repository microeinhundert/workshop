import { Array, Effect, Schema } from 'effect';
import { ChildProcess } from 'effect/process';

import { packagePath, sitePath } from '#src/package-paths.ts';
import { type Scenario, ScenarioJsonSchema } from '#src/scenarios/scenario.ts';
import { seedEnvironment, type SeedTarget } from '#src/seeding/seed-environment.ts';
import { requireSuccess, runTool, TOOL_SHUTDOWN_GRACE } from '#src/tools/tool-run.ts';

/**
 * The Vitest configuration of a seeding run, in this package.
 */
const SEED_CONFIG = 'src/seeding/seed.vitest.config.ts';

/**
 * Vite+'s executable, which npm puts on the `PATH` of every script from the workspace's `node_modules/.bin`.
 */
const VP = 'vp';

/**
 * Writes a scenario as the JSON the seeding run reads.
 */
const encodeScenario = Schema.encodeEffect(ScenarioJsonSchema);

/**
 * Seeds the running dev server with a scenario. The scenario is built by the Site's own test helpers, which run
 * under the Site's Vitest and write through the app, so the state is one the app itself produced. An empty scenario
 * starts nothing.
 */
export const seedSite = Effect.fn('seedSite')(function* (target: SeedTarget, scenario: Scenario) {
  if (Array.isReadonlyArrayEmpty(scenario)) {
    return;
  }

  const config = yield* packagePath(SEED_CONFIG);
  const cwd = yield* sitePath('.');
  const scenarioJson = yield* Effect.orDie(encodeScenario(scenario));

  const command = ChildProcess.make(VP, ['test', '--config', config], {
    cwd,
    env: seedEnvironment(target, scenarioJson),
    extendEnv: true,
    forceKillAfter: TOOL_SHUTDOWN_GRACE,
  });

  yield* Effect.flatMap(runTool('the seeding', command), requireSuccess);
});
