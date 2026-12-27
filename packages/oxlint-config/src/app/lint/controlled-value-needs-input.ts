import { Array, Function, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { chainCalls, chainEnd, isCallOf, isInputHandler, staticArgument } from '../../shared/lib/effect-ui/builder-chain-calls.ts';
import { chainTag } from '../../shared/lib/effect-ui/builder-chain-tag.ts';
import { staticKeyName, staticString } from '../../shared/lib/static-name.ts';

/**
 * The builder tags whose text is typed freely and so is sent by `input` events.
 */
const TYPED_TAGS: readonly string[] = ['input', 'textarea'];

/**
 * The `type` values of an `input` that take no free typing, which do not need an `input` handler.
 */
const UNTYPED_INPUT_TYPES: readonly string[] = ['checkbox', 'radio', 'file', 'hidden', 'submit', 'button'];

/**
 * Whether a text is a `type` value that takes no free typing.
 */
const isUntypedType = (text: string): boolean => {
  return Array.contains(UNTYPED_INPUT_TYPES, text);
};

/**
 * Whether an `attrs` property sets `type` to a value that takes no free typing.
 */
const isUntypedProperty = (property: ESTree.ObjectExpression['properties'][number]): boolean => {
  return Match.value(property).pipe(
    Match.discriminator('type')('Property', (found) => {
      const key = staticKeyName({
        computed: found.computed,
        key: found.key,
      });

      return Option.contains(key, 'type') && Option.exists(staticString(found.value), isUntypedType);
    }),
    Match.orElse(Function.constant(false)),
  );
};

/**
 * Whether a call statically sets `type` to a value that takes no free typing, through `.attr('type', …)` or
 * `.attrs({ type: … })`.
 */
const setsUntypedType = (call: ESTree.CallExpression): boolean => {
  if (isCallOf(call, 'attr')) {
    return Option.contains(staticArgument(call, 0), 'type') && Option.exists(staticArgument(call, 1), isUntypedType);
  }

  if (!isCallOf(call, 'attrs')) {
    return false;
  }

  return Option.exists(Array.get(call.arguments, 0), (first) => {
    if (first.type !== 'ObjectExpression') {
      return false;
    }

    return Array.some(first.properties, isUntypedProperty);
  });
};

/**
 * Whether a controlled `.value(…)` call needs an `input` handler it does not have: its chain starts at `<id>.input` or
 * `<id>.textarea`, sets no `type` that takes no free typing and chains no `.on('input', …)`, before or after it.
 */
const lacksInputHandler = (call: ESTree.CallExpression): boolean => {
  const calls = chainCalls(chainEnd(call));

  const typed = Option.exists(chainTag(call.callee), (tag) => {
    return Array.contains(TYPED_TAGS, tag);
  });

  return typed && !Array.some(calls, Predicate.or(isInputHandler, setsUntypedType));
};

/**
 * Reports a controlled `.value(…)` on a builder chain that starts at `h.input` or `h.textarea` without a chained
 * `.on('input', …)`. Effect UI's host puts the Model's value back after every `input` event, so a field without a
 * handler that sends the new value cannot be typed in. An `input` of a type that takes no free typing (`checkbox`,
 * `radio`, `file`, `hidden`, `submit`, `button`; a `range` or `color` input fires `input` as it is dragged) and a
 * `select`, which takes `change`, are exempt.
 */
export const controlledValueNeedsInput = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (node.callee.type === 'MemberExpression' && isCallOf(node, 'value') && lacksInputHandler(node)) {
          context.report({
            messageId: 'valueWithoutInputHandler',
            node: node.callee.property,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: "Require a controlled `.value(…)` on `h.input` and `h.textarea` to chain an `.on('input', …)` handler.",
    },
    messages: {
      valueWithoutInputHandler: "The host restores the controlled value after every `input` event, so this element needs an `.on('input', …)` handler that sends the new value; without it the field cannot be typed in.",
    },
    type: 'problem',
  },
});
