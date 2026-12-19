import { Array, Effect, Function, HashSet, Match, Option, pipe, Schema, String } from 'effect';
import { type Context, defineRule, type ESTree, type Options, type SourceCode } from 'vite-plus/lint/plugins';

import { isEmitMap } from '../../shared/lib/emit-handler-maps.ts';
import { messageTags, returnedTags } from '../../shared/lib/message-tags.ts';
import { ruleOptions } from '../../shared/lib/rule-options.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';

/**
 * The prefix of a parent's message for a child's request to close.
 */
const REQUESTED_CLOSE = 'RequestedClose';

/**
 * The prefix of a parent's message for a child's request to open.
 */
const REQUESTED_OPEN = 'RequestedOpen';

/**
 * A message a handler of an event maps to: the event's tag, the message's tag and the property it is written at.
 */
interface Mapping {
  readonly event: string;
  readonly node: ESTree.Node;
  readonly tag: string;
}

/**
 * The messages one handler of an emit map returns, with the event it answers.
 */
const handlerMappings = (sourceCode: SourceCode, handler: ESTree.ObjectMethodProperty | ESTree.ObjectProperty): readonly Mapping[] => {
  return Array.flatMap(Option.toArray(staticKeyName(handler)), (event) => {
    return Array.map(returnedTags(sourceCode, handler.value), (tag) => {
      return {
        event,
        node: handler,
        tag,
      };
    });
  });
};

/**
 * Every message the handlers of an emit map return, with the event each answers.
 */
const mappings = (sourceCode: SourceCode, map: ESTree.ObjectExpression): readonly Mapping[] => {
  return Array.flatMap(map.properties, (property) => {
    return Match.value(property).pipe(
      Match.withReturnType<readonly Mapping[]>(),
      Match.discriminator('type')('Property', (handler) => {
        return handlerMappings(sourceCode, handler);
      }),
      Match.orElse(Function.constant([])),
    );
  });
};

/**
 * Reports each mapping whose message does not start with its event's tag and go on to name the child.
 */
const reportUnnamed = (context: Context, mapped: readonly Mapping[]): void => {
  Array.forEach(mapped, ({ event, node, tag }) => {
    if (pipe(tag, String.startsWith(event)) && tag.length > event.length) {
      return;
    }

    context.report({
      data: {
        event,
        tag,
      },
      messageId: 'unnamedChild',
      node,
    });
  });
};

/**
 * Reports each mapping whose name for the child neither equals nor extends, nor is extended by, the first mapping's of
 * the same map. A name extends another when it starts with it and goes on: `SelectChoice` extends `Select`, so
 * `RequestedOpenSelect`, `RequestedCloseSelect` and `PickedSelectChoice` of one child agree, in any order.
 */
const reportInconsistent = (context: Context, mapped: readonly Mapping[]): void => {
  const named = Array.filter(mapped, ({ event, tag }) => {
    return pipe(tag, String.startsWith(event)) && tag.length > event.length;
  });

  Option.match(Array.head(named), {
    onNone: Function.constVoid,
    onSome: (first) => {
      const child = pipe(first.tag, String.slice(first.event.length));

      Array.forEach(Array.drop(named, 1), ({ event, node, tag }) => {
        const name = pipe(tag, String.slice(event.length));

        if (pipe(name, String.startsWith(child)) || pipe(child, String.startsWith(name))) {
          return;
        }

        context.report({
          data: {
            child,
            tag,
          },
          messageId: 'inconsistentChild',
          node,
        });
      });
    },
  });
};

/**
 * The rule options: the components that wrap the UI kit's `Dialog`, whose `onOpen` option carries a request (a
 * project's `Modal`, `AlertModal` or `Sheet`).
 */
const readOptions = ruleOptions(
  Schema.Struct({
    requestWrappers: Schema.String.pipe(Schema.Array, Schema.withDecodingDefaultKey(Effect.succeed([]))),
  }),
);

/**
 * The components the rule's option lists as wrappers of the UI kit's `Dialog`; none when the option lists none.
 */
const requestWrappers = (option: Options[number] | undefined): HashSet.HashSet<string> => {
  return HashSet.fromIterable(readOptions(option).requestWrappers);
};

/**
 * Whether a property is an option of a call to one of the request wrappers.
 */
const isWrapperOption = (wrappers: HashSet.HashSet<string>, node: ESTree.Node): boolean => {
  const options = node.parent;

  if (options?.type !== 'ObjectExpression') {
    return false;
  }

  const call = options.parent;

  if (call?.type !== 'CallExpression' || call.callee.type !== 'Identifier') {
    return false;
  }

  return HashSet.has(wrappers, call.callee.name);
};

/**
 * The prefix of the parent's message for an option that carries a request; none for any other option.
 */
const requestPrefix = (option: string): Option.Option<string> => {
  return Match.value(option).pipe(Match.when('onClose', Function.constant(REQUESTED_CLOSE)), Match.when('onOpen', Function.constant(REQUESTED_OPEN)), Match.option);
};

/**
 * Reports a child's `onClose` message, on any call, and its `onOpen` message, on the request wrappers, unless it is
 * `RequestedClose` or `RequestedOpen` followed by the parent's name for the child. An `onOpen` of another component may
 * report a fact the component owns, so only the wrappers of the kit's `Dialog` are judged.
 */
const reportRequestMessage = (context: Context, wrappers: HashSet.HashSet<string>, node: ESTree.Node): void => {
  if (node.type !== 'Property') {
    return;
  }

  const prefix = pipe(
    staticKeyName(node),
    Option.flatMap(requestPrefix),
    Option.filter((requested) => {
      return requested === REQUESTED_CLOSE || isWrapperOption(wrappers, node);
    }),
  );

  if (Option.isNone(prefix)) {
    return;
  }

  const unrequested = Array.filter(messageTags(context.sourceCode, node.value), (tag) => {
    return !pipe(tag, String.startsWith(prefix.value)) || tag.length === prefix.value.length;
  });

  Array.forEach(unrequested, (tag) => {
    context.report({
      data: {
        prefix: prefix.value,
        tag,
      },
      messageId: 'requestNotNamed',
      node,
    });
  });
};

/**
 * Requires a parent's message for a child's event to be the event's tag followed by the parent's name for the child,
 * the same name for every event of that child, which a message may extend with a suffix: `RequestedClose` →
 * `RequestedCloseSelect`, `Picked` → `PickedSelectChoice` (a `Select` child's choice). A child's `onOpen` message is
 * `RequestedOpen` and its `onClose` message `RequestedClose`, followed by that name, never a `Clicked…` or `Closed…`
 * fact (for `onOpen`, on the wrappers of the kit's `Dialog` the option `requestWrappers` names, such as a project's
 * `Modal` and `Sheet`). An emit map is found wherever it is written (`onEmit: { … }`, `{ … } satisfies EmitHandlers<…>`
 * or `as`, a binding annotated with `EmitHandlers` or read as an `onEmit` value), a handler's messages through each
 * branch of a conditional, and a component's messages by their binding's name or by the name they are imported under.
 */
export const childNamedMessages = defineRule({
  create: (context) => {
    const wrappers = requestWrappers(context.options[0]);

    return {
      ObjectExpression: (node) => {
        if (!isEmitMap(context.sourceCode, node)) {
          return;
        }

        const mapped = mappings(context.sourceCode, node);

        reportUnnamed(context, mapped);
        reportInconsistent(context, mapped);
      },
      Property: (node) => {
        reportRequestMessage(context, wrappers, node);
      },
    };
  },
  meta: {
    defaultOptions: [
      {
        requestWrappers: [],
      },
    ],
    docs: {
      description: "Require a parent's message for a child's event to be the event's tag followed by the parent's name for the child.",
    },
    messages: {
      inconsistentChild: '`{{tag}}` names the child differently from the other messages of this map, whose child name is `{{child}}` or extends it. Rename it to end in `{{child}}`, or in a name that starts with it.',
      requestNotNamed: '`{{tag}}` answers a request. Name it `{{prefix}}` followed by the child: `{{prefix}}Settings`.',
      unnamedChild:
        "`{{tag}}` answers the event `{{event}}`. Name it the event followed by the child: `{{event}}<Child>`. When the child hands up one generic change, rename the child's event so that it is a prefix of the parent's message: the event `RequestedCollection` answered by `RequestedCollectionChoice` is the fix, not a different parent message.",
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          requestWrappers: {
            items: {
              type: 'string',
            },
            type: 'array',
          },
        },
        type: 'object',
      },
    ],
    type: 'suggestion',
  },
});
