import { Array, Match, Option, pipe, Predicate } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { expressionBody, isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, type References } from '../../shared/lib/references.ts';
import { unwrapParentheses } from '../../shared/lib/typed-wrappers.ts';

/**
 * The step of one an arrow function restates: the module that has it and whether it adds or subtracts.
 */
interface Step {
  readonly direction: 'decrement' | 'increment';
  readonly module: 'BigInt' | 'Number';
}

/**
 * The paths of Effect's `MutableRef.update`, as `referencePath` resolves them.
 */
const MUTABLE_REF_UPDATE = ['MutableRef.update'];

/**
 * The direction of a step, by the operator of the step.
 */
const DIRECTIONS = {
  '+': 'increment',
  '-': 'decrement',
} satisfies {
  readonly [operator: string]: Step['direction'];
};

/**
 * The module whose steps a literal one asks for: `1` is a number and `1n` a bigint; none for any other node.
 */
const moduleOfOne = (node: ESTree.Node): Option.Option<Step['module']> => {
  return pipe(
    Option.liftPredicate(node, isNodeOfType('Literal')),
    Option.flatMap(({ value }) => {
      return Match.value(value).pipe(
        Match.withReturnType<Option.Option<Step['module']>>(),
        Match.when(1, () => {
          return Option.some('Number');
        }),
        Match.when(1n, () => {
          return Option.some('BigInt');
        }),
        Match.orElse(Option.none<Step['module']>),
      );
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
 * The module of the one, when the parameter is the operand and a one the other.
 */
const oneAgainst = (name: string, operand: ESTree.Node, one: ESTree.Node): Option.Option<Step['module']> => {
  return Option.filter(moduleOfOne(one), () => {
    return readsParameter(operand, name);
  });
};

/**
 * The step of the given direction in a module.
 */
const stepIn = (direction: Step['direction']) => {
  return (module: Step['module']): Step => {
    return {
      direction,
      module,
    };
  };
};

/**
 * The step a binary expression stands for when it adds or subtracts one from the parameter: `p + 1`, `1 + p` and
 * `p - 1`, with `1n` for a bigint.
 */
const stepOf = (expression: ESTree.BinaryExpression | ESTree.PrivateInExpression, name: string): Option.Option<Step> => {
  const left = unwrapParentheses(expression.left);
  const right = unwrapParentheses(expression.right);

  return Match.value(expression.operator).pipe(
    Match.withReturnType<Option.Option<Step>>(),
    Match.when('+', () => {
      return pipe(
        oneAgainst(name, left, right),
        Option.orElse(() => {
          return oneAgainst(name, right, left);
        }),
        Option.map(stepIn(DIRECTIONS['+'])),
      );
    }),
    Match.when('-', () => {
      return Option.map(oneAgainst(name, left, right), stepIn(DIRECTIONS['-']));
    }),
    Match.orElse(Option.none<Step>),
  );
};

/**
 * The step an arrow function stands for, when it only steps its parameter by one.
 */
const stepOfArrow = (arrow: ESTree.ArrowFunctionExpression): Option.Option<Step> => {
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
 * Whether an arrow function is the last argument of `MutableRef.update`, whose step `MutableRef.increment` and
 * `MutableRef.decrement` stand for.
 */
const isMutableRefUpdateStep = (references: References, arrow: ESTree.ArrowFunctionExpression): boolean => {
  return pipe(
    Option.liftPredicate(arrow.parent, isNodeOfType('CallExpression')),
    Option.exists(({ arguments: args, callee }) => {
      return Option.contains(Array.last(args), arrow) && isReferenceTo(references, callee, MUTABLE_REF_UPDATE);
    }),
  );
};

/**
 * The function an arrow function is replaced by: the step of `Number` or `BigInt`, or of `MutableRef` where the arrow is
 * the step of `MutableRef.update`, so that `studio/prefer-mutable-ref-step` has nothing left to report.
 */
const replacementOf = (references: References, arrow: ESTree.ArrowFunctionExpression): Option.Option<string> => {
  return Option.map(stepOfArrow(arrow), ({ direction, module }) => {
    const owner = module === 'Number' && isMutableRefUpdateStep(references, arrow) ? 'MutableRef' : module;

    return `${owner}.${direction}`;
  });
};

/**
 * Requires `Number.increment` and `Number.decrement` where a number is stepped by one, not an arrow function that only
 * returns its parameter plus one (`(count) => count + 1`, `(count) => 1 + count`) or minus one (`(count) => count - 1`),
 * which restate them; `BigInt.increment` and `BigInt.decrement` for `1n`, and `MutableRef.increment` and
 * `MutableRef.decrement` for the step of `MutableRef.update`. The rule has no type information: it also reports a
 * string concatenation (`(s) => s + 1`), and on a branded or literal-typed number the replacement returns a plain
 * `number`; disable such a case with a reason.
 */
export const preferNumberStep = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      ArrowFunctionExpression: (node) => {
        const replacement = replacementOf(references, node);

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
