import { assert, describe, it } from '@effect/vitest';

import { noManualSemaphorePermits } from '#src/app/lint/no-manual-semaphore-permits.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The diagnostic each permit taken or released by hand reports.
 */
const ERROR = {
  messageId: 'manualPermit',
};

/**
 * The diagnostic each constructed semaphore reports.
 */
const CONSTRUCTION = {
  messageId: 'semaphoreConstruction',
};

ruleTester.run('house/no-manual-semaphore-permits', noManualSemaphorePermits, {
  invalid: [
    {
      code: "import { Semaphore } from 'effect'; const permit = Semaphore.makeUnsafe(1); const held = permit.take(1);",
      errors: [CONSTRUCTION, ERROR],
    },
    {
      code: "import { Semaphore } from 'effect'; const permit = Semaphore.makeUnsafe(1); const held = permit.takeIfAvailable(1);",
      errors: [CONSTRUCTION, ERROR],
    },
    {
      code: "import { Semaphore } from 'effect'; const permit = Semaphore.makeUnsafe(1); const freed = permit['release'](1);",
      errors: [CONSTRUCTION, ERROR],
    },
    {
      code: "import { Effect, Semaphore } from 'effect'; const program = Effect.gen(function* () { const permit = yield* Semaphore.make(2); yield* permit.take(1); yield* permit.releaseAll; });",
      errors: [CONSTRUCTION, ERROR, ERROR],
    },
    {
      code: "import { Semaphore } from 'effect'; const held = Semaphore.take(permit, 1); const freed = Semaphore.release(1)(permit);",
      errors: [ERROR, ERROR],
    },
    {
      code: "import * as Permits from 'effect/Semaphore'; const held = Permits.takeIfAvailable(permit, 1);",
      errors: [ERROR],
      name: 'a namespace import of the module',
    },
    {
      code: "import { Semaphore } from 'effect'; const permit = Semaphore.makeUnsafe(1); const guarded = permit.withPermits(1)(work);",
      errors: [CONSTRUCTION],
      name: 'a constructed semaphore is reported where it is built, whatever is done with it',
    },
    {
      code: "import { Semaphore } from 'effect'; const permit = Semaphore.makeUnsafe(1); const guarded = permit.withPermitsIfAvailable(1)(work);",
      errors: [CONSTRUCTION],
      name: 'a constructed semaphore is reported where it is built, whatever is done with it',
    },
    {
      code: "import { Semaphore } from 'effect'; let permit = Semaphore.makeUnsafe(1); permit = other; const held = permit.take(1);",
      errors: [CONSTRUCTION],
      name: 'a constructed semaphore is reported where it is built, whatever is done with it',
    },
  ],
  valid: [
    "import { Semaphore } from 'effect'; const guarded = Semaphore.withPermits(permit, 1)(work);",
    "import { Semaphore } from 'effect'; const held = Semaphore.takeScoped(permit, 1);",
    'const first = queue.take(1); const rest = stream.release(1);',
    "import { Semaphore } from 'other'; const held = Semaphore.take(permit, 1);",
  ],
});

describe('house/no-manual-semaphore-permits message', () => {
  it('names the tooling alternative', () => {
    assert.include(messageOf(noManualSemaphorePermits, 'semaphoreConstruction'), 'A module in `scripts/` or `tooling/` is not checked by this rule');
  });

  it('shows the withPermits form', () => {
    assert.include(messageOf(noManualSemaphorePermits, 'semaphoreConstruction'), 'semaphore.withPermits(1)(effect)');
  });
});
