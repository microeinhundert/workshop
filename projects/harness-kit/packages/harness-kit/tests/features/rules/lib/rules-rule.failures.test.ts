import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, Path, Ref } from 'effect';

import { RULES_CONSTRUCTOR } from '#src/features/rules/lib/rules-constructor.ts';
import { DryRun, DryRunDrift } from '#src/shared/lib/dry-run.ts';
import { rulesStart } from '#tests/helpers/rules-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('RULES_CONSTRUCTOR when the sync cannot finish', (it) => {
  it.effect('a rules folder that cannot be read leaves the rules unsynced and says why', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const harness = yield* temporaryDirectory({
        rules: 'a file where a folder belongs\n',
      });

      const cwd = yield* temporaryDirectory();

      const context = yield* rulesStart(
        {
          sources: [
            {
              from: path.join(harness, 'rules'),
              scope: 'always',
            },
          ],
        },
        {
          cwd,
        },
      );

      assert.include(context, `The rules of ${cwd} were not synced:`);
    });
  });

  it.effect('under settings check a sync that cannot finish is drift, since its target went unchecked', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const harness = yield* temporaryDirectory({
        rules: 'a file where a folder belongs\n',
      });

      const cwd = yield* temporaryDirectory();
      const drift = yield* Ref.make<readonly string[]>([]);

      const context = yield* rulesStart(
        {
          sources: [
            {
              from: path.join(harness, 'rules'),
              scope: 'always',
            },
          ],
        },
        {
          cwd,
        },
      ).pipe(Effect.provideService(DryRun, true), Effect.provideService(DryRunDrift, drift));

      const collected = yield* Ref.get(drift);

      assert.strictEqual(context, '');
      assert.lengthOf(collected, 1);
      assert.include(collected[0], `The rules of ${cwd} were not synced:`);
    });
  });

  it('takes its Policy timeout from its deadline, leaving room to stop a command', () => {
    const timeout = RULES_CONSTRUCTOR.timeoutFor({
      deadlineMillis: 20_000,
      sources: [],
    });

    assert.isTrue(Duration.isGreaterThan(timeout, Duration.seconds(20)));
  });
});
