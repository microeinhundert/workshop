import { WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Schema } from 'effect';
import { ChildProcess } from 'effect/process';

import { type Scenario, ScenarioJsonSchema } from '#src/features/scenarios/model/scenario.ts';
import { seedEnvironment, type SeedTarget } from '#src/features/seeding/model/seed-environment.ts';
import { checkSuccess, runTool } from '#src/shared/api/tool-run.ts';
import { packagePath, sitePath } from '#src/shared/lib/package-paths.ts';
import { VP } from '#src/shared/model/vite-plus.ts';

/**
 * The Vitest configuration of a seeding run, in this package.
 */
const SEED_CONFIG = 'seed.vitest.config.ts';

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
    forceKillAfter: WRITE_GRACE,
    stdin: 'ignore',
  });

  // No deadline of its own: the seeding takes as long as its scenario. `run` bounds the run with its `--time-limit`;
  // `capture`, `e2e` and `serve` run what the person asked for, and Ctrl-C stops them.
  yield* Effect.flatMap(runTool('the seeding', command, Duration.infinity), checkSuccess);
});
