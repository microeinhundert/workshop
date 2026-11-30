import { Array, Match, Option, pipe, Predicate, Record } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { containsNode, expressionBody, isNodeOfType } from '../../shared/lib/node-types.ts';
import { packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { unwrapParentheses } from '../../shared/lib/typed-wrappers.ts';

/**
 * The step of one an arrow function restates: the module that has it and whether it adds or subtracts.
 */
interface Step {
  readonly direction: 'decrement' | 'increment';
  readonly module: 'BigInt' | 'Number';
}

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
 * A `MutableRef` call that takes a step as its last argument, and the call that does the step: the step of
 * `MutableRef.update`, `updateAndGet` or `getAndUpdate`.
 */
interface RefStep {
  readonly call: ESTree.CallExpression;
  readonly method: string;
  readonly replacement: string;
}

/**
 * The `MutableRef` call that does a step, by the call that takes it and the direction of the step.
 */
const REF_STEPS = {
  'MutableRef.getAndUpdate': {
    decrement: 'MutableRef.getAndDecrement',
    increment: 'MutableRef.getAndIncrement',
  },
  'MutableRef.update': {
    decrement: 'MutableRef.decrement',
    increment: 'MutableRef.increment',
  },
  'MutableRef.updateAndGet': {
    decrement: 'MutableRef.decrementAndGet',
    increment: 'MutableRef.incrementAndGet',
  },
} satisfies {
  readonly [method: string]: {
    readonly [direction in Step['direction']]: string;
  };
};

/**
 * The `MutableRef` call an arrow function of a number step is the last argument of, which the whole call is replaced
 * by.
 */
const refStepOf = (references: References, arrow: ESTree.ArrowFunctionExpression, { direction, module }: Step): Option.Option<RefStep> => {
  return pipe(
    Option.liftPredicate(arrow.parent, isNodeOfType('CallExpression')),
    Option.filter((call) => {
      return module === 'Number' && containsNode(Array.last(call.arguments), arrow);
    }),
    Option.flatMap((call) => {
      return Option.flatMap(referencePath(references, call.callee), (method) => {
        return Option.map(Record.get<string, (typeof REF_STEPS)[keyof typeof REF_STEPS]>(REF_STEPS, method), (names) => {
          return {
            call,
            method,
            replacement: names[direction],
          };
        });
      });
    }),
  );
};

/**
 * Requires `Number.increment` and `Number.decrement` where a number is stepped by one, not an arrow function that only
 * returns its parameter plus one (`(count) => count + 1`, `(count) => 1 + count`) or minus one (`(count) => count - 1`),
 * which restate them; `BigInt.increment` and `BigInt.decrement` for `1n`. Where the arrow is the step of
 * `MutableRef.update`, `updateAndGet` or `getAndUpdate`, the whole call is reported, to be replaced by the primitive of
 * `MutableRef` that takes the ref (`MutableRef.increment(ref)`, `incrementAndGet`, `getAndIncrement`, or the bare
 * function in a pipeline). The rule has no type information: it also reports a string concatenation (`(s) => s + 1`);
 * disable such a case with a reason.
 */
export const preferNumberStep = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      ArrowFunctionExpression: (node) => {
        const step = stepOfArrow(node);

        if (Option.isNone(step)) {
          return;
        }

        const refStep = refStepOf(references, node, step.value);

        if (Option.isSome(refStep)) {
          context.report({
            data: {
              method: refStep.value.method,
              replacement: refStep.value.replacement,
            },
            messageId: Predicate.isTupleOf(refStep.value.call.arguments, 1) ? 'preferPipedCallStep' : 'preferCallStep',
            node: refStep.value.call,
          });

          return;
        }

        context.report({
          data: {
            replacement: `${step.value.module}.${step.value.direction}`,
          },
          messageId: 'preferStep',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require Number.increment and Number.decrement over an arrow function that adds or subtracts one.',
    },
    messages: {
      preferCallStep: 'Replace the whole `{{method}}` call with `{{replacement}}(ref)`, which takes the ref.',
      preferPipedCallStep: 'Replace the whole `{{method}}` call with the bare `{{replacement}}`, which takes the ref as the pipeline passes it.',
      preferStep: 'Use `{{replacement}}` from `effect` instead of an arrow function that only steps its parameter by one; this form is reported even where the Effect UI docs show it, such as `(n) => n + 1` in the `$.evolve` example.',
    },
    type: 'suggestion',
  },
});
