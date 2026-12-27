import { Array, Function, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from '../member-name.ts';
import { isNodeOfType } from '../node-types.ts';
import { isReferenceTo, type References } from '../references.ts';
import { unwrapSyntax } from '../typed-wrappers.ts';

/**
 * The functions of `effect` that build a failure of the platform.
 */
export const PLATFORM_FAILURES = ['PlatformError.badArgument', 'PlatformError.systemError'];

/**
 * Whether a callee builds a value from the object it is called with: the `make` of a class or a schema, or one of the
 * {@link PLATFORM_FAILURES}.
 */
const isMaker = (references: References, callee: ESTree.Node): boolean => {
  const written = unwrapSyntax(callee);

  if (written.type === 'MemberExpression' && isMemberNamed(written, 'make')) {
    return true;
  }

  return isReferenceTo(references, written, PLATFORM_FAILURES);
};

/**
 * The object literal an expression builds a value from, as in `Failure.make({ … })`, `new Failure({ … })` or
 * `PlatformError.systemError({ … })`; none for any other expression.
 */
export const constructedObject = (references: References, node: ESTree.Node): Option.Option<ESTree.ObjectExpression> => {
  const passed = Match.value(node).pipe(
    Match.withReturnType<Option.Option<ESTree.Node>>(),
    Match.discriminator('type')('NewExpression', (construction) => {
      return Array.head(construction.arguments);
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return pipe(
        Array.head(call.arguments),
        Option.filter(() => {
          return isMaker(references, call.callee);
        }),
      );
    }),
    Match.orElse(Function.constant(Option.none())),
  );

  return Option.filter(passed, isNodeOfType('ObjectExpression'));
};
