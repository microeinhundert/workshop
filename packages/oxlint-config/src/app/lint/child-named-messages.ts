import { Array, Function, Match, Option, pipe, String } from 'effect';
import { type Context, defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { isEmitMap } from '../../shared/lib/emit-handler-maps.ts';
import { messageTags, returnedTags } from '../../shared/lib/message-tags.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';

/**
 * The prefix of a parent's message for a child's request to close.
 */
const REQUESTED_CLOSE = 'RequestedClose';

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
const handlerMappings = (sourceCode: SourceCode, handler: ESTree.ObjectProperty): readonly Mapping[] => {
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
 * Reports a child's `onClose` message unless it is `RequestedClose` followed by the parent's name for the child.
 */
const reportCloseMessage = (context: Context, node: ESTree.Node): void => {
  if (node.type !== 'Property' || !Option.contains(staticKeyName(node), 'onClose')) {
    return;
  }

  const unrequested = Array.filter(messageTags(context.sourceCode, node.value), (tag) => {
    return !pipe(tag, String.startsWith(REQUESTED_CLOSE)) || tag.length === REQUESTED_CLOSE.length;
  });

  Array.forEach(unrequested, (tag) => {
    context.report({
      data: {
        tag,
      },
      messageId: 'closeNotRequested',
      node,
    });
  });
};

/**
 * Requires a parent's message for a child's event to be the event's tag followed by the parent's name for the child,
 * the same name for every event of that child, which a message may extend with a suffix: `RequestedClose` →
 * `RequestedCloseSelect`, `Picked` → `PickedSelectChoice` (a `Select` child's choice). A child's `onClose` message is `RequestedClose` followed by that name, never a `Closed…` fact. An emit map is found
 * wherever it is written (`onEmit: { … }`, `{ … } satisfies EmitHandlers<…>` or `as`, a binding annotated with
 * `EmitHandlers` or read as an `onEmit` value), a handler's messages through each branch of a conditional, and a
 * component's messages by their binding's name or by the name they are imported under.
 */
export const childNamedMessages = defineRule({
  create: (context) => {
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
        reportCloseMessage(context, node);
      },
    };
  },
  meta: {
    docs: {
      description: "Require a parent's message for a child's event to be the event's tag followed by the parent's name for the child.",
    },
    messages: {
      closeNotRequested: '`{{tag}}` answers a request to close. Name it `RequestedClose` followed by the child: `RequestedCloseSettings`.',
      inconsistentChild: '`{{tag}}` names the child differently from the other messages of this map, whose child name is `{{child}}` or extends it.',
      unnamedChild:
        "`{{tag}}` answers the event `{{event}}`. Name it the event followed by the child: `{{event}}<Child>`. When the child hands up one generic change, rename the child's event so that it is a prefix of the parent's message: the event `RequestedCollection` answered by `RequestedCollectionChoice` is the fix, not a different parent message.",
    },
    type: 'suggestion',
  },
});
