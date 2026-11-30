import { Array, Option, pipe, Predicate, Record } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { isNodeOfType } from '../../shared/lib/node-types.ts';
import { type PipeCall, pipeCall } from '../../shared/lib/pipe-calls.ts';
import { isReferenceTo, packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { unwrapParentheses } from '../../shared/lib/typed-wrappers.ts';

/**
 * The guard of `Predicate` that does what a test of an `Option` made of a value does, by the test and the constructor
 * (`Option.isSome` of `Option.fromNullishOr` is `Predicate.isNotNullish`).
 */
const GUARDS = {
  'Option.isNone Option.fromNullishOr': 'Predicate.isNullish',
  'Option.isNone Option.fromNullOr': 'Predicate.isNull',
  'Option.isNone Option.fromUndefinedOr': 'Predicate.isUndefined',
  'Option.isSome Option.fromNullishOr': 'Predicate.isNotNullish',
  'Option.isSome Option.fromNullOr': 'Predicate.isNotNull',
  'Option.isSome Option.fromUndefinedOr': 'Predicate.isNotUndefined',
} satisfies {
  readonly [key: string]: string;
};

/**
 * The paths of Effect's `flow` function, as `referencePath` resolves them.
 */
const FLOW_FUNCTIONS: readonly string[] = ['Function.flow', 'flow'];

/**
 * The guard a test and a constructor are replaced by, and the value they test when the call tests one value and nothing
 * else: the argument of the constructor, or the value of a `pipe` of two steps.
 */
interface Replacement {
  readonly guard: string;
  readonly subject: Option.Option<ESTree.Node>;
}

/**
 * A call of one argument: the argument and the path of the function it calls.
 */
interface UnaryCall {
  readonly argument: ESTree.Argument;
  readonly path: string;
}

/**
 * The guard a test replaces a constructor with, by the paths of the two functions.
 */
const guardFor = (test: string, constructor: string): Option.Option<string> => {
  return Record.get<string, string>(GUARDS, `${test} ${constructor}`);
};

/**
 * The argument and the function path of a call of one argument; none for any other node.
 */
const unaryCall = (references: References, node: ESTree.Node): Option.Option<UnaryCall> => {
  return pipe(
    Option.liftPredicate(unwrapParentheses(node), isNodeOfType('CallExpression')),
    Option.flatMap(({ arguments: args, callee }) => {
      return pipe(
        Option.liftPredicate(args, Predicate.isTupleOf(1)),
        Option.flatMap(([argument]) => {
          return Option.map(referencePath(references, callee), (path) => {
            return {
              argument,
              path,
            };
          });
        }),
      );
    }),
  );
};

/**
 * The guard of a test passed as a function (`Option.isSome`) for the constructor at a path.
 */
const guardOfTest = (references: References, constructorPath: string, test: ESTree.Node): Option.Option<string> => {
  return Option.flatMap(referencePath(references, test), (testPath) => {
    return guardFor(testPath, constructorPath);
  });
};

/**
 * The guard of a constructor followed by a test, both passed as functions (`Option.fromNullishOr`, `Option.isSome`).
 */
const guardOfSteps = (references: References, constructor: ESTree.Node, test: ESTree.Node): Option.Option<string> => {
  return Option.flatMap(referencePath(references, constructor), (constructorPath) => {
    return guardOfTest(references, constructorPath, test);
  });
};

/**
 * The guard of the first pair of consecutive steps that is a constructor followed by a test.
 */
const guardOfPair = (references: References, steps: readonly ESTree.Node[]): Option.Option<string> => {
  return Array.findFirst(Array.zip(steps, Array.drop(steps, 1)), ([constructor, test]) => {
    return guardOfSteps(references, constructor, test);
  });
};

/**
 * The replacement of a test called on a constructor call: `Option.isSome(Option.fromNullishOr(x))`.
 */
const nestedReplacement = (references: References, call: ESTree.CallExpression): Option.Option<Replacement> => {
  return Option.flatMap(unaryCall(references, call), ({ argument: inner, path: test }) => {
    return Option.flatMap(unaryCall(references, inner), ({ argument, path: constructor }) => {
      return Option.map(guardFor(test, constructor), (guard) => {
        return {
          guard,
          subject: Option.some<ESTree.Node>(argument),
        };
      });
    });
  });
};

/**
 * The replacement of a pipe whose value is a constructor call and whose first step is a test:
 * `Option.fromNullishOr(x).pipe(Option.isSome)`.
 */
const constructorCallReplacement = (references: References, { steps, value }: PipeCall): Option.Option<Replacement> => {
  return Option.flatMap(Option.all([Array.head(steps), unaryCall(references, value)]), ([test, { argument, path }]) => {
    return Option.map(guardOfTest(references, path, test), (guard) => {
      return {
        guard,
        subject: Option.liftPredicate<ESTree.Node>(argument, () => {
          return Predicate.isTupleOf(steps, 1);
        }),
      };
    });
  });
};

/**
 * The replacement of a pipe whose steps hold a constructor followed by a test: `pipe(x, Option.fromNullishOr,
 * Option.isSome)`.
 */
const stepsReplacement = (references: References, { steps, value }: PipeCall): Option.Option<Replacement> => {
  return Option.map(guardOfPair(references, steps), (guard) => {
    return {
      guard,
      subject: Option.liftPredicate(value, () => {
        return Predicate.isTupleOf(steps, 2);
      }),
    };
  });
};

/**
 * The replacement of a pipe that passes a value through a constructor and a test, in either spelling.
 */
const pipedReplacement = (references: References, call: ESTree.CallExpression): Option.Option<Replacement> => {
  return Option.flatMap(pipeCall(references, call), (piped) => {
    return Option.orElse(constructorCallReplacement(references, piped), () => {
      return stepsReplacement(references, piped);
    });
  });
};

/**
 * The replacement of a `flow` of a constructor followed by a test: `Function.flow(Option.fromNullishOr, Option.isSome)`.
 */
const flowReplacement = (references: References, call: ESTree.CallExpression): Option.Option<Replacement> => {
  return pipe(
    Option.liftPredicate(call, ({ callee }) => {
      return isReferenceTo(references, callee, FLOW_FUNCTIONS);
    }),
    Option.flatMap(({ arguments: steps }) => {
      return guardOfPair(references, steps);
    }),
    Option.map((guard) => {
      return {
        guard,
        subject: Option.none<ESTree.Node>(),
      };
    }),
  );
};

/**
 * The replacement of a call that tests an `Option` made of a value, in any of its spellings; none for any other call.
 */
const replacementOf = (references: References, call: ESTree.CallExpression): Option.Option<Replacement> => {
  return pipe(
    nestedReplacement(references, call),
    Option.orElse(() => {
      return pipedReplacement(references, call);
    }),
    Option.orElse(() => {
      return flowReplacement(references, call);
    }),
  );
};

/**
 * Whether a call is the whole body of an arrow function of one parameter, and tests that parameter, so that the guard
 * itself stands for the arrow (`(x) => Option.isSome(Option.fromNullishOr(x))` is `Predicate.isNotNullish`).
 */
const isWholeArrow = (call: ESTree.CallExpression, subject: Option.Option<ESTree.Node>): boolean => {
  const { parent } = call;

  if (parent.type !== 'ArrowFunctionExpression' || parent.body !== call) {
    return false;
  }

  return pipe(
    Option.liftPredicate(parent.params, Predicate.isTupleOf(1)),
    Option.flatMap(([parameter]) => {
      return Option.liftPredicate(parameter, isNodeOfType('Identifier'));
    }),
    Option.exists((parameter) => {
      return Option.exists(subject, (value) => {
        return value.type === 'Identifier' && value.name === parameter.name;
      });
    }),
  );
};

/**
 * Requires the guards of `effect/Predicate` where the presence of a value is tested through an `Option` made of it:
 * `Predicate.isNotNullish(x)` and `Predicate.isNullish(x)`, not `Option.isSome(Option.fromNullishOr(x))` and
 * `Option.isNone(Option.fromNullishOr(x))` (`isNotNull`, `isNull`, `isNotUndefined` and `isUndefined` for
 * `Option.fromNullOr` and `Option.fromUndefinedOr`), which build an `Option` only to read it. The point-free spellings
 * are reported too: `pipe(x, Option.fromNullishOr, Option.isSome)`, `Option.fromNullishOr(x).pipe(Option.isSome)` and
 * `Function.flow(Option.fromNullishOr, Option.isSome)`. An arrow function of one parameter that only does this to its
 * parameter is reported with the bare guard, which is the callback itself.
 */
export const preferNullishPredicate = defineRule({
  create: (context) => {
    const references = packageAndGlobalReferences(context.sourceCode, 'effect');

    return {
      CallExpression: (node) => {
        const replacement = replacementOf(references, node);

        if (Option.isSome(replacement)) {
          context.report({
            data: {
              guard: replacement.value.guard,
            },
            messageId: isWholeArrow(node, replacement.value.subject) ? 'preferBareGuard' : 'preferGuard',
            node,
          });
        }
      },
    };
  },
  meta: {
    docs: {
      description: 'Require the guards of effect/Predicate over Option.isSome or Option.isNone of Option.fromNullishOr, fromNullOr or fromUndefinedOr.',
    },
    messages: {
      preferBareGuard: 'Pass `{{guard}}` itself instead of an arrow function that tests an `Option` made of its parameter.',
      preferGuard: 'Use `{{guard}}(value)` instead of testing an `Option` made of the value.',
    },
    type: 'suggestion',
  },
});
