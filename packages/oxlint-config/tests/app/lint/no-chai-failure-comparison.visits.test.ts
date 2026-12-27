import { Array, MutableRef } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { noChaiFailureComparison } from '#src/app/lint/no-chai-failure-comparison.ts';
import { failureReferences } from '#src/shared/lib/effect/failure-constructions.ts';
import { holdsFailure } from '#src/shared/lib/effect/held-failures.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * How many names a search may look up at most in these cases, far above the names they have, and far below what a
 * search does that follows a name each time it meets it.
 */
const MOST_LOOKUPS = 200;

/**
 * A rule that searches the first argument of each `probe(…)` for a failure, and reports how many names it looked up
 * where they are more than {@link MOST_LOOKUPS}.
 */
const lookups = defineRule({
  create: (context) => {
    const asked = MutableRef.make(0);
    const { sourceCode } = context;

    const counting = {
      ...sourceCode,
      getScope: (node: Parameters<typeof sourceCode.getScope>[0]) => {
        MutableRef.increment(asked);

        return sourceCode.getScope(node);
      },
    };

    return {
      CallExpression: (node) => {
        Array.forEach(Array.take(node.arguments, 1), (argument) => {
          holdsFailure(failureReferences(counting), argument);
        });

        if (MutableRef.get(asked) > MOST_LOOKUPS) {
          context.report({
            message: 'too many lookups',
            node,
          });
        }
      },
    };
  },
});

/**
 * A list of a name, eight times.
 */
const eight = (name: string): string => {
  return `[${Array.join(Array.replicate(name, 8), ', ')}]`;
};

ruleTester.run('the search for a held failure', lookups, {
  invalid: [],
  valid: [
    {
      code: `const first = ${eight('second')}; const second = ${eight('first')}; probe(first);`,
      name: 'two constants that name each other, each looked into once',
    },
    {
      code: `const first = ${eight('second')}; const second = ${eight('third')}; const third = ${eight('fourth')}; const fourth = [1]; probe(first);`,
      name: 'a table of tables, each looked into once',
    },
  ],
});

// The answer stays the same whichever name meets the failure first.
ruleTester.run('house/no-chai-failure-comparison', noChaiFailureComparison, {
  invalid: [
    {
      code: `import { assert } from '@effect/vitest'; import { LineBusy } from './line-failures.ts'; const first = [second, LineBusy.make({ message: 'busy' })]; const second = [first]; assert.deepStrictEqual(seen, second);`,
      errors: [
        {
          messageId: 'chaiFailure',
        },
      ],
      name: 'a failure in a constant that names the one it is held by',
    },
  ],
  valid: [],
});
