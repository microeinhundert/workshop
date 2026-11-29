import { Array, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { memberName } from './member-name.ts';

/**
 * The name the Effect UI HTML builder goes by, as in `h.input`.
 */
export const BUILDER_NAME = 'h';

/**
 * A member read on an identifier, as `field.control` is.
 */
type IdentifierMember = ESTree.MemberExpression & {
  readonly object: ESTree.IdentifierReference;
};

/**
 * Whether a callee reads a member of an identifier, as `field.control` does.
 */
const isMemberOfIdentifier = (callee: ESTree.Node): callee is IdentifierMember => {
  return callee.type === 'MemberExpression' && callee.object.type === 'Identifier';
};

/**
 * Whether a member is read on another identifier than the builder, as `field.control` is and `h.div` is not.
 */
const isNotBuilderMember = (member: IdentifierMember) => {
  return member.object.name !== BUILDER_NAME;
};

/**
 * The builder chain a headless component's part was handed, as in `field.control(h.input)`: the first argument of a
 * call of `<parts>.<part>(…)` on any identifier but the builder's; none for any other call.
 */
const partArgument = (call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(call.callee, isMemberOfIdentifier),
    Option.filter(isNotBuilderMember),
    Option.flatMap(() => {
      return Array.head(call.arguments);
    }),
  );
};

/**
 * The tag an Effect UI builder chain starts at (`h.input.class(…).attr(…)` starts at `input`), judged by the first
 * `<identifier>.<tag>` member of the receiver chain, and through a part applied to a builder
 * (`field.control(h.input).value(…)` starts at `input`); none when it starts at any other expression.
 */
export const chainTag = (node: ESTree.Node): Option.Option<string> => {
  return Match.value(node).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return Option.match(partArgument(call), {
        onNone: () => {
          return chainTag(call.callee);
        },
        onSome: chainTag,
      });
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
