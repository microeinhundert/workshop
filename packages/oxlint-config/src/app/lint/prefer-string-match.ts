import { Array, Function, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageReferences } from '../../shared/lib/references.ts';

/**
 * The `Option` constructors that lift a nullable value.
 */
const NULLABLE_CONSTRUCTORS = ['Option.fromNullOr', 'Option.fromNullishOr'];

/**
 * Whether a call is a regular expression's `exec`: `pattern.exec(text)`.
 */
const isExecCall = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.when(
      {
        callee: {
          computed: false,
          property: {
            name: 'exec',
            type: 'Identifier',
          },
          type: 'MemberExpression',
        },
        type: 'CallExpression',
      },
      Function.constTrue,
    ),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The `exec` call an argument reads, looked through an optional chain, parentheses and the member reads after it
 * (`pattern.exec(text)?.groups`, `pattern.exec(text)?.[1]`); none for any other argument.
 */
const execCallIn = (node: ESTree.Node): Option.Option<ESTree.Node> => {
  if (isExecCall(node)) {
    return Option.some(node);
  }

  return Match.value(node).pipe(
    Match.withReturnType<Option.Option<ESTree.Node>>(),
    Match.discriminator('type')('ChainExpression', 'ParenthesizedExpression', (wrapper) => {
      return execCallIn(wrapper.expression);
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return execCallIn(member.object);
    }),
    Match.orElse(Function.constant(Option.none())),
  );
};

/**
 * Requires `String.match` of `effect` for a regular expression's match as an `Option`: `Option.fromNullOr(pattern.exec(
 * text))` and `Option.fromNullishOr(pattern.exec(text)?.groups)` are written `pipe(text, String.match(pattern))`, then
 * `Option.flatMapNullishOr((match) => match.groups)` for a part of the match. `String.match` reads a pattern without
 * the `g` flag exactly as `exec` does.
 */
export const preferStringMatch = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        if (!isReferenceTo(references, node.callee, NULLABLE_CONSTRUCTORS)) {
          return;
        }

        pipe(
          Array.head(node.arguments),
          Option.flatMap(execCallIn),
          Option.match({
            onNone: Function.constVoid,
            onSome: () => {
              context.report({
                messageId: 'stringMatch',
                node,
              });
            },
          }),
        );
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `String.match` from `effect` for a regular expression match lifted into an `Option`.',
    },
    messages: {
      stringMatch: 'This lifts `pattern.exec(text)` into an `Option`. Write `pipe(text, String.match(pattern))` with `String` from `effect`, and read a part of the match with `Option.flatMapNullishOr((match) => match.groups)` or `match[1]`.',
    },
    type: 'suggestion',
  },
});
