import { Array } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import type { References } from '../../shared/lib/references.ts';
import { isSuiteCallee } from '../../shared/lib/vitest-suites.ts';
import { vitestReferences } from '../../shared/lib/vitest-testers.ts';

/**
 * Whether a top-level statement opens a suite.
 */
const isSuiteStatement = (references: References, statement: ESTree.Node): boolean => {
  if (statement.type !== 'ExpressionStatement' || statement.expression.type !== 'CallExpression') {
    return false;
  }

  return isSuiteCallee(references, statement.expression.callee);
};

/**
 * Requires one top-level `describe` or `layer(…)` block per test file, titled after the module or aspect under test,
 * so a test file reads as the one suite of the module it mirrors; nested blocks group the cases that share a setup.
 */
export const singleTopLevelSuite = defineRule({
  create: (context) => {
    return {
      Program: (program) => {
        const references = vitestReferences(context.sourceCode);

        const suites = Array.filter(program.body, (statement) => {
          return isSuiteStatement(references, statement);
        });

        Array.forEach(Array.drop(suites, 1), (suite) => {
          context.report({
            messageId: 'secondSuite',
            node: suite,
          });
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require one top-level `describe` or `layer(…)` block per test file.',
    },
    messages: {
      secondSuite:
        'A test file holds one top-level `describe` or `layer(…)` block, titled after the module or aspect it tests, so it reads as the one suite of the module it mirrors. Nest this block inside the first one, or move it to a `<module>.<aspect>.test.ts` suite of its own. When only the service it provides differs per case, provide one layer over a `scriptedEffect` (`@microeinhundert/test-kit/shared/lib/scripted-operation.ts`) and script each case with `answerNext` or `answerAlways`, rather than one file per script.',
    },
    type: 'suggestion',
  },
});
