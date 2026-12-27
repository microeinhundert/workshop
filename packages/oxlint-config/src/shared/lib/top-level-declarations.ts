import { Array, Function, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isNodeOfType } from './node-types.ts';
import { declaredNode } from './type-environment.ts';

/**
 * The declarations of a top-level statement, exported or not.
 */
export const declarators = (statement: ESTree.Program['body'][number]): readonly ESTree.VariableDeclarator[] => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('VariableDeclaration', (declaration) => {
      return declaration.declarations;
    }),
    Match.discriminator('type')('ExportNamedDeclaration', (exported) => {
      return Option.match(Option.fromNullishOr(exported.declaration), {
        onNone: Function.constant([]),
        onSome: declarators,
      });
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The classes a top-level statement declares, exported or not, as a default export too.
 */
export const topLevelClasses = (statement: ESTree.Program['body'][number]): readonly ESTree.Class[] => {
  return Array.filter(Option.toArray(declaredNode(statement)), isNodeOfType('ClassDeclaration'));
};
