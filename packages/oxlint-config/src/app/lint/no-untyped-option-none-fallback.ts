import { Array, Option, pipe } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { isReferenceTo, packageAndGlobalReferences } from '../../shared/lib/references.ts';

/**
 * The matcher fallback whose argument is checked.
 */
const MATCH_OR_ELSE = ['Match.orElse'];

/**
 * The constructor of an empty `Option` that a fallback has to give a type argument.
 */
const OPTION_NONE = ['Option.none'];

/**
 * Requires the fallback `Match.orElse(Option.none<T>)` to state the type of the `Option`: the bare `Option.none` infers
 * `Option<unknown>`, which fails TS2375 where an `Option<T>` property is optional under `exactOptionalPropertyTypes`.
 * An instantiation expression (`Option.none<T>`) or a function (`() => Option.none<T>()`) states it and passes.
 */
export const noUntypedOptionNoneFallback = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const isBareNone = pipe(
          Array.head(node.arguments),
          Option.exists((fallback) => {
            return isReferenceTo(references, fallback, OPTION_NONE);
          }),
        );

        if (isBareNone && isReferenceTo(references, node.callee, MATCH_OR_ELSE)) {
          context.report({
            messageId: 'untypedNone',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require Match.orElse(Option.none) to state the type of the Option.',
    },
    messages: {
      untypedNone: '`Match.orElse(Option.none)` infers `Option<unknown>`, which fails TS2375 under `exactOptionalPropertyTypes`. State the type: `Match.orElse(Option.none<T>)`.',
    },
    type: 'problem',
  },
});
