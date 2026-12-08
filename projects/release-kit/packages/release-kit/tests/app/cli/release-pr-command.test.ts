import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ConfigProvider, Effect, Exit, Option, Record, Ref, Struct } from 'effect';
import { Command } from 'effect/cli';

import { releasePrCommand } from '#src/app/cli/release-pr-command.ts';
import { pendingWorld, widgetsChangeset } from '#tests/helpers/release-pr-scenario.ts';
import { factsOf, JOB_ENV, widgetsRepository } from '#tests/helpers/release-scenario.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * `release-pr` on its own, run on the given arguments.
 */
const releasePr = Command.runWith(releasePrCommand, {
  version: '0.0.0',
});

layer(NodeServices.layer)('release-kit release-pr', (it) => {
  it.effect('opens the release pull request and reports its number as the job output', () => {
    return Effect.gen(function* () {
      const world = yield* pendingWorld([widgetsChangeset('flat-widgets', 'minor', 'Widgets fold flat.')]);
      const configFile = yield* widgetsRepository('1.2.0');

      const exit = yield* releasePr(['--config', configFile]).pipe(inWorld(world, 'run-1'), Effect.provideService(ConfigProvider.ConfigProvider, JOB_ENV), Effect.exit);

      assert.isTrue(Exit.isSuccess(exit));
      const facts = yield* factsOf(world);
      assert.lengthOf(facts.pullRequests, 1);
      const state = yield* Ref.get(world.state);
      const outputs = Option.map(Record.get(state.reports, 'run-1'), Struct.get('outputs'));

      assert.deepStrictEqual(
        outputs,
        Option.some({
          'pull-request': '1',
        }),
      );
    });
  });
});
