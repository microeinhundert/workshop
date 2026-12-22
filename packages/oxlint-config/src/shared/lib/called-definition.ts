import { Option, pipe } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from './local-definitions.ts';
import { isNodeOfType } from './node-types.ts';
import { resolveVariable } from './scope.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * What a call calls, when its callee names a `const` of the file: the `const`'s initializer, without the TypeScript
 * wrappers around it (an arrow function, an `Effect.fn(…)(…)`). None for a member, an import, a parameter and any other
 * callee, whose definition the file does not show.
 */
export const calledDefinition = (sourceCode: SourceCode, call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(unwrapSyntax<ESTree.Node>(call.callee), isNodeOfType('Identifier')),
    Option.flatMap((name) => {
      return resolveVariable(sourceCode, name);
    }),
    Option.flatMap(stableConstInitializer),
    Option.map(unwrapSyntax),
  );
};
