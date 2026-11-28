import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { memberName } from '../shared/member-name.ts';

/**
 * The binding of a component's messages: `NoteEditorMessage`, `HostMessage`.
 */
const MESSAGES_BINDING = /(?:Message|Messages)$/u;

/**
 * The type a map of event handlers satisfies: `View.Child.EmitHandlers<Events, Message>`.
 */
const EMIT_HANDLERS = 'EmitHandlers';

/**
 * The prefix of a parent's message for a child's request to close.
 */
const REQUESTED_CLOSE = 'RequestedClose';

/**
 * The name a property key spells, written as an identifier or a string.
 */
const keyName = (key: ESTree.PropertyKey): Option.Option<string> => {
  return Match.value(key).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.some(identifier.name);
    }),
    Match.discriminator('type')('Literal', (literal) => {
      return Option.liftPredicate(literal.value, Predicate.isString);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * The name of an object property, written as an identifier or a string.
 */
const propertyName = (node: ESTree.Node): Option.Option<string> => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Property', (property) => {
      return Option.flatMap(
        Option.liftPredicate(property, (written) => {
          return !written.computed;
        }),
        (written) => {
          return keyName(written.key);
        },
      );
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * The tag a call constructs a message of, `Tag` of `NoteMessage.Tag(…)`; none for any other expression.
 */
const messageTag = (expression: ESTree.Node | null | undefined): Option.Option<string> => {
  if (expression?.type !== 'CallExpression' || expression.callee.type !== 'MemberExpression') {
    return Option.none();
  }

  const { callee } = expression;

  if (callee.object.type !== 'Identifier' || !MESSAGES_BINDING.test(callee.object.name)) {
    return Option.none();
  }

  return memberName(callee);
};

/**
 * The tag of the message a statement returns, if it is a `return` of one.
 */
const statementTags = (statement: ESTree.Node): readonly string[] => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ReturnStatement', (returned) => {
      return Option.toArray(messageTag(returned.argument));
    }),
    Match.orElse(() => {
      return [];
    }),
  );
};

/**
 * The tags of the messages a function body returns: an expression body's own, or each top-level `return`'s.
 */
const bodyTags = (body: ESTree.Node): readonly string[] => {
  return Match.value(body).pipe(
    Match.discriminator('type')('BlockStatement', (block) => {
      return Array.flatMap(block.body, statementTags);
    }),
    Match.orElse((expression) => {
      return Option.toArray(messageTag(expression));
    }),
  );
};

/**
 * The tags of the messages a handler returns: its expression body, or each `return` among its top-level statements.
 */
const returnedTags = (handler: ESTree.Node): readonly string[] => {
  return Match.value(handler).pipe(
    Match.discriminator('type')('ArrowFunctionExpression', 'FunctionExpression', (fn) => {
      return Option.match(Option.fromNullishOr(fn.body), {
        onNone: () => {
          return [];
        },
        onSome: bodyTags,
      });
    }),
    Match.orElse(() => {
      return [];
    }),
  );
};

/**
 * The last segment of a type name: `EmitHandlers` of `View.Child.EmitHandlers`.
 */
const typeNameSegment = (name: ESTree.TSTypeName): Option.Option<string> => {
  return Match.value(name).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.some(identifier.name);
    }),
    Match.discriminator('type')('TSQualifiedName', (qualified) => {
      return Option.some(qualified.right.name);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * The last segment of the name a type reference names, `EmitHandlers` of `View.Child.EmitHandlers<…>`.
 */
const referencedTypeName = (type: ESTree.TSType): Option.Option<string> => {
  return Match.value(type).pipe(
    Match.discriminator('type')('TSTypeReference', (reference) => {
      return typeNameSegment(reference.typeName);
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * Whether an object maps a child's events to the parent's messages: the value of an `onEmit` property, or an object
 * that satisfies `EmitHandlers`.
 */
const isEmitMap = (node: ESTree.ObjectExpression): boolean => {
  return Match.value(node.parent).pipe(
    Match.discriminator('type')('Property', (property) => {
      return property.value === node && Option.contains(propertyName(property), 'onEmit');
    }),
    Match.discriminator('type')('TSSatisfiesExpression', (satisfies) => {
      return Option.contains(referencedTypeName(satisfies.typeAnnotation), EMIT_HANDLERS);
    }),
    Match.orElse(() => {
      return false;
    }),
  );
};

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
const handlerMappings = (handler: ESTree.ObjectProperty): readonly Mapping[] => {
  return Array.flatMap(Option.toArray(propertyName(handler)), (event) => {
    return Array.map(returnedTags(handler.value), (tag) => {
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
const mappings = (map: ESTree.ObjectExpression): readonly Mapping[] => {
  return Array.flatMap(map.properties, (property) => {
    return Match.value(property).pipe(
      Match.discriminator('type')('Property', handlerMappings),
      Match.orElse(() => {
        return [];
      }),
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
  if (node.type !== 'Property' || !Option.contains(propertyName(node), 'onClose')) {
    return;
  }

  const unrequested = Option.filter(messageTag(node.value), (tag) => {
    return !pipe(tag, String.startsWith(REQUESTED_CLOSE)) || tag.length === REQUESTED_CLOSE.length;
  });

  Option.match(unrequested, {
    onNone: Function.constVoid,
    onSome: (tag) => {
      context.report({
        data: {
          tag,
        },
        messageId: 'closeNotRequested',
        node,
      });
    },
  });
};

/**
 * Requires a parent's message for a child's event to be the event's tag followed by the parent's name for the child,
 * the same name for every event of that child, which a message may extend with a suffix: `RequestedClose` →
 * `RequestedCloseSelect`, `Picked` → `PickedSelectChoice` (a `Select` child's choice). A child's `onClose` message is `RequestedClose` followed by that name, never a `Closed…` fact.
 */
export const childNamedMessages = defineRule({
  create: (context) => {
    return {
      ObjectExpression: (node) => {
        if (!isEmitMap(node)) {
          return;
        }

        const mapped = mappings(node);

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
      unnamedChild: '`{{tag}}` answers the event `{{event}}`. Name it the event followed by the child: `{{event}}<Child>`.',
    },
    type: 'suggestion',
  },
});
