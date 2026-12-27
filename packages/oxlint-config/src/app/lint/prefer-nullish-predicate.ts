import { Array, Match, Option, pipe, Predicate, Record } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

import { type PipeCall, pipeCall } from '../../shared/lib/effect/pipe-calls.ts';
import { containsNode, isNodeOfType } from '../../shared/lib/node-types.ts';
import { isReferenceTo, packageAndGlobalReferences, referencePath, type References } from '../../shared/lib/references.ts';
import { returnedExpression } from '../../shared/lib/returned-expressions.ts';
import { booleanSoleParameter } from '../../shared/lib/sole-parameters.ts';
import { unwrapParentheses } from '../../shared/lib/typed-wrappers.ts';

/**
 * The guard of `Predicate` that does what a test of an `Option` made of a value does, by the test and the constructor
 * (`Option.isSome` of `Option.fromNullishOr` is `Predicate.isNotNullish`).
 */
const GUARDS: {
  readonly [key: string]: string;
} = {
  'Option.isNone Option.fromNullishOr': 'Predicate.isNullish',
  'Option.isNone Option.fromNullOr': 'Predicate.isNull',
  'Option.isNone Option.fromUndefinedOr': 'Predicate.isUndefined',
  'Option.isSome Option.fromNullishOr': 'Predicate.isNotNullish',
  'Option.isSome Option.fromNullOr': 'Predicate.isNotNull',
  'Option.isSome Option.fromUndefinedOr': 'Predicate.isNotUndefined',
};

/**
 * The paths of Effect's `flow` function, as `referencePath` resolves them.
 */
const FLOW_FUNCTIONS: readonly string[] = ['Function.flow', 'flow'];

/**
 * What a reported call is replaced as: the whole call by the guard applied to the value (`call`), the whole call by the
 * bare guard (`bare`), the two steps of a longer `pipe` or `flow` by the guard (`steps`), or the constructor call a
 * pipe starts from, in `pipe(…)` or before `.pipe(…)`, by the guard applied to its argument (`receiver`).
 */
type ReplacementKind = 'bare' | 'call' | 'receiver' | 'steps';

/**
 * The guard a test and a constructor are replaced by, how, and the value they test when the call tests one value and
 * nothing else: the argument of the constructor, or the value of a `pipe` of two steps.
 */
interface Replacement {
  readonly guard: string;
  readonly kind: ReplacementKind;
  readonly subject: Option.Option<ESTree.Node>;
}

/**
 * How many steps the guard replaces, the kind when the steps are as many, and the kind when there are more.
 */
interface KindRule {
  readonly count: number;
  readonly longer: ReplacementKind;
  readonly whole: ReplacementKind;
}

/**
 * The kind of a replacement that covers the whole call when the steps are as many as the guard replaces.
 */
const kindFor = (steps: readonly ESTree.Node[], { count, longer, whole }: KindRule): ReplacementKind => {
  if (!Predicate.isTupleOf(steps, count)) {
    return longer;
  }

  return whole;
};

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
      return Option.map(guardFor(test, constructor), (guard): Replacement => {
        return {
          guard,
          kind: 'call',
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
        kind: kindFor(steps, {
          count: 1,
          longer: 'receiver',
          whole: 'call',
        }),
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
      kind: kindFor(steps, {
        count: 2,
        longer: 'steps',
        whole: 'call',
      }),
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
 * The replacement of a `flow` of a constructor followed by a test:
 * `Function.flow(Option.fromNullishOr, Option.isSome)`.
 */
const flowReplacement = (references: References, call: ESTree.CallExpression): Option.Option<Replacement> => {
  return pipe(
    Option.liftPredicate(call, ({ callee }) => {
      return isReferenceTo(references, callee, FLOW_FUNCTIONS);
    }),
    Option.flatMap(({ arguments: steps }) => {
      return Option.map(guardOfPair(references, steps), (guard) => {
        return {
          guard,
          kind: kindFor(steps, {
            count: 2,
            longer: 'steps',
            whole: 'bare',
          }),
          subject: Option.none<ESTree.Node>(),
        };
      });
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
 * The arrow function a call is the whole result of: the one whose expression body it is, or whose block holds only
 * `return` of it.
 */
const enclosingArrow = (call: ESTree.CallExpression): Option.Option<ESTree.ArrowFunctionExpression> => {
  return Match.value(call.parent).pipe(
    Match.withReturnType<Option.Option<ESTree.ArrowFunctionExpression>>(),
    Match.discriminator('type')('ArrowFunctionExpression', (arrow) => {
      return Option.some(arrow);
    }),
    Match.discriminator('type')('ReturnStatement', ({ parent }) => {
      return pipe(
        Option.liftPredicate(parent, isNodeOfType('BlockStatement')),
        Option.flatMap(({ parent: owner }) => {
          return Option.liftPredicate(owner, isNodeOfType('ArrowFunctionExpression'));
        }),
      );
    }),
    Match.orElse(Option.none<ESTree.ArrowFunctionExpression>),
  );
};

/**
 * Whether a call is the whole body of an arrow function of one parameter, and tests that parameter, so that the guard
 * itself stands for the arrow (`(x) => Option.isSome(Option.fromNullishOr(x))` is `Predicate.isNotNullish`).
 */
const isWholeArrow = (call: ESTree.CallExpression, subject: Option.Option<ESTree.Node>): boolean => {
  return pipe(
    enclosingArrow(call),
    Option.filter((arrow) => {
      return containsNode(returnedExpression(arrow), call);
    }),
    Option.flatMap(booleanSoleParameter),
    Option.exists((name) => {
      return Option.exists(subject, (value) => {
        return value.type === 'Identifier' && value.name === name;
      });
    }),
  );
};

/**
 * The kind of a replacement, `bare` where the call is the whole of an arrow function that tests its parameter.
 */
const wholeArrowKind = (call: ESTree.CallExpression, { kind, subject }: Replacement): ReplacementKind => {
  if (kind === 'call' && isWholeArrow(call, subject)) {
    return 'bare';
  }

  return kind;
};

/**
 * The messages of the replacement kinds.
 */
const MESSAGE_IDS: {
  readonly [kind in ReplacementKind]: string;
} = {
  bare: 'preferBareGuard',
  call: 'preferGuard',
  receiver: 'preferGuardOnReceiver',
  steps: 'preferGuardSteps',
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
            messageId: MESSAGE_IDS[wholeArrowKind(node, replacement.value)],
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
      preferGuardOnReceiver: 'Apply `{{guard}}` to the value and pipe the rest, as `pipe(value, {{guard}}, …)`, instead of testing an `Option` made of it.',
      preferGuardSteps: 'Replace the `Option` constructor and test steps with `{{guard}}`.',
    },
    type: 'suggestion',
  },
});
