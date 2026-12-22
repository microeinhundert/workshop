import { Array, Boolean, Function, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree, type Variable } from 'vite-plus/lint/plugins';

import { stableConstInitializer } from '../../shared/lib/local-definitions.ts';
import { containsNode, isNodeOfType } from '../../shared/lib/node-types.ts';
import { pipedSteps } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { resolveExpressionBinding } from '../../shared/lib/scope.ts';

/**
 * The function that hands over an effect's outcome as a value.
 */
const EXIT = ['Effect.exit'];

/**
 * The expression a `yield*` runs, when a node is one.
 */
const yielded = (node: ESTree.Node): Option.Option<ESTree.Expression> => {
  return pipe(
    Option.liftPredicate(node, isNodeOfType('YieldExpression')),
    Option.filter(({ delegate }) => {
      return delegate;
    }),
    Option.flatMapNullishOr(({ argument }) => {
      return argument;
    }),
  );
};

/**
 * Whether an expression is the exit of an effect: `Effect.exit(effect)`, or a pipe that ends in `Effect.exit`.
 */
const isExitOfEffect = (references: References, expression: ESTree.Node): boolean => {
  return Option.exists(Option.liftPredicate(expression, isNodeOfType('CallExpression')), (call) => {
    if (isReferenceTo(references, call.callee, EXIT)) {
      return true;
    }

    return Option.exists(Array.last(pipedSteps(references, call)), (step) => {
      return isReferenceTo(references, step, EXIT);
    });
  });
};

/**
 * The exit a branch asks about with `Exit.isFailure(exit)`: a `const` of the exit of an effect
 * (`yield* Effect.exit(…)`).
 */
const failedExit = (references: References, test: ESTree.Expression): Option.Option<Variable> => {
  return pipe(
    Option.liftPredicate(test, isNodeOfType('CallExpression')),
    Option.filter(({ callee }) => {
      return isReferenceTo(references, callee, ['Exit.isFailure']);
    }),
    Option.flatMap(({ arguments: passed }) => {
      return Array.head(passed);
    }),
    Option.flatMap((exit) => {
      return resolveExpressionBinding(references.sourceCode, exit);
    }),
    Option.filter((variable) => {
      return pipe(
        stableConstInitializer(variable),
        Option.flatMap(yielded),
        Option.exists((effect) => {
          return isExitOfEffect(references, effect);
        }),
      );
    }),
  );
};

/**
 * Whether a statement hands the exit on: `return yield* exit;`.
 */
const handsOn = (references: References, exit: Variable, statement: ESTree.Node): boolean => {
  return pipe(
    Option.liftPredicate(statement, isNodeOfType('ReturnStatement')),
    Option.flatMapNullishOr(({ argument }) => {
      return argument;
    }),
    Option.flatMap(yielded),
    Option.flatMap((value) => {
      return resolveExpressionBinding(references.sourceCode, value);
    }),
    Option.exists((variable) => {
      return variable === exit;
    }),
  );
};

/**
 * The statements of a block, or the one statement that stands in its place.
 */
const statementsOf = (statement: ESTree.Statement): readonly ESTree.Statement[] => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('BlockStatement', ({ body }) => {
      return body;
    }),
    Match.orElse((sole): readonly ESTree.Statement[] => {
      return [sole];
    }),
  );
};

/**
 * The statement right after a branch in its block.
 */
const statementAfter = (branch: ESTree.IfStatement): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(branch.parent, isNodeOfType('BlockStatement')),
    Option.flatMap(({ body }) => {
      return pipe(
        body,
        Array.dropWhile((statement) => {
          return !containsNode(Option.some(statement), branch);
        }),
        Array.get(1),
      );
    }),
  );
};

/**
 * Whether a branch on a failed exit does something and then hands the exit on, at its own end or right after itself.
 */
const isTapped = (references: References, exit: Variable, branch: ESTree.IfStatement): boolean => {
  const statements = statementsOf(branch.consequent);

  const handsOnInside = Option.exists(Array.last(statements), (last) => {
    return handsOn(references, exit, last);
  });

  const handsOnAfter = Option.exists(statementAfter(branch), (after) => {
    return handsOn(references, exit, after);
  });

  return Boolean.some([handsOnInside && Predicate.isTupleOfAtLeast(statements, 2), !handsOnInside && handsOnAfter]);
};

/**
 * Requires `Effect.tapCause` for a branch that rebuilds it: an effect's `Effect.exit` is asked with `Exit.isFailure`,
 * which holds for a defect as well as for a typed failure, an effect runs where it does, and the exit is then yielded
 * again (`return yield* exit`), at the end of the branch or right after it. `Effect.tapError` runs for a typed failure
 * alone, so it is the narrower choice and not the rewrite. A branch that drops the failure, fails with another one or
 * has an `else` is no tap.
 */
export const preferTapCause = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      IfStatement: (node) => {
        if (Predicate.isNotNullish(node.alternate)) {
          return;
        }

        Option.match(failedExit(references, node.test), {
          onNone: Function.constVoid,
          onSome: (exit) => {
            if (isTapped(references, exit, node)) {
              context.report({
                messageId: 'handBuilt',
                node,
              });
            }
          },
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require Effect.tapCause for a branch on Effect.exit that runs an effect on a failure and yields the exit again.',
    },
    messages: {
      handBuilt:
        'This runs an effect on a failure and hands the failure on, which `Effect.tapCause` does: `run.pipe(Effect.tapCause((cause) => …))`, with no `Effect.exit` and no branch. Like the branch, it runs for a defect too; `Effect.tapError` and `Effect.tapErrorTag` run for a typed failure alone, so take one of them only where a defect should not run the effect. A cleanup that an interruption must run too is `Effect.onError`.',
    },
    type: 'suggestion',
  },
});
