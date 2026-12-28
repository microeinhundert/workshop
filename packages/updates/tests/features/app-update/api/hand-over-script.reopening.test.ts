import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Duration, Effect, Fiber } from 'effect';

import { REOPEN_SCRIPT } from '#src/features/app-update/api/hand-over-script.ts';
import { begunRun, ranWith, SCRIPT_TIMEOUT } from '#tests/helpers/hand-over-runs.ts';
import { openedBuilds } from '#tests/helpers/stand-in-apps.ts';

layer(NodeServices.layer, {
  excludeTestServices: true,
})('the script that opens an app once another has quit', (it) => {
  it.effect(
    'waits for the other to end first',
    () => {
      return Effect.gen(function* () {
        const { old, places } = yield* begunRun('confirms');
        const running = yield* Effect.forkScoped(ranWith(REOPEN_SCRIPT, [`${old.pid}`, places.bundle, places.opener, '10']));

        yield* Effect.sleep(Duration.millis(700));
        const before = yield* openedBuilds(places);

        yield* old.quit;
        yield* Fiber.join(running);
        const after = yield* openedBuilds(places);

        deepStrictEqual(before, []);
        deepStrictEqual(after, ['1.4.0']);
      });
    },
    SCRIPT_TIMEOUT,
  );

  it.effect(
    'opens nothing where the other does not end in time, or where it is told no app',
    () => {
      return Effect.gen(function* () {
        const { old, places } = yield* begunRun('confirms');

        yield* ranWith(REOPEN_SCRIPT, [`${old.pid}`, places.bundle, places.opener, '1']);
        const untold = yield* ranWith(REOPEN_SCRIPT, [`${old.pid}`, '', places.opener, '1']);
        const opened = yield* openedBuilds(places);

        assert.strictEqual(untold, 64);
        deepStrictEqual(opened, []);
      });
    },
    SCRIPT_TIMEOUT,
  );
});
