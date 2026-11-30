import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { chainTag } from '../../shared/lib/builder-chain-tag.ts';
import { isMemberNamed } from '../../shared/lib/member-name.ts';
import { parentOfType } from '../../shared/lib/node-types.ts';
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
 * Whether a call is of a member named `name`.
 */
const isCallOf = (call: ESTree.CallExpression, name: string): boolean => {
  return call.callee.type === 'MemberExpression' && isMemberNamed(call.callee, name);
};

/**
 * The builder call that continues a chain after a call (`.class(…)` in `h.input.value(…).class(…)`); none at the end.
 */
const nextCall = (call: ESTree.CallExpression): Option.Option<ESTree.CallExpression> => {
  return pipe(
    parentOfType(call, 'MemberExpression'),
    Option.filter((member) => {
      return member.object === call;
    }),
    Option.flatMap((member) => {
      return pipe(
        parentOfType(member, 'CallExpression'),
        Option.filter((outer) => {
          return outer.callee === member;
        }),
      );
    }),
  );
};

/**
 * The last call of the chain a call belongs to.
 */
const chainEnd = (call: ESTree.CallExpression): ESTree.CallExpression => {
  return Option.match(nextCall(call), {
    onNone: Function.constant(call),
    onSome: chainEnd,
  });
};

/**
 * The calls of the chain that ends at a node, from the first to the last.
 */
const chainCalls = (node: ESTree.Node): readonly ESTree.CallExpression[] => {
  return Match.value(node).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return Array.append(chainCalls(call.callee), call);
    }),
    Match.discriminator('type')('MemberExpression', ({ object }) => {
      return chainCalls(object);
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * The text of a call's argument at an index when it is spelled statically.
 */
const staticArgument = (call: ESTree.CallExpression, index: number): Option.Option<string> => {
  return Option.flatMap(Array.get(call.arguments, index), staticString);
};

/**
 * Whether a call is `.on('input', …)`.
 */
const isInputHandler = (call: ESTree.CallExpression): boolean => {
  return isCallOf(call, 'on') && Option.contains(staticArgument(call, 0), 'input');
};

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
 * `radio`, `file`, `hidden`, `submit`, `button`; a `range` or `color` input fires `input` as it is dragged) and a `select`, which takes `change`, are exempt.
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
