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
      code: `${IMPORTS}assert.sameDeepMembers(failures, [LineBusy.make({ message: 'busy' })]);`,
      errors: [ERROR],
      name: 'a comparison of the members of a list',
    },
  ],
  valid: [
    {
      code: `${IMPORTS}assert.deepStrictEqual(printed, [LineBusy.make({ message: 'busy' }).message, wordsOf(LineBusy.make({ message: 'b' }))]);`,
      name: 'a field of a failure, and what a function makes of one',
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
