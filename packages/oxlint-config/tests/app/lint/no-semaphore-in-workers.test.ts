import { assert, describe, it } from '@effect/vitest';

import { noSemaphoreInWorkers } from '#src/app/lint/no-semaphore-in-workers.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The diagnostic each constructed semaphore reports.
 */
const CONSTRUCTION = {
  messageId: 'semaphoreConstruction',
};

ruleTester.run('house/no-semaphore-in-workers', noSemaphoreInWorkers, {
  invalid: [
    {
      code: "import { Semaphore } from 'effect'; const permit = Semaphore.makeUnsafe(1);",
      errors: [CONSTRUCTION],
    },
    {
      code: "import { Effect, Semaphore } from 'effect'; const program = Effect.gen(function* () { const permit = yield* Semaphore.make(2); });",
      errors: [CONSTRUCTION],
    },
    {
      code: "import * as Permits from 'effect/Semaphore'; const permit = Permits.make(1);",
      errors: [CONSTRUCTION],
      name: 'a namespace import of the module',
    },
    {
      code: "import { Semaphore } from 'effect'; const permit = Semaphore.makeUnsafe(1); const guarded = permit.withPermits(1)(work);",
      errors: [CONSTRUCTION],
      name: 'a constructed semaphore is reported where it is built, whatever is done with it',
    },
  ],
  valid: ["import { Semaphore } from 'effect'; const guarded = Semaphore.withPermits(permit, 1)(work);", "import { Semaphore } from 'other'; const permit = Semaphore.make(1);", 'const permit = Semaphore.make(1);', 'const other = 2;'],
});

describe('house/no-semaphore-in-workers message', () => {
  it('names the tooling alternative', () => {
    assert.include(messageOf(noSemaphoreInWorkers, 'semaphoreConstruction'), 'A module in `scripts/` or `tooling/` is not checked by this rule');
  });

  it('shows the withPermits form', () => {
    assert.include(messageOf(noSemaphoreInWorkers, 'semaphoreConstruction'), 'semaphore.withPermits(1)(effect)');
  });

  it('names no file', () => {
    assert.notInclude(messageOf(noSemaphoreInWorkers, 'semaphoreConstruction'), 'fair-permit-line.ts');
  });
});
