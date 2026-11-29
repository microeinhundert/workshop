import { eachObjectRows } from '#src/app/lint/each-object-rows.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each row that is not an object literal reports.
 */
const ERROR = {
  messageId: 'nonObjectRow',
};

ruleTester.run('studio/each-object-rows', eachObjectRows, {
  invalid: [
    {
      code: "import { it } from '@effect/vitest'; it.each(['draft', 'review'])('waits at the %s stage', (stage) => { check(stage); });",
      errors: [ERROR, ERROR],
    },
    {
      code: "import { it } from '@effect/vitest'; it.effect.each([null, 'bob'])('rejects %s', (user) => { return reject(user); });",
      errors: [ERROR, ERROR],
    },
    {
      code: "import { it } from '@effect/vitest'; const STAGES = ['draft', { stage: 'review' }]; it.each(STAGES)('waits at $stage', check);",
      errors: [ERROR],
    },
    {
      code: "import { it } from '@effect/vitest'; it.live.each([[1, 2]])('adds %i', check);",
      errors: [ERROR],
    },
    {
      code: "import { it, layer } from '@effect/vitest'; layer(TestLayer)('Stages', (it) => { it.effect.each(['draft'])('waits at %s', check); });",
      errors: [ERROR],
    },
  ],
  valid: [
    "import { it } from '@effect/vitest'; it.each([{ stage: 'draft' }, { stage: 'review' }])('waits at the $stage stage', ({ stage }) => { check(stage); });",
    "import { it } from '@effect/vitest'; const CASES = [{ status: 'failed' }] satisfies readonly Case[]; it.effect.each(CASES)('stops at $status', check);",
    "import { it } from '@effect/vitest'; it.effect.each([...CASES, { status: 'failed' }])('stops at $status', check);",
    "import { it } from '@effect/vitest'; it.each(cases())('stops at $status', check);",
    "const table = { each: (rows: unknown) => { return rows; } }; table.each(['draft']);",
  ],
});
