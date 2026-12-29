import { Array, Function, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree, type Variable } from 'vite-plus/lint/plugins';

import { writtenValue } from '../../shared/lib/called-definition.ts';
import { holdsNode } from '../../shared/lib/child-nodes.ts';
import { stableConstInitializer } from '../../shared/lib/const-initializers.ts';
import { pipedSteps } from '../../shared/lib/effect/pipe-calls.ts';
import { conditionTag } from '../../shared/lib/effect/tag-comparisons.ts';
import { enclosingBoundary } from '../../shared/lib/function-boundary.ts';
import { isNodeOfType } from '../../shared/lib/node-types.ts';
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
 * The value a condition says has failed, given whether the condition holds: that of `Exit.isFailure(exit)`,
 * `!Exit.isSuccess(exit)` or `exit._tag === 'Failure'`, also held by a `const` of the file.
 */
const failedValue = (references: References, condition: ESTree.Node, holds = true): Option.Option<ESTree.Node> => {
  const written = writtenValue(references.sourceCode, condition);

  if (written.type === 'UnaryExpression' && written.operator === '!') {
    return failedValue(references, written.argument, !holds);
  }

  if (written.type === 'CallExpression' && isReferenceTo(references, written.callee, [holds ? 'Exit.isFailure' : 'Exit.isSuccess'])) {
    return Array.head(written.arguments);
  }

  return Option.flatMap(conditionTag(references, written), ({ equal, owner, tag }) => {
    return Option.filter(owner, () => {
      return tag === (equal === holds ? 'Failure' : 'Success');
    });
  });
};

/**
 * The exit a branch says has failed ({@link failedValue}): a
 * `const` of the exit of an effect (`yield* Effect.exit(…)`).
 */
const failedExit = (references: References, test: ESTree.Expression): Option.Option<Variable> => {
  return pipe(
    failedValue(references, test),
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
 * The statements of the block a branch is in.
 */
const statementsAround = ({ parent }: ESTree.IfStatement): readonly ESTree.Node[] => {
  return pipe(
    Option.liftPredicate(parent, isNodeOfType('BlockStatement')),
    Option.map(({ body }): readonly ESTree.Node[] => {
      return body;
    }),
    Option.getOrElse(Array.empty<ESTree.Node>),
  );
};

/**
 * Whether some statements hold a node of a type that belongs to the function a branch is in, not to one nested in them.
 */
const holdsOwn = (references: References, branch: ESTree.IfStatement, statements: readonly ESTree.Node[]) => {
  return (type: ESTree.Node['type']): boolean => {
    return Array.some(statements, (statement) => {
      return holdsNode(statement, references.sourceCode.visitorKeys, (node) => {
        return node.type === type && enclosingBoundary(node) === enclosingBoundary(branch);
      });
    });
  };
};

/**
 * Whether a branch comes right after its exit in one block, but for statements that
 * run no effect: a tap would run its own effect before one that stands between them.
 */
const followsItsExit = (references: References, exit: Variable, branch: ESTree.IfStatement): boolean => {
  const before = Array.takeWhile(statementsAround(branch), (statement) => {
    return statement !== branch;
  });

  /**
   * Whether a statement declares the exit.
   */
  const isDeclaration = (statement: ESTree.Node): boolean => {
    return Array.some(exit.defs, ({ node }) => {
      return node.parent === statement;
    });
  };

  if (!Array.some(before, isDeclaration)) {
    return false;
  }

  const between = Array.drop(Array.dropWhile(before, Predicate.not(isDeclaration)), 1);

  return !holdsOwn(references, branch, between)('YieldExpression');
};

/**
 * Whether a branch on a failed exit does something and then hands the exit
 * on, at its own end or right after itself, and on every way through it.
 */
const isTapped = (references: References, exit: Variable, branch: ESTree.IfStatement): boolean => {
  const statements = statementsOf(branch.consequent);

  const handsOnInside = Option.exists(Array.last(statements), (last) => {
    return handsOn(references, exit, last);
  });

  const after = Array.get(
    Array.dropWhile(statementsAround(branch), (statement) => {
      return statement !== branch;
    }),
    1,
  );

  const effects = handsOnInside ? Array.dropRight(statements, 1) : statements;

  if (Array.isReadonlyArrayEmpty(effects) || holdsOwn(references, branch, effects)('ReturnStatement')) {
    return false;
  }

  return (
    handsOnInside ||
    Option.exists(after, (statement) => {
      return handsOn(references, exit, statement);
    })
  );
};

/**
 * Requires `Effect.tapCause` for a branch that rebuilds it: an effect's `Effect.exit` is asked with
 * `Exit.isFailure`, which holds for a defect as well as for a typed failure, an effect runs where it
 * does, and the exit is then yielded again (`return yield* exit`), at the end of the branch or right
 * after it. `!Exit.isSuccess(exit)`, the tag of the exit and a `const` of the test ask the same.
 * `Effect.tapError` runs for a typed failure alone, so it is the narrower choice and not the rewrite.
 *
 * A branch that drops the failure, fails with another one, ends early or has an `else` is no tap, and neither is one
 * after another effect, which a tap would run later. Left out on purpose: a branch in a block of its own, or with a
 * condition of its own beside the test, which only some runs reach.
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
            if (followsItsExit(references, exit, node) && isTapped(references, exit, node)) {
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
