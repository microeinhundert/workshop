import { Array, Function, Match, Option, pipe } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { type FunctionLike, isFunctionLike } from '../../shared/lib/local-definitions.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { pipeCall, pipedSteps } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { resolveVariable } from '../../shared/lib/scope.ts';
import { staticKeyName } from '../../shared/lib/static-name.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * The functions that take an object whose `onFailure` handler receives the cause.
 */
const MATCH_CAUSE_FUNCTIONS = ['Effect.matchCause', 'Effect.matchCauseEager', 'Effect.matchCauseEffect', 'Effect.matchCauseEffectEager'];

/**
 * The functions whose last argument is the handler that receives the cause.
 */
const CATCH_CAUSE_FUNCTIONS = ['Effect.catchCause', 'Effect.catchCauseFilter', 'Effect.catchCauseIf'];

/**
 * The functions whose handler receives the cause second, after the value their filter selected.
 */
const SECOND_PARAMETER_CAUSE_FUNCTIONS = ['Effect.catchCauseFilter'];

/**
 * The functions that read only the typed failure of a cause and drop a defect or an interruption.
 */
const TYPED_FAILURE_READERS = ['Cause.findError', 'Cause.findErrorOption', 'Cause.findFail'];

/**
 * The functions that observe a cause, its defects included, and leave it as it was.
 */
const CAUSE_REPORTERS = ['Effect.tapCause', 'Effect.tapCauseFilter', 'Effect.tapCauseIf', 'Effect.tapDefect'];

/**
 * The function whose handler receives the defect, as its last argument.
 */
const CATCH_DEFECT_FUNCTIONS = ['Effect.catchDefect'];

/**
 * Whether a use of the cause parameter is the argument of a typed-failure reader.
 */
const isTypedFailureRead = (references: References, identifier: ESTree.Node): boolean => {
  const { parent } = identifier;

  if (parent?.type !== 'CallExpression' || parent.arguments[0] !== identifier) {
    return false;
  }

  return isReferenceTo(references, parent.callee, TYPED_FAILURE_READERS);
};

/**
 * Whether an inline handler reads its cause only through a typed-failure reader, at least once: its first parameter, or
 * its second for `Effect.catchCauseFilter`, whose handler receives the selected value first.
 */
const readsOnlyTypedFailure = (references: References, call: ESTree.CallExpression, handler: FunctionLike): boolean => {
  const causeIndex = isReferenceTo(references, call.callee, SECOND_PARAMETER_CAUSE_FUNCTIONS) ? 1 : 0;

  const uses = pipe(
    Array.get(handler.params, causeIndex),
    Option.filter(isNodeOfType('Identifier')),
    Option.flatMap((parameter) => {
      return resolveVariable(references.sourceCode, parameter);
    }),
    Option.map(({ references: found }) => {
      return found;
    }),
    Option.getOrElse(Function.constant([])),
  );

  return (
    Array.isReadonlyArrayNonEmpty(uses) &&
    Array.every(uses, ({ identifier }) => {
      return isTypedFailureRead(references, identifier);
    })
  );
};

/**
 * Whether a node is an observer of the cause: a call of one, or one passed as a pipe step.
 */
const isCauseReporter = (references: References, node: ESTree.Node): boolean => {
  return Match.value(unwrapSyntax(node)).pipe(
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return isReferenceTo(references, callee, CAUSE_REPORTERS);
    }),
    Match.orElse((other) => {
      return isReferenceTo(references, other, CAUSE_REPORTERS);
    }),
  );
};

/**
 * A test for the nodes other than the call.
 */
const isNotCall = (call: ESTree.CallExpression) => {
  return (node: ESTree.Node): boolean => {
    return node !== call;
  };
};

/**
 * Whether an earlier step of the `pipe` a handler call is a step of observes the cause.
 */
const reportedInPipe = (references: References, call: ESTree.CallExpression): boolean => {
  return pipe(
    Option.fromNullishOr(call.parent),
    Option.filter(isNodeOfType('CallExpression')),
    Option.flatMap((parent) => {
      return pipeCall(references, parent);
    }),
    Option.exists(({ steps, value }) => {
      const earlier = Array.takeWhile(steps, isNotCall(call));

      return Array.some([value, ...earlier], (step) => {
        return isCauseReporter(references, step);
      });
    }),
  );
};

/**
 * Whether the effect a handler call is given first observes the cause: an observer, or a `pipe` with one.
 */
const reportedInEffect = (references: References, call: ESTree.CallExpression): boolean => {
  return Option.exists(Array.head(call.arguments), (effect) => {
    const unwrapped = unwrapSyntax(effect);

    if (isCauseReporter(references, unwrapped)) {
      return true;
    }

    if (unwrapped.type !== 'CallExpression') {
      return false;
    }

    return Array.some(pipedSteps(references, unwrapped), (step) => {
      return isCauseReporter(references, step);
    });
  });
};

/**
 * Whether an observer of the cause runs before the handler call.
 */
const reportedBefore = (references: References, call: ESTree.CallExpression): boolean => {
  return reportedInPipe(references, call) || reportedInEffect(references, call);
};

/**
 * The inline function that handles the cause of a call, none for a call that is no such handler.
 */
const causeHandler = (references: References, call: ESTree.CallExpression): Option.Option<FunctionLike> => {
  if (isReferenceTo(references, call.callee, CATCH_CAUSE_FUNCTIONS)) {
    return pipe(Array.last(call.arguments), Option.map(unwrapSyntax), Option.filter(isFunctionLike));
  }

  if (!isReferenceTo(references, call.callee, MATCH_CAUSE_FUNCTIONS)) {
    return Option.none();
  }

  return pipe(
    Array.findFirst(call.arguments, isNodeOfType('ObjectExpression')),
    Option.flatMap(({ properties }) => {
      return Array.findFirst(properties, (property) => {
        return property.type === 'Property' && Option.contains(staticKeyName(property), 'onFailure');
      });
    }),
    Option.filter(isNodeOfType('Property')),
    Option.map(({ value }) => {
      return unwrapSyntax(value);
    }),
    Option.filter(isFunctionLike),
  );
};

/**
 * Whether an inline function has no parameter, or a first one that is an identifier nothing uses.
 */
const ignoresFirstParameter = (references: References, handler: FunctionLike): boolean => {
  return Option.match(Array.head(handler.params), {
    onNone: Function.constTrue,
    onSome: (parameter) => {
      return (
        parameter.type === 'Identifier' &&
        Option.exists(resolveVariable(references.sourceCode, parameter), ({ references: found }) => {
          return Array.isReadonlyArrayEmpty(found);
        })
      );
    },
  });
};

/**
 * Whether a handler of a defect never reads it: a `Function.constant(...)`, an inline function without a parameter, or
 * one whose first parameter is an identifier that nothing uses.
 */
const ignoresDefect = (references: References, handler: ESTree.Node): boolean => {
  const unwrapped = unwrapSyntax(handler);

  if (unwrapped.type !== 'CallExpression') {
    return isFunctionLike(unwrapped) && ignoresFirstParameter(references, unwrapped);
  }

  return isReferenceTo(references, unwrapped.callee, ['Function.constant']);
};

/**
 * Requires a `matchCause`-style failure handler that reads its cause only through `Cause.findError`,
 * `Cause.findErrorOption` or `Cause.findFail` to be preceded by a `tapCause`, `tapCauseIf`, `tapCauseFilter` or
 * `tapDefect` of the same effect: the handler turns a defect or an interruption into its fallback without a report.
 *
 * Checked for the `onFailure` handler of `Effect.matchCause`, `matchCauseEager`, `matchCauseEffect` and
 * `matchCauseEffectEager`, and the last argument of `Effect.catchCause`, `catchCauseIf` and `catchCauseFilter`, where
 * it is an inline function. Also requires an `Effect.catchDefect` whose handler ignores the defect (a
 * `Function.constant(...)`, a function without parameters or with an unused first parameter) to be preceded by an
 * observer of the cause. A handler that reads the cause another way (`Cause.hasDies`, `Cause.pretty`, a helper) or
 * that is not an inline function is not judged.
 */
export const noUnreportedDefectCause = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const ignored =
          isReferenceTo(references, node.callee, CATCH_DEFECT_FUNCTIONS) &&
          Option.exists(Array.last(node.arguments), (handler) => {
            return ignoresDefect(references, handler);
          });

        if (ignored && !reportedBefore(references, node)) {
          context.report({
            messageId: 'ignoredDefect',
            node,
          });
        }

        const handler = causeHandler(references, node);

        const readsOnlyTyped = Option.exists(handler, (found) => {
          return readsOnlyTypedFailure(references, node, found);
        });

        if (readsOnlyTyped && !reportedBefore(references, node)) {
          context.report({
            messageId: 'unreportedDefect',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require a cause handler that reads only the typed failure, or a catchDefect that ignores the defect, to follow a tapCause that reports defects.',
    },
    messages: {
      ignoredDefect:
        "This `Effect.catchDefect` handler ignores the defect, so a bug becomes its fallback with no trace. Drop the `catchDefect` and let the defect reach the caller (the harness-kit dispatcher logs it as `policy_failed_open`), or log it: use the handler's argument in an annotated log event, or report it first with `Effect.tapDefect`.",
      unreportedDefect:
        'This handler reads the cause only through `Cause.findError`/`Cause.findErrorOption`/`Cause.findFail`, so a defect, or an interruption the cause carries, becomes its fallback unreported. Report it first with `Effect.tapCause` (`Effect.tapDefect` sees defects alone) before this step, or read the whole cause.',
    },
    type: 'problem',
  },
});
