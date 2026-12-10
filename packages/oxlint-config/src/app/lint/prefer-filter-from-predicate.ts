import { Array, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import type { FunctionLike } from '../../shared/lib/local-definitions.ts';
import { isReferenceTo, packageReferences, type References } from '../../shared/lib/references.ts';
import { unwrapSyntax } from '../../shared/lib/typed-wrappers.ts';

/**
 * What one branch of a hand-written filter does with its input: keeps it (`Result.succeed(input)`) or drops it
 * (`Result.failVoid`, `Result.fail(input)`).
 */
type Outcome = 'drop' | 'keep';

/**
 * The functions that make a `Result` of one value, and what a call of one with the input does with it.
 */
const OUTCOME_CALLS: readonly (readonly [string, Outcome])[] = [
  ['Result.succeed', 'keep'],
  ['Result.fail', 'drop'],
];

/**
 * Whether a call passes the input, and nothing else: `f(input)`.
 */
const passesOnlyInput = (call: ESTree.CallExpression, input: string): boolean => {
  if (!Predicate.isTupleOf(call.arguments, 1)) {
    return false;
  }

  return Option.exists(Array.head(call.arguments), (argument) => {
    return argument.type === 'Identifier' && argument.name === input;
  });
};

/**
 * What a call does with the input, when it is `Result.succeed(input)` or `Result.fail(input)`.
 */
const outcomeOfCall = (references: References, call: ESTree.CallExpression, input: string): Option.Option<Outcome> => {
  if (!passesOnlyInput(call, input)) {
    return Option.none();
  }

  return Array.findFirst(OUTCOME_CALLS, ([path, outcome]) => {
    return Option.liftPredicate(outcome, () => {
      return isReferenceTo(references, call.callee, [path]);
    });
  });
};

/**
 * What a returned value does with the input; none for a value that neither keeps nor drops it.
 */
const outcomeOf = (references: References, node: ESTree.Node, input: string): Option.Option<Outcome> => {
  const value = unwrapSyntax(node);

  if (isReferenceTo(references, value, ['Result.failVoid'])) {
    return Option.some('drop');
  }

  return Match.value(value).pipe(
    Match.discriminator('type')('CallExpression', (call) => {
      return outcomeOfCall(references, call, input);
    }),
    Match.orElse(Option.none<Outcome>),
  );
};

/**
 * The statement of a block that holds exactly one.
 */
const onlyStatement = (body: readonly (ESTree.Directive | ESTree.Statement)[]): Option.Option<ESTree.Directive | ESTree.Statement> => {
  return Option.filter(Array.head(body), () => {
    return Predicate.isTupleOf(body, 1);
  });
};

/**
 * The value a branch of an `if` returns: its `return` statement, alone or as the one statement of a block.
 */
const returnedBy = (statement: ESTree.Directive | ESTree.Statement): Option.Option<ESTree.Node> => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ReturnStatement', ({ argument }) => {
      return Option.fromNullishOr(argument);
    }),
    Match.discriminator('type')('BlockStatement', ({ body }) => {
      return Option.flatMap(onlyStatement(body), returnedBy);
    }),
    Match.orElse(Option.none<ESTree.Node>),
  );
};

/**
 * The value a branch of an `if` returns, none for a missing `else`.
 */
const returnedByBranch = (statement: ESTree.Statement | null): Option.Option<ESTree.Node> => {
  return Option.flatMap(Option.fromNullishOr(statement), returnedBy);
};

/**
 * The two values a conditional expression chooses between; none for any other value.
 */
const conditionalBranches = (node: ESTree.Node | null): Option.Option<readonly ESTree.Node[]> => {
  return pipe(
    Option.fromNullishOr(node),
    Option.map(unwrapSyntax),
    Option.flatMap((value) => {
      return Match.value(value).pipe(
        Match.discriminator('type')('ConditionalExpression', ({ alternate, consequent }) => {
          return Option.some([consequent, alternate]);
        }),
        Match.orElse(Option.none<readonly ESTree.Node[]>),
      );
    }),
  );
};

/**
 * The two values an `if` returns from its branches: `if (c) return a; else return b;`.
 */
const ifElseBranches = (statement: ESTree.IfStatement): Option.Option<readonly ESTree.Node[]> => {
  return Option.all([returnedByBranch(statement.consequent), returnedByBranch(statement.alternate)]);
};

/**
 * The two values a body of one statement chooses between: a returned conditional, or an `if` with an `else`.
 */
const branchesOfStatement = (statement: ESTree.Directive | ESTree.Statement): Option.Option<readonly ESTree.Node[]> => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ReturnStatement', ({ argument }) => {
      return conditionalBranches(argument);
    }),
    Match.discriminator('type')('IfStatement', ifElseBranches),
    Match.orElse(Option.none<readonly ESTree.Node[]>),
  );
};

/**
 * The two values a guard and a final `return` choose between: `if (c) return a; return b;`.
 */
const guardBranches = (guard: ESTree.Directive | ESTree.Statement, last: ESTree.Directive | ESTree.Statement): Option.Option<readonly ESTree.Node[]> => {
  if (guard.type !== 'IfStatement' || Predicate.isNotNull(guard.alternate)) {
    return Option.none();
  }

  return Option.all([returnedBy(guard.consequent), returnedBy(last)]);
};

/**
 * The two values a block body chooses between, or none for a body of another shape.
 */
const branchesOfBlock = ({ body }: ESTree.FunctionBody): Option.Option<readonly ESTree.Node[]> => {
  if (Predicate.isTupleOf(body, 1)) {
    return branchesOfStatement(body[0]);
  }

  if (Predicate.isTupleOf(body, 2)) {
    return guardBranches(body[0], body[1]);
  }

  return Option.none();
};

/**
 * The two values a function's body chooses between: an expression body's conditional, or what its block returns.
 */
const branchesOf = (node: FunctionLike): Option.Option<readonly ESTree.Node[]> => {
  return Match.value(node.body).pipe(Match.discriminator('type')('BlockStatement', branchesOfBlock), Match.orElse(conditionalBranches));
};

/**
 * The name of a function's one parameter, when it is a plain identifier.
 */
const onlyParameter = (node: FunctionLike): Option.Option<string> => {
  const { params } = node;

  return pipe(
    Array.head(params),
    Option.filter(() => {
      return Predicate.isTupleOf(params, 1);
    }),
    Option.flatMap((parameter) => {
      return Match.value(parameter).pipe(
        Match.discriminator('type')('Identifier', ({ name }) => {
          return Option.some(name);
        }),
        Match.orElse(Option.none<string>),
      );
    }),
  );
};

/**
 * Whether one of the branches keeps the input and the other drops it.
 */
const keepsOrDrops = (references: References, input: string, branches: readonly ESTree.Node[]): boolean => {
  return pipe(
    branches,
    Array.map((branch) => {
      return outcomeOf(references, branch, input);
    }),
    Option.all,
    Option.exists((outcomes) => {
      return Array.contains(outcomes, 'keep') && Array.contains(outcomes, 'drop');
    }),
  );
};

/**
 * Whether a function keeps its one input when a condition holds and drops it otherwise: one branch returns
 * `Result.succeed(input)`, the other `Result.failVoid` or `Result.fail(input)`.
 */
const isPredicateFilter = (references: References, node: FunctionLike): boolean => {
  return Option.exists(Option.all([onlyParameter(node), branchesOf(node)]), ([input, branches]) => {
    return keepsOrDrops(references, input, branches);
  });
};

/**
 * Whether a function is the filter of an `Array.filterMap` call, where `Array.filter` keeps the same elements.
 */
const filtersArray = (references: References, node: FunctionLike): boolean => {
  const { parent } = node;

  return parent.type === 'CallExpression' && isReferenceTo(references, parent.callee, ['Array.filterMap']);
};

/**
 * Requires `Filter.fromPredicate` (or `Array.filter` as the function of `Array.filterMap`) for a hand-written filter
 * that keeps its input when a condition holds and drops it otherwise: `if (!p(x)) return Result.failVoid; return
 * Result.succeed(x)`, its reverse, an `if` with an `else` or a conditional expression, with `Result.fail(x)` as the
 * drop too.
 */
export const preferFilterFromPredicate = defineRule({
  create: (context) => {
    const references = packageReferences(context.sourceCode, 'effect');

    return {
      'ArrowFunctionExpression, FunctionExpression': (node: FunctionLike) => {
        if (!isPredicateFilter(references, node)) {
          return;
        }

        context.report({
          messageId: filtersArray(references, node) ? 'arrayFilter' : 'fromPredicate',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require `Filter.fromPredicate` for a hand-written filter that keeps its input when a condition holds.',
    },
    messages: {
      arrayFilter: 'This filter keeps the element when a condition holds and drops it otherwise, so `Array.filterMap` with it is `Array.filter(elements, (element) => condition)`, which a refinement narrows as well.',
      fromPredicate:
        'This function keeps its input when a condition holds and drops it otherwise. Write `Filter.fromPredicate((input) => condition)` from `effect`, which fails with the input where the condition does not hold (`Result.fail(input)`, where `Result.failVoid` failed with nothing).',
    },
    type: 'suggestion',
  },
});
