import { Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { isVitestIt } from '../../shared/lib/vitest/vitest-testers.ts';

/**
 * The packages that export the testers.
 */
const TEST_FRAMEWORK_SOURCES = ['@effect/vitest', 'vite-plus/test', 'vitest'];

/**
 * The testers imported by name beside `it`: Vitest's own `test`, and the two of `@effect/vitest`.
 */
const NAMED_TESTERS = ['effect', 'live', 'test'];

/**
 * Whether a node reads a tester or one of its members, however deep: `it`, `it.effect`, `it.concurrent`, or
 * `pageIt.effect` of the `it` a `layer(…)` block passes its body.
 */
const isTester = (references: References, node: ESTree.Expression): boolean => {
  if (isVitestIt(references, node) || isReferenceTo(references, node, NAMED_TESTERS)) {
    return true;
  }

  return node.type === 'MemberExpression' && isTester(references, node.object);
};

/**
 * Rejects a test that is expected to fail (`it.effect.fails`, `it.live.fails`, `it.fails`): it logs the failure it
 * expects as an `ERROR` in a run that passes, which whoever reads the log for another failure stops at, and it passes
 * as long as any part of the case still fails. A known bug is asserted as the code behaves today, so the test fails as
 * soon as it is fixed.
 */
export const noExpectedFailure = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, ...TEST_FRAMEWORK_SOURCES);

    return {
      MemberExpression: (node) => {
        if (!Option.contains(memberName(node), 'fails') || !isTester(references, node.object)) {
          return;
        }

        context.report({
          messageId: 'expectedFailure',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow a test expected to fail (it.fails, it.effect.fails); assert what the code does today.',
    },
    messages: {
      expectedFailure:
        'A test expected to fail logs its failure as an `ERROR` in a run that passes, and holds as long as any part of the case still fails. Assert what the code does today, with a comment that says what is wrong and names its issue: the test then fails as soon as the bug is fixed.',
    },
    type: 'problem',
  },
});
