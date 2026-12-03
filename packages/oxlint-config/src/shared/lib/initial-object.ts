import { Function, Option, pipe } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { isNodeOfType } from './node-types.ts';
import { resolveExpressionBinding } from './scope.ts';
import { unwrapSyntax } from './typed-wrappers.ts';
import { constInitializer } from './variable-bindings.ts';

/**
 * The object literal a value is: written inline, or the initializer of the `const` it names (one `const` deep), either seen
 * through `as`, `satisfies` and `!`.
 */
export const initialObject = (sourceCode: SourceCode, value: ESTree.Argument): Option.Option<ESTree.ObjectExpression> => {
  const expression = unwrapSyntax(value);

  return pipe(resolveExpressionBinding(sourceCode, expression), Option.flatMap(constInitializer), Option.map(unwrapSyntax), Option.orElseSome(Function.constant(expression)), Option.filter(isNodeOfType('ObjectExpression')));
};
