import { Array } from 'effect';

import { noChaiFailureComparison } from '#src/app/lint/no-chai-failure-comparison.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'chaiFailure',
};

/**
 * The imports of a test that compares a failure.
 */
const IMPORTS = "import { assert } from '@effect/vitest'; import { LineBusy } from '#src/shared/model/line-failures.ts'; ";

ruleTester.run('house/no-chai-failure-comparison', noChaiFailureComparison, {
  invalid: [
    {
      code: `${IMPORTS}assert.deepStrictEqual(failure, LineBusy.make({ message: 'busy', ahead: ['a'] }));`,
      errors: [
        {
          message: 'Chai compares an `Error` by its `name`, `message` and `code` alone, so this assertion passes though another field of the failure differs. Compare it with `deepStrictEqual` of `@effect/vitest/utils`, which compares every field.',
        },
      ],
      name: 'a failure made on the expected side',
    },
    {
      code: `${IMPORTS}assert.deepStrictEqual(failure, new LineBusy({ message: 'busy' }));`,
      errors: [ERROR],
      name: 'a failure built with new',
    },
    {
      code: `${IMPORTS}import { Option } from 'effect'; assert.deepEqual(Exit.findErrorOption(exit), Option.some(LineBusy.make({ message: 'busy' })));`,
      errors: [ERROR],
      name: 'a failure inside another value',
    },
    {
      code: "import { assert } from '@effect/vitest'; import { CliError } from 'effect/cli'; assert.deepStrictEqual(failure, CliError.ShowHelp.make({ commandPath: ['kit'], errors: [] }));",
      errors: [ERROR],
      name: 'an error of the command line',
    },
    {
      code: `${IMPORTS}const expected = LineBusy.make({ message: 'busy' }); assert.deepStrictEqual(failure, expected);`,
      errors: [ERROR],
      name: 'a failure held by a constant',
    },
    {
      code: `${IMPORTS}const busy = (message) => { return LineBusy.make({ message }); }; assert.deepStrictEqual(failures, [busy('a'), { reason: busy('b') }]);`,
      errors: [ERROR],
      name: 'failures a helper of the test builds, in a list and an object',
    },
    {
      code: `${IMPORTS}const maybe = (count) => { return count > 1 ? LineBusy.make({ message: 'busy' }) : undefined; }; assert.deepStrictEqual(failure, maybe(2));`,
      errors: [ERROR],
      name: 'a helper of the test that builds one on one branch',
    },
    {
      code: `${IMPORTS}const maybe = (count) => { if (count > 1) { return LineBusy.make({ message: 'busy' }); } return undefined; }; assert.deepStrictEqual(failure, Option.some(maybe(2)));`,
      errors: [ERROR],
      name: 'a helper of the test that builds one in one of its returns, inside another value',
    },
    {
      code: `${IMPORTS}assert.sameDeepMembers(failures, [LineBusy.make({ message: 'busy' })]);`,
      errors: [ERROR],
      name: 'a comparison of the members of a list',
    },
    ...Array.map(
      ['Exit.fail(refused)', 'Option.some(refused)', 'refused.pipe(Option.some)', 'pipe(refused, Exit.fail, Option.some)', '{ reason: refused }', '[...all]', '{ ...reasons, count: 1 }', 'renamed', '[renamed]', 'isBusy ? refused : null'],
      (expected) => {
        return {
          code: `${IMPORTS}import { Exit, Option, pipe } from 'effect'; const refused = LineBusy.make({ message: 'busy' }); const renamed = refused; const all = [refused]; const reasons = { first: refused }; assert.deepStrictEqual(answer, ${expected});`,
          errors: [ERROR],
          name: `a failure held by a constant inside another value: ${expected}`,
        };
      },
    ),
    ...Array.map(
      [
        "deepInclude(answers, LineBusy.make({ message: 'busy' }))",
        "deepNestedInclude(answer, { 'line.reason': LineBusy.make({ message: 'busy' }) })",
        "deepOwnInclude(answer, { reason: LineBusy.make({ message: 'busy' }) })",
        "deepPropertyVal(answer, 'reason', LineBusy.make({ message: 'busy' }))",
        "deepOwnPropertyVal(answer, 'reason', LineBusy.make({ message: 'busy' }))",
        "deepNestedPropertyVal(answer, 'line.reason', LineBusy.make({ message: 'busy' }))",
        "includeDeepOrderedMembers(answers, [LineBusy.make({ message: 'busy' })])",
        "hasAllDeepKeys(seen, [LineBusy.make({ message: 'busy' })])",
        "notDeepPropertyVal(answer, 'reason', LineBusy.make({ message: 'busy' }))",
      ],
      (comparison) => {
        return {
          code: `${IMPORTS}assert.${comparison};`,
          errors: [ERROR],
          name: `a deep comparison of another shape: ${comparison}`,
        };
      },
    ),
    {
      code: `${IMPORTS}const refused = LineBusy.make({ message: 'busy' }); assert.deepStrictEqual(refused, sent);`,
      errors: [ERROR],
      name: 'a failure on the actual side of an equality',
    },
  ],
  valid: [
    {
      code: `${IMPORTS}assert.deepInclude({ count: 1, reason: LineBusy.make({ message: 'busy' }) }, { count: 1 });`,
      name: 'a failure on the actual side of an inclusion, which may not be compared',
    },
    {
      code: `${IMPORTS}const refused = LineBusy.make({ message: 'busy' }); assert.deepStrictEqual(fields, { ...refused });`,
      name: 'the fields of a failure spread into an object, which is no error',
    },
    {
      code: `${IMPORTS}let refused = LineBusy.make({ message: 'busy' }); assert.deepStrictEqual(failure, refused);`,
      name: 'a gap on purpose: a failure held by a let, which may hold another value by then',
    },
    {
      code: `${IMPORTS}import { REFUSED } from '#tests/helpers/refused.ts'; assert.deepStrictEqual(failure, REFUSED);`,
      name: 'a gap on purpose: an imported value, which the file does not show',
    },
    {
      code: `import { expect } from 'vitest'; import { LineBusy } from '#src/shared/model/line-failures.ts'; expect(failure).toEqual(LineBusy.make({ message: 'busy' }));`,
      name: "a gap on purpose: Vitest's expect, whose equality is not Chai's and which the workspace's tests do not write",
    },
    {
      code: `${IMPORTS}assert.deepStrictEqual(printed, [LineBusy.make({ message: 'busy' }).message, wordsOf(LineBusy.make({ message: 'b' }))]);`,
      name: 'a field of a failure, and what a function makes of one',
    },
    {
      code: `${IMPORTS}const messageOf = (message) => { return LineBusy.make({ message }).message; }; const textOf = (message) => { return wordsOf(LineBusy.make({ message })); }; assert.deepStrictEqual(printed, [messageOf('busy'), textOf('busy'), LineBusy.make({ message: 'busy' }).pipe(wordsOf)]);`,
      name: 'helpers that return a field of a failure, or what a function makes of one',
    },
    {
      code: "import { deepStrictEqual } from '@effect/vitest/utils'; import { LineBusy } from '#src/shared/model/line-failures.ts'; deepStrictEqual(failure, LineBusy.make({ message: 'busy' }));",
      name: 'the comparison of every field',
    },
    {
      code: `${IMPORTS}assert.deepStrictEqual([failure._tag, failure.ahead], ['LineBusy', ['a']]);`,
      name: 'the fields of a failure',
    },
    {
      code: `${IMPORTS}assert.deepStrictEqual(messageOf(LineBusy.make({ message: 'busy' })), 'busy');`,
      name: 'a failure given to the code under test',
    },
    {
      code: "import { assert } from '@effect/vitest'; import { Order } from './orders.ts'; assert.deepStrictEqual(order, Order.make({ id: 1 }));",
      name: 'a value of another class',
    },
  ],
});
