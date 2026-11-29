import { Function, HashSet, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { memberName } from '../../shared/lib/member-name.ts';
import { packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';

/**
 * The Vitest and Jest framework objects, as globals or imported from their modules.
 */
const TEST_FRAMEWORK_OBJECTS = HashSet.make('jest', 'vi');

/**
 * Framework methods that replace a whole module.
 */
const MODULE_MOCK_METHODS = HashSet.make('doMock', 'mock', 'unstable_mockModule');

/**
 * The modules that export a test framework object: Vitest's `vi` and Jest's `jest`.
 */
const TEST_FRAMEWORK_SOURCES = ['@effect/vitest', '@jest/globals', 'vite-plus/test', 'vitest'];

/**
 * Whether a call target is a module mocking method of a test framework object.
 */
const isModuleMockCall = (references: References, callee: ESTree.Expression): boolean => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      const isFrameworkObject = Option.exists(referencePath(references, member.object), (path) => {
        return HashSet.has(TEST_FRAMEWORK_OBJECTS, path);
      });

      return (
        isFrameworkObject &&
        Option.exists(memberName(member), (method) => {
          return HashSet.has(MODULE_MOCK_METHODS, method);
        })
      );
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Bans test framework module mocking in favor of real dependency seams.
 */
export const noModuleMocking = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, ...TEST_FRAMEWORK_SOURCES);

    return {
      CallExpression: (node) => {
        if (!isModuleMockCall(references, node.callee)) {
          return;
        }

        context.report({
          messageId: 'moduleMock',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Disallow Vitest and Jest module mocking; tests must replace dependencies through real interfaces.',
    },
    messages: {
      moduleMock: 'Replace module mocking with dependency injection through a real interface, service layer, or faithful test implementation.',
    },
    type: 'problem',
  },
});
