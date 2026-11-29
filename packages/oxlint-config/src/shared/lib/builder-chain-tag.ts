import { Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';

/**
 * The tag an Effect UI builder chain starts at (`h.input.class(…).attr(…)` starts at `input`), judged by the
 * first `<identifier>.<tag>` member of the receiver chain; none when it starts at any
 * other expression.
 */
export const chainTag = (node: ESTree.Node): Option.Option<string> => {
  return Match.value(node).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return chainTag(callee);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      const direct = Option.liftPredicate(member, ({ object }) => {
        return object.type === 'Identifier';
      });

      return pipe(
        direct,
        Option.flatMap(memberName),
        Option.orElse(() => {
          return chainTag(member.object);
        }),
      );
    }),
    Match.orElse(Option.none<string>),
  );
};
