import { Array, Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { importedPath } from '../../shared/lib/module-imports.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { isLayerOpener, type VitestReferences, vitestReferences } from '../../shared/lib/vitest-testers.ts';

/**
 * Whether an identifier is the `describe` of `@effect/vitest`, imported under any local name, or the undeclared global
 * one Vitest installs.
 */
const isDescribe = (references: VitestReferences, identifier: ESTree.IdentifierReference): boolean => {
  if (Option.contains(importedPath(references.imports, identifier), 'describe')) {
    return true;
  }

  const declared = Option.filter(resolveVariable(references.sourceCode, identifier), (variable) => {
    return Array.isReadonlyArrayNonEmpty(variable.defs);
  });

  return identifier.name === 'describe' && Option.isNone(declared);
};

/**
 * Whether a callee opens a suite: `describe` or one of its variants (`describe.skip`, `describe.each(rows)`), or a
 * `layer(…)` block called with its layer (`layer(TestLayer)`, `it.layer(TestLayer)`).
 */
const isSuiteCallee = (references: VitestReferences, callee: ESTree.Expression | ESTree.Super): boolean => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return isDescribe(references, identifier);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return isSuiteCallee(references, member.object);
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return isLayerOpener(references, call.callee) || isSuiteCallee(references, call.callee);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a top-level statement opens a suite.
 */
const isSuiteStatement = (references: VitestReferences, statement: ESTree.Node): boolean => {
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
        'A test file holds one top-level `describe` or `layer(…)` block, titled after the module or aspect it tests, so it reads as the one suite of the module it mirrors. Nest this block inside the first one, or move it to a `<module>.<aspect>.test.ts` suite of its own.',
    },
    type: 'suggestion',
  },
});
