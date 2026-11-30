import { Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { expressionBody, isNodeOfType } from '../../shared/lib/node-types.ts';
import { unwrapParentheses } from '../../shared/lib/typed-wrappers.ts';

/**
 * The `Number` function that does what a step of one does, by the operator of the step.
 */
const STEP_FUNCTIONS = {
  '+': 'Number.increment',
  '-': 'Number.decrement',
} satisfies {
  readonly [operator: string]: string;
};

/**
 * Whether a node is the literal `1`.
 */
const isOne = (node: ESTree.Node): boolean => {
  return pipe(
    Option.liftPredicate(node, isNodeOfType('Literal')),
    Option.exists(({ value }) => {
      return value === 1;
    }),
  );
};

/**
 * Whether a node reads the parameter of the given name.
 */
const readsParameter = (node: ESTree.Node, name: string): boolean => {
  return pipe(
    Option.liftPredicate(node, isNodeOfType('Identifier')),
    Option.exists((identifier) => {
      return identifier.name === name;
    }),
  );
};

/**
 * The argument of the `return` that is the only statement of a block.
 */
const soleReturnArgument = (block: ESTree.BlockStatement): Option.Option<ESTree.Expression> => {
  return pipe(
    Option.liftPredicate(block.body, Predicate.isTupleOf(1)),
    Option.flatMap(([statement]) => {
      return Option.liftPredicate(statement, isNodeOfType('ReturnStatement'));
    }),
    Option.flatMap(({ argument }) => {
      return Option.fromNullishOr(argument);
    }),
  );
};

/**
 * The expression an arrow function returns: its expression body, or the argument of the only `return` of a block body.
 */
const returnedExpression = (arrow: ESTree.ArrowFunctionExpression): Option.Option<ESTree.Expression> => {
  return Option.orElse(expressionBody(arrow), () => {
    return pipe(Option.liftPredicate(arrow.body, isNodeOfType('BlockStatement')), Option.flatMap(soleReturnArgument));
  });
};

/**
 * The name of the only parameter of a plain arrow function, when it takes one identifier and is not `async`.
 */
const onlyParameter = (arrow: ESTree.ArrowFunctionExpression): Option.Option<string> => {
  return pipe(
    Option.liftPredicate(arrow.params, Predicate.isTupleOf(1)),
    Option.filter(() => {
      return !arrow.async;
    }),
    Option.flatMap(([parameter]) => {
      return Option.liftPredicate(parameter, isNodeOfType('Identifier'));
    }),
    Option.map(({ name }) => {
      return name;
    }),
  );
};

/**
 * The `Number` function that a binary expression stands for when it adds or subtracts one from the parameter: `p + 1`,
 * `1 + p` and `p - 1`.
 */
const stepOf = (expression: ESTree.BinaryExpression | ESTree.PrivateInExpression, name: string): Option.Option<string> => {
  const left = unwrapParentheses(expression.left);
  const right = unwrapParentheses(expression.right);

  /**
   * Whether the parameter is the first operand and one the second.
   */
  const isStep = (operand: ESTree.Node, one: ESTree.Node): boolean => {
    return readsParameter(operand, name) && isOne(one);
  };

  return Match.value(expression.operator).pipe(
    Match.withReturnType<Option.Option<string>>(),
    Match.when('+', () => {
      return Option.liftPredicate(STEP_FUNCTIONS['+'], () => {
        return isStep(left, right) || isStep(right, left);
      });
    }),
    Match.when('-', () => {
      return Option.liftPredicate(STEP_FUNCTIONS['-'], () => {
        return isStep(left, right);
      });
    }),
    Match.orElse(Option.none<string>),
  );
};

/**
 * The `Number` function an arrow function is replaced by, when it only steps its parameter by one.
 */
const replacementOf = (arrow: ESTree.ArrowFunctionExpression): Option.Option<string> => {
  return Option.flatMap(onlyParameter(arrow), (name) => {
    return pipe(
      returnedExpression(arrow),
      Option.map(unwrapParentheses),
      Option.flatMap((body) => {
        return Option.liftPredicate(body, isNodeOfType('BinaryExpression'));
      }),
      Option.flatMap((body) => {
        return stepOf(body, name);
      }),
    );
  });
};

/**
 * Requires `Number.increment` and `Number.decrement` where a number is stepped by one, not an arrow function that only
 * returns its parameter plus one (`(count) => count + 1`, `(count) => 1 + count`) or minus one (`(count) => count - 1`),
 * which restate them.
 */
export const preferNumberStep = defineRule({
  create: (context) => {
    return {
      ArrowFunctionExpression: (node) => {
        const replacement = replacementOf(node);

        if (Option.isSome(replacement)) {
          context.report({
            data: {
              replacement: replacement.value,
            },
            messageId: 'preferStep',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require Number.increment and Number.decrement over an arrow function that adds or subtracts one.',
    },
    messages: {
      preferStep: 'Use `{{replacement}}` from `effect` instead of an arrow function that only steps its parameter by one; this form is reported even where the Effect UI docs show it, such as `(n) => n + 1` in the `$.evolve` example.',
    },
    type: 'suggestion',
  },
});
