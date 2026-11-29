import { Array, Function, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { importedPath } from './module-imports.ts';
import { resolveVariable } from './scope.ts';
import { isLayerOpener, type VitestReferences } from './vitest-testers.ts';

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
export const isSuiteCallee = (references: VitestReferences, callee: ESTree.Expression | ESTree.Super): boolean => {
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
