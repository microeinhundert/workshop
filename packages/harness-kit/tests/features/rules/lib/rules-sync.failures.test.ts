import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Path } from 'effect';

import { RULES_CONSTRUCTOR } from '#src/features/rules/lib/rules-sync.ts';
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
      assert.include(context, 'They may be missing or stale for this session.');
    });
  });

  it.effect('takes its Policy timeout from its deadline, leaving room to stop a command', () => {
    return Effect.gen(function* () {
      const timeout = RULES_CONSTRUCTOR.timeoutFor({
        deadlineMillis: 20_000,
        sources: [],
      });

      yield* Effect.void;

      assert.isTrue(Duration.isGreaterThan(timeout, Duration.seconds(20)));
    });
  });
});
