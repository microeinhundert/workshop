import { assert, describe, it } from '@effect/vitest';
import { printingSpawner } from '@microeinhundert/test-kit';
import { Effect } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { ownPid } from '#src/shared/lib/build-lock-owner.ts';

/**
 * The process id read from a shell that prints the given text.
 */
const pidFrom = (text: string) => {
  return ownPid().pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, printingSpawner(text)));
};

describe('The process a build lock belongs to', () => {
  it.effect('is the id the shell prints', () => {
    return Effect.gen(function* () {
      const pid = yield* pidFrom('4711\n');

      assert.strictEqual(pid, 4711);
    });
  });

  it.effect.each([{ text: '0x10' }, { text: '1e3' }, { text: '' }, { text: '0' }, { text: '-7' }])('is refused where the shell prints $text, which is no id written in digits', ({ text }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(pidFrom(text));

      assert.strictEqual(failure.message, `the build lock could not read its own process id from sh: ${text}`);
    });
  });
});
