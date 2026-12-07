import { Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isNodeOfType, isRuntimeFunction } from './node-types.ts';
import type { References } from './references.ts';
import { resolveVariable } from './scope.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * What a module-local binding holds: a function declaration, or the initialiser of a `const`, whatever it is (a function,
 * or a call such as `Effect.fn('name')(function* …)` that builds one).
 */
export const localDefinition = (references: References, callee: ESTree.Node): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(unwrapSyntax(callee), isNodeOfType('Identifier')),
    Option.flatMap((identifier) => {
      return resolveVariable(references.sourceCode, identifier);
    }),
    Option.filter((variable) => {
      return variable.defs.length === 1;
    }),
    Option.flatMapNullishOr((variable) => {
      return variable.defs[0];
    }),
    Option.flatMap(({ node, parent }): Option.Option<ESTree.Node> => {
      if (isNodeOfType('FunctionDeclaration')(node)) {
        return Option.some(node);
      }

      if (isNodeOfType('VariableDeclarator')(node) && parent?.type === 'VariableDeclaration' && parent.kind === 'const') {
        return Option.map(Option.fromNullishOr(node.init), unwrapSyntax);
      }

      return Option.none();
    }),
  );
};

/**
 * The function a module-local binding holds: a function declaration, or a `const` initialised with a function.
 */
export const localFunction = (references: References, callee: ESTree.Node): Option.Option<ESTree.Node> => {
  return Option.filter(localDefinition(references, callee), isRuntimeFunction);
};
