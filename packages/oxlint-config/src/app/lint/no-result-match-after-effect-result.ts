import { Array, Option, Predicate } from 'effect';
import { defineRule, type ESTree, type Variable } from 'vite-plus/lint/plugins';

import { pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { containsNode } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { isReassigned } from '../../shared/lib/variable-bindings.ts';

/**
 * The function that turns an effect's outcome into a `Result` value.
 */
const EFFECT_RESULT = ['Effect.result'];

/**
 * The function that folds a `Result` value.
 */
const RESULT_MATCH = ['Result.match'];

/**
 * A reference to a binding, as the scope analysis lists them.
 */
type Reference = Variable['references'][number];

/**
 * Whether a call turns an effect's outcome into a `Result`: `Effect.result(effect)`, or a pipe whose last step is
 * `Effect.result`.
 */
const isEffectResult = (references: References, call: ESTree.CallExpression): boolean => {
  if (isReferenceTo(references, call.callee, EFFECT_RESULT)) {
    return true;
  }

  return Option.exists(pipeCall(references, call), ({ steps }) => {
    return Option.exists(Array.last(steps), (step) => {
      return isReferenceTo(references, step, EFFECT_RESULT);
    });
  });
};

/**
 * Whether a binding's initializer yields an effect's outcome as a `Result`: `yield* Effect.result(effect)`.
 */
const yieldsResult = (references: References, init: ESTree.Expression | null): boolean => {
  if (init?.type !== 'YieldExpression' || !init.delegate) {
    return false;
  }

  return init.argument?.type === 'CallExpression' && isEffectResult(references, init.argument);
};

/**
 * Whether a node is a call of `Result.match` with the given number of arguments: two data-first, one in a pipe.
 */
const isMatchCall = (references: References, node: ESTree.Node, arity: number): boolean => {
  if (node.type !== 'CallExpression') {
    return false;
  }

  return isReferenceTo(references, node.callee, RESULT_MATCH) && node.arguments.length === arity;
};

/**
 * Whether a call matches the read value and does nothing else with it: `Result.match(value, handlers)`, or a pipe of
 * the value (`value.pipe(…)`, `pipe(value, …)`) whose one step is `Result.match(handlers)`.
 */
const matchesValue = (references: References, call: ESTree.Node, value: ESTree.Node): boolean => {
  if (call.type !== 'CallExpression') {
    return false;
  }

  if (isMatchCall(references, call, 2)) {
    return containsNode(Array.head(call.arguments), value);
  }

  return Option.exists(pipeCall(references, call), ({ steps, value: piped }) => {
    if (piped !== value) {
      return false;
    }

    return Predicate.isTupleOf(steps, 1) && isMatchCall(references, steps[0], 1);
  });
};

/**
 * The call of `Result.match` that folds a read of a binding, the read's parent being the call or, for `value.pipe(…)`,
 * the member whose parent is; none for any other read.
 */
const matchOfRead = (references: References, { identifier }: Reference): Option.Option<ESTree.Node> => {
  const { parent } = identifier;

  return Array.findFirst([parent, parent?.parent], (call) => {
    return Option.liftPredicate(call, (candidate): candidate is ESTree.Node => {
      return Predicate.isNotNullish(candidate) && matchesValue(references, candidate, identifier);
    });
  });
};

/**
 * The call of `Result.match` that is the one read of a binding that never changes; none for a binding read otherwise.
 */
const onlyMatch = (references: References, variable: Variable): Option.Option<ESTree.Node> => {
  if (isReassigned(variable)) {
    return Option.none();
  }

  const reads = Array.filter(variable.references, (reference) => {
    return reference.isRead();
  });

  if (!Predicate.isTupleOf(reads, 1)) {
    return Option.none();
  }

  return matchOfRead(references, reads[0]);
};

/**
 * The message for a match: `Effect.matchEffect` where the match is yielded, since its handlers then return effects the
 * generator runs, `Effect.match` otherwise.
 */
const messageFor = (match: ESTree.Node): 'effectMatch' | 'effectMatchEffect' => {
  const { parent } = match;

  if (parent?.type === 'YieldExpression' && parent.delegate) {
    return 'effectMatchEffect';
  }

  return 'effectMatch';
};

/**
 * Reports a binding of `yield* Effect.result(effect)` whose only read is `Result.match`: `Effect.match` (or
 * `Effect.matchEffect`, where the match is yielded) folds the effect's outcome in one step, without the intermediate
 * `Result`.
 */
export const noResultMatchAfterEffectResult = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      VariableDeclarator: (node) => {
        if (node.id.type !== 'Identifier' || !yieldsResult(references, node.init)) {
          return;
        }

        const match = Array.findFirst(context.sourceCode.getDeclaredVariables(node), (variable) => {
          return onlyMatch(references, variable);
        });

        if (Option.isNone(match)) {
          return;
        }

        context.report({
          data: {
            name: node.id.name,
          },
          messageId: messageFor(match.value),
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Effect.match` (or `Effect.matchEffect`) where the outcome of `yield* Effect.result(effect)` is only read by `Result.match`.',
    },
    messages: {
      effectMatch: '`{{name}}` holds the outcome of `Effect.result` only for `Result.match` to fold. Fold the effect itself: `yield* Effect.match(effect, { onFailure, onSuccess })` with the same handlers, which like the match lets a defect fail.',
      effectMatchEffect:
        '`{{name}}` holds the outcome of `Effect.result` only for a yielded `Result.match`, whose handlers return effects. Fold the effect itself: `yield* Effect.matchEffect(effect, { onFailure, onSuccess })` with the same handlers, which runs the effect the handler returns and like the match lets a defect fail.',
    },
    type: 'suggestion',
  },
});
