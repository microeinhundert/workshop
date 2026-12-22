import { Option, pipe } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from './local-definitions.ts';
import { isNodeOfType } from './node-types.ts';
import { resolveVariable } from './scope.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * What an expression that names a `const` of the file holds: the `const`'s initializer, without the TypeScript wrappers
 * around it. None for a member, an import, a parameter and any other expression, whose value the file does not show.
 */
export const namedDefinition = (sourceCode: SourceCode, expression: ESTree.Node): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(unwrapSyntax(expression), isNodeOfType('Identifier')),
    Option.flatMap((name) => {
      return resolveVariable(sourceCode, name);
    }),
    Option.flatMap(stableConstInitializer),
    Option.map(unwrapSyntax),
  );
};

/**
 * What a call calls, when its callee names a `const` of the file ({@link namedDefinition}): an arrow function, an
 * `Effect.fn(…)(…)`.
 */
export const calledDefinition = (sourceCode: SourceCode, call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  return namedDefinition(sourceCode, call.callee);
};
