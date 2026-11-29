import { Array, Function, HashSet, Match, Option, Predicate } from 'effect';
import { type Context, defineRule, type ESTree, type SourceCode } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from '../../shared/lib/local-definitions.ts';
import { importedPath, packageImports, type PackageImports } from '../../shared/lib/module-imports.ts';
import { qualifiedMemberName } from '../../shared/lib/qualified-member.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { propertyName } from '../../shared/lib/tagged-values.ts';

/**
 * The package whose `Effect` module logs.
 */
const EFFECT = 'effect';

/**
 * The logging functions of `Effect`, by their qualified names.
 */
const LOG_FUNCTIONS = HashSet.make('Effect.log', 'Effect.logDebug', 'Effect.logError', 'Effect.logFatal', 'Effect.logInfo', 'Effect.logTrace', 'Effect.logWarning');

/**
 * The level-taking logging function of `Effect`, called with its level and then with the entry
 * (`Effect.logWithLevel('Warn')('reload_mark_unavailable')`).
 */
const LOG_WITH_LEVEL = 'Effect.logWithLevel';

/**
 * The functions of `Effect` that drop a failure and log it when given a `log` option.
 */
const IGNORE_FUNCTIONS = HashSet.make('Effect.ignore', 'Effect.ignoreCause');

/**
 * An event name: lowercase words joined by underscores, such as `studio_request` or `preview_preparation_failed`.
 */
const EVENT_NAME = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/u;

/**
 * The qualified name of a callee, read through an import of `effect` or written as `Effect.*`.
 */
const calleeName = (imports: PackageImports, callee: ESTree.Node): Option.Option<string> => {
  return Option.orElse(importedPath(imports, callee), () => {
    return qualifiedMemberName(callee);
  });
};

/**
 * Whether a callee writes a log entry: one of the logging functions of `Effect`, or the function
 * `Effect.logWithLevel(level)` returns.
 */
const isLogCall = (imports: PackageImports, callee: ESTree.Expression | ESTree.Super): boolean => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return Option.contains(calleeName(imports, call.callee), LOG_WITH_LEVEL);
    }),
    Match.orElse((written) => {
      return Option.exists(calleeName(imports, written), (qualified) => {
        return HashSet.has(LOG_FUNCTIONS, qualified);
      });
    }),
  );
};

/**
 * Whether a template literal writes one event name, with no interpolation.
 */
const isEventTemplate = (template: ESTree.TemplateLiteral): boolean => {
  return (
    Array.isReadonlyArrayEmpty(template.expressions) &&
    Array.every(template.quasis, (quasi) => {
      return EVENT_NAME.test(quasi.value.raw);
    })
  );
};

/**
 * Whether a log message names its event: an event-name literal, inline or as the initializer of a constant of the
 * module. A computed message (`event._tag`, a call, an interpolation) does not, since nothing shows its words.
 */
const isEventName = (sourceCode: SourceCode, message: ESTree.CallExpression['arguments'][number]): boolean => {
  return Match.value(message).pipe(
    Match.discriminator('type')('Literal', (literal) => {
      return Predicate.isString(literal.value) && EVENT_NAME.test(literal.value);
    }),
    Match.discriminator('type')('TemplateLiteral', isEventTemplate),
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.exists(Option.flatMap(resolveVariable(sourceCode, identifier), stableConstInitializer), (initializer) => {
        return isEventName(sourceCode, initializer);
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * The `log` property of an options object, the argument that makes `Effect.ignore` log what it drops.
 */
const logOption = (argument: ESTree.CallExpression['arguments'][number]): Option.Option<ESTree.ObjectProperty> => {
  return Match.value(argument).pipe(
    Match.discriminator('type')('ObjectExpression', (options) => {
      return Array.findFirst(options.properties, (property): property is ESTree.ObjectProperty => {
        return property.type === 'Property' && Option.contains(propertyName(property), 'log');
      });
    }),
    Match.orElse(Option.none<ESTree.ObjectProperty>),
  );
};

/**
 * The `log` option of an `Effect.ignore` or `Effect.ignoreCause` call, given as its only argument or after its effect.
 */
const ignoreLogOption = (imports: PackageImports, node: ESTree.CallExpression): Option.Option<ESTree.ObjectProperty> => {
  const isIgnore = Option.exists(calleeName(imports, node.callee), (qualified) => {
    return HashSet.has(IGNORE_FUNCTIONS, qualified);
  });

  if (!isIgnore) {
    return Option.none();
  }

  return Array.findFirst(node.arguments, logOption);
};

/**
 * Reports the payload a log entry passes along and a message that is not an event-name literal.
 */
const reportLogEntry = (context: Context, node: ESTree.CallExpression): void => {
  const message = Array.head(node.arguments);
  const payload = Array.drop(node.arguments, 1);

  if (Array.isReadonlyArrayNonEmpty(payload)) {
    context.report({
      messageId: 'payload',
      node: payload[0],
    });
  }

  const namesEvent = Option.exists(message, (argument) => {
    return isEventName(context.sourceCode, argument);
  });

  if (!namesEvent) {
    context.report({
      messageId: 'eventName',
      node,
    });
  }
};

/**
 * Requires every `Effect.log*` and `Effect.logWithLevel(level)` entry to be one event-name literal and nothing else: the message names the event
 * (`Effect.logInfo('studio_request')`) and `Effect.annotateLogs` carries its ids, states and sizes, so log lines stay
 * searchable by event and a payload passed along cannot write messages, URLs or secrets into them. For the same
 * reason `Effect.ignore` and `Effect.ignoreCause` take no `log` option, which writes the whole cause.
 */
export const logEventName = defineRule({
  create: (context) => {
    const imports = packageImports(context.sourceCode.ast, EFFECT);

    return {
      CallExpression: (node) => {
        const ignoreLog = ignoreLogOption(imports, node);

        if (Option.isSome(ignoreLog)) {
          context.report({
            messageId: 'ignoreLog',
            node: ignoreLog.value,
          });
        }

        if (!isLogCall(imports, node.callee)) {
          return;
        }

        reportLogEntry(context, node);
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a log entry to be one event-name literal, with its fields in `Effect.annotateLogs`.',
    },
    messages: {
      eventName: 'A log message is an event-name literal in lowercase words joined by underscores (`studio_request`), inline or as a module constant, so log lines are searchable by event. Put what varies, a tag included, into `Effect.annotateLogs` fields.',
      ignoreLog:
        'A `log` option on `Effect.ignore` or `Effect.ignoreCause` logs the whole cause it drops, messages and stack included. In the Site, use `ignoreLogged` or `ignoreCauseLogged` of `shared/lib/logged-failures.ts` instead; each logs the event with annotated fields, then drops the failure. Elsewhere, log an annotated `Effect.log*` event with `Effect.tapError` (or `Effect.tapCause`), then `Effect.ignore`.',
      payload: 'A log entry takes its event name only. Carry ids, states and sizes in `Effect.annotateLogs` fields, never a payload argument, which writes whatever it holds (messages, URLs, secrets) into the log.',
    },
    type: 'suggestion',
  },
});
