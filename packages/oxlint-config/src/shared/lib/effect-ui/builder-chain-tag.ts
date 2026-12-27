import { Array, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { memberName } from '../member-name.ts';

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
 * The identifier a builder chain starts at (`h` of `h.input.class(…)`, `html` of `html.input`); none when it starts at
 * any other expression.
 */
const chainRoot = (node: ESTree.Node): Option.Option<string> => {
  return Match.value(node).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return chainRoot(call.callee);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return Match.value(member.object).pipe(
        Match.discriminator('type')('Identifier', ({ name }) => {
          return Option.some(name);
        }),
        Match.orElse(chainRoot),
      );
    }),
    Match.orElse(Option.none<string>),
  );
};

/**
 * Whether a builder chain starts at another identifier than the one a member is read on, as `h.input` does in
 * `field.control(h.input)` and does not in `html.div(html.input)`.
 */
const startsElsewhere = (member: IdentifierMember, argument: ESTree.Node): boolean => {
  return Option.exists(chainRoot(argument), (root) => {
    return root !== member.object.name;
  });
};

/**
 * The builder chain a headless component's part was handed, as in `field.control(h.input)`: the first argument of a
 * call of `<parts>.<part>(…)` whose argument is a builder chain started at another identifier than the callee's, so any
 * name of the builder is judged alike (`html.div(html.input)` hands no part); none for any other call.
 */
const partArgument = (call: ESTree.CallExpression): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(call.callee, isMemberOfIdentifier),
    Option.flatMap((callee) => {
      return Option.filter(Array.head(call.arguments), (argument) => {
        return startsElsewhere(callee, argument);
      });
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
