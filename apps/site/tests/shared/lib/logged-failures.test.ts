import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { structuredLogs } from '@studio/test-kit/features/logs/lib/structured-logs.ts';
import { Array, Effect } from 'effect';
import { TestConsole } from 'effect/testing';

import { ignoreCauseLogged, ignoreLogged } from '#src/shared/lib/logged-failures.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

// The block shares one test console, so each case reads the line its own effect wrote last.
layer(structuredLogs)('Logged failures', (it) => {
  it.effect('drops a failure once its event is logged with the failure tag and nothing of its message', () => {
    return Effect.gen(function* () {
      const failure = NotFoundError.make({
        message: 'Draft draft-1 is gone',
      });

      yield* Effect.fail(failure).pipe(ignoreLogged(Effect.logWarning('draft_unread')));

      const lines = yield* TestConsole.logLines;
      assertSome(Array.last(lines), {
        annotations: {
          failure: 'NotFoundError',
        },
        message: 'draft_unread',
      });
    });
  });

  it.effect('logs nothing for an effect that succeeds', () => {
    return Effect.gen(function* () {
      const before = yield* TestConsole.logLines;

      yield* Effect.void.pipe(ignoreLogged(Effect.logWarning('draft_unread')));

      const after = yield* TestConsole.logLines;
      assert.lengthOf(after, before.length);
    });
  });

  it.effect('drops a defect once its event is logged with whether it was only interrupted', () => {
    return Effect.gen(function* () {
      yield* Effect.die('broken').pipe(ignoreCauseLogged(Effect.logWarning('summary_unsaved')));

      const lines = yield* TestConsole.logLines;
      assertSome(Array.last(lines), {
        annotations: {
          interrupted: false,
        },
        message: 'summary_unsaved',
      });
    });
  });
});
