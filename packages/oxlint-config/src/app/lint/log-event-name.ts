import { Array, Function, HashSet, Match, Option, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { importedPath, packageImports, type PackageImports } from '../../shared/lib/module-imports.ts';
import { qualifiedMemberName } from '../../shared/lib/qualified-member.ts';

/**
 * The package whose `Effect` module logs.
 */
const EFFECT = 'effect';

/**
 * The logging functions of `Effect`, by their qualified names.
 */
const LOG_FUNCTIONS = HashSet.make('Effect.log', 'Effect.logDebug', 'Effect.logError', 'Effect.logFatal', 'Effect.logInfo', 'Effect.logTrace', 'Effect.logWarning');

/**
 * An event name: lowercase words joined by underscores, such as `studio_request` or `preview_preparation_failed`.
 */
const EVENT_NAME = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/u;

/**
 * Whether a callee is one of the logging functions of `Effect`, read through an import of `effect` or written as
 * `Effect.log*`.
 */
const isLogCall = (imports: PackageImports, callee: ESTree.Expression): boolean => {
  const name = Option.orElse(importedPath(imports, callee), () => {
    return qualifiedMemberName(callee);
  });

  return Option.exists(name, (qualified) => {
    return HashSet.has(LOG_FUNCTIONS, qualified);
  });
};

/**
 * Whether a log message names its event: a literal is an event name, and any other expression (`event._tag`) is taken
 * to compute one.
 */
const isEventName = (message: ESTree.CallExpression['arguments'][number]): boolean => {
  return Match.value(message).pipe(
    Match.discriminator('type')('Literal', (literal) => {
      return Predicate.isString(literal.value) && EVENT_NAME.test(literal.value);
    }),
    Match.discriminator('type')('TemplateLiteral', (template) => {
      return (
        Array.isReadonlyArrayEmpty(template.expressions) &&
        Array.every(template.quasis, (quasi) => {
          return EVENT_NAME.test(quasi.value.raw);
        })
      );
    }),
    Match.discriminator('type')('SpreadElement', Function.constFalse),
    Match.orElse(Function.constTrue),
  );
};

/**
 * Requires every `Effect.log*` entry to be one event-name literal and nothing else: the message names the event
 * (`Effect.logInfo('studio_request')`) and `Effect.annotateLogs` carries its ids, states and sizes, so log lines stay
 * searchable by event and a payload passed along cannot write messages, URLs or secrets into them.
 */
export const logEventName = defineRule({
  create: (context) => {
    const imports = packageImports(context.sourceCode.ast, EFFECT);

    return {
      CallExpression: (node) => {
        if (!isLogCall(imports, node.callee)) {
          return;
        }

        const [message, ...payload] = node.arguments;

        if (Array.isReadonlyArrayNonEmpty(payload)) {
          context.report({
            messageId: 'payload',
            node: payload[0],
          });
        }

        if (Predicate.isUndefined(message) || !isEventName(message)) {
          context.report({
            messageId: 'eventName',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a log entry to be one event-name literal, with its fields in `Effect.annotateLogs`.',
    },
    messages: {
      eventName: 'A log message names its event in lowercase words joined by underscores (`studio_request`), so log lines are searchable by event. Put what varies into `Effect.annotateLogs` fields.',
      payload: 'A log entry takes its event name only. Carry ids, states and sizes in `Effect.annotateLogs` fields, never a payload argument, which writes whatever it holds (messages, URLs, secrets) into the log.',
    },
    type: 'suggestion',
  },
});
