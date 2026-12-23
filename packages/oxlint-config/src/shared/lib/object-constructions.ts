import { Array, Function, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isMemberNamed } from './member-name.ts';
import { isNodeOfType } from './node-types.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The object literal an expression builds a value from, as in `Failure.make({ … })` or `new Failure({ … })`; none for
 * any other expression.
 */
export const constructedObject = (node: ESTree.Node): Option.Option<ESTree.ObjectExpression> => {
  return Match.value(node).pipe(
    Match.discriminator('type')('NewExpression', ({ arguments: passed }) => {
      return Option.filter(Array.head<ESTree.Node>(passed), isNodeOfType('ObjectExpression'));
    }),
    Match.discriminator('type')('CallExpression', ({ arguments: passed, callee }) => {
      return pipe(
        Option.liftPredicate(unwrapSyntax<ESTree.Node>(callee), isNodeOfType('MemberExpression')),
        Option.filter((member) => {
          return isMemberNamed(member, 'make');
        }),
        Option.flatMap(() => {
          return Option.filter(Array.head<ESTree.Node>(passed), isNodeOfType('ObjectExpression'));
        }),
      );
    }),
    Match.orElse(Function.constant(Option.none<ESTree.ObjectExpression>())),
  );
};
