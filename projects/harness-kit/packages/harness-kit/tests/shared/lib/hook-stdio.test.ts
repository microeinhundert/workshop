import { assert, describe, it } from '@effect/vitest';
import { Effect, Stream } from 'effect';

import { hookStdio } from '#src/shared/lib/hook-stdio.ts';

describe('Hook standard I/O', () => {
  it.effect('carries the payload on its standard input', () => {
    return Effect.gen(function* () {
      const input = yield* hookStdio('{"hook_event_name":"Stop"}').stdin.pipe(Stream.decodeText, Stream.mkString);

      assert.strictEqual(input, '{"hook_event_name":"Stop"}');
    });
  });

  it.effect('takes what the hook writes to its standard output and standard error', () => {
    return Effect.gen(function* () {
      const stdio = hookStdio('');

      yield* Stream.run(Stream.make('allowed'), stdio.stdout());
      yield* Stream.run(Stream.make('blocked'), stdio.stderr());
    });
  });
});
