import { Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * Called member of an array method call: the method name and the receiver it is called on.
 */
export interface ArrayMethodTarget {
  readonly name: string;
  readonly object: ESTree.Expression;
}

/**
 * Statically named method a call target accesses, including computed string literals, without evaluating expressions.
 */
export const arrayMethodTarget = (node: ESTree.Argument): Option.Option<ArrayMethodTarget> => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.map(memberName(member), (name) => {
        return {
          name,
          object: member.object,
        };
      });
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};
