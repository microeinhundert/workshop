import { Array, HashSet, Option, Record } from 'effect';
import { defineRule, type Definition, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { memberName } from '../shared/member-name.ts';
import { resolveVariable } from '../shared/scope.ts';

/**
 * Global names of the Vitest and Jest framework objects.
 */
const TEST_FRAMEWORK_OBJECTS = HashSet.make('jest', 'vi');

/**
 * Framework methods that replace a whole module.
 */
const MODULE_MOCK_METHODS = HashSet.make('doMock', 'mock', 'unstable_mockModule');

/**
 * Framework object each test framework module exports.
 */
const TEST_FRAMEWORK_EXPORTS: Record.ReadonlyRecord<string, string> = {
  '@jest/globals': 'jest',
  vitest: 'vi',
};

/**
 * Name an import specifier imports, or none for default and namespace imports.
 */
const importedName = (node: ESTree.Node): Option.Option<string> => {
  if (node.type !== 'ImportSpecifier') {
    return Option.none();
  }

  if (node.imported.type === 'Identifier') {
    return Option.some(node.imported.name);
  }

  return Option.some(node.imported.value);
};

/**
 * Whether a definition imports the framework object from its test framework module, under any local name.
 */
const isFrameworkImport = (definition: Definition): boolean => {
  const { parent } = definition;

  if (definition.type !== 'ImportBinding' || parent?.type !== 'ImportDeclaration') {
    return false;
  }

  return Option.exists(Record.get(TEST_FRAMEWORK_EXPORTS, parent.source.value), (frameworkObject) => {
    return Option.contains(importedName(definition.node), frameworkObject);
  });
};

/**
 * Whether an expression refers to the Vitest or Jest framework object, as a global or an import.
 */
const isTestFrameworkObject = (sourceCode: SourceCode, expression: ESTree.Expression): boolean => {
  if (expression.type !== 'Identifier') {
    return false;
  }

  const hasFrameworkName = HashSet.has(TEST_FRAMEWORK_OBJECTS, expression.name);

  if (hasFrameworkName && sourceCode.isGlobalReference(expression)) {
    return true;
  }

  const declared = Option.filter(resolveVariable(sourceCode, expression), (variable) => {
    return Array.isReadonlyArrayNonEmpty(variable.defs);
  });

  if (Option.isNone(declared)) {
    return hasFrameworkName;
  }

  return Array.some(declared.value.defs, isFrameworkImport);
};

/**
 * Whether a call target is a module mocking method of a test framework object.
 */
const isModuleMockCall = (sourceCode: SourceCode, callee: ESTree.Expression): boolean => {
  if (callee.type !== 'MemberExpression' || !isTestFrameworkObject(sourceCode, callee.object)) {
    return false;
  }

  return Option.exists(memberName(callee), (method) => {
    return HashSet.has(MODULE_MOCK_METHODS, method);
  });
};

/**
 * Bans test framework module mocking in favor of real dependency seams.
 */
export const noModuleMocking = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (!isModuleMockCall(context.sourceCode, node.callee)) {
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
