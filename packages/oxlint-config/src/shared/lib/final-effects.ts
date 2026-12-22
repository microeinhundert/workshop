import { Array, Function, Option, pipe } from 'effect';
import type { Definition, ESTree } from 'vite-plus/lint/plugins';

import { calledDefinition, writtenValue } from './called-definition.ts';
import { holdsNode } from './child-nodes.ts';
import { alternativesOf } from './held-values.ts';
import { containsNode, isNodeOfType, isRuntimeFunction } from './node-types.ts';
import { readIdentifier } from './outer-scopes.ts';
import { pipeCall } from './pipe-calls.ts';
import { isReferenceStartingWith, isReferenceTo, referencePath, type References } from './references.ts';
import { returnedExpressions } from './result-functions.ts';
import { resolveVariable } from './scope.ts';

/**
 * The functions of `Effect` that go on with another effect after one: the one they are given last, or the one a
 * function given last returns.
 */
const CONTINUING = ['Effect.andThen', 'Effect.flatMap'];

/**
 * The functions of `Effect` that end an effect with a value of their own, or with what a handler makes of its failure.
 */
const VALUE_STEP = /^Effect\.(?:as|asVoid|catch\w*|exit|ignore|ignoreCause|map|match\w*|option|orElseSucceed|result)$/u;

/**
 * How many expressions deep an effect is followed, which ends a constant that names itself.
 */
const DEPTH_LIMIT = 10;

/**
 * How many functions of the file an effect is followed through, which ends one that calls itself.
 */
const HELPER_LIMIT = 4;

/**
 * What an effect ends with: an expression, or a function that a pipe calls with what comes before it.
 */
interface End {
  readonly isCalled: boolean;
  readonly node: ESTree.Node;
}

/**
 * What a handler returns, with the handler.
 */
interface Returned {
  readonly handler: ESTree.Node;
  readonly returned: ESTree.Node;
}

/**
 * An expression as an end.
 */
const endWith = (node: ESTree.Node): End => {
  return {
    isCalled: false,
    node,
  };
};

/**
 * What a {@link CONTINUING} function goes on with, given its arguments: what the function given last returns, or the
 * last argument itself.
 */
const continuation = ({ sourceCode }: References, args: readonly ESTree.Node[]): readonly End[] => {
  return Array.flatMap(Array.takeRight(args, 1), (last) => {
    const given = writtenValue(sourceCode, last);

    if (isRuntimeFunction(given)) {
      return Array.map(returnedExpressions(sourceCode, given), endWith);
    }

    return [endWith(given)];
  });
};

/**
 * The effect a `yield*` runs; none for any other node.
 */
const yieldedEffect = (node: ESTree.Node): Option.Option<ESTree.Node> => {
  return pipe(
    Option.liftPredicate(node, isNodeOfType('YieldExpression')),
    Option.flatMapNullishOr(({ argument }) => {
      return argument;
    }),
  );
};

/**
 * What the generator of an `Effect.gen` yields to as it returns (`return yield* error`), itself or by a constant. What
 * it returns otherwise is a value, and what it yields to before is only on its way.
 */
const yieldedAtReturn = ({ sourceCode }: References, { arguments: args }: ESTree.CallExpression): readonly End[] => {
  return pipe(
    args,
    Array.flatMap((generator) => {
      return returnedExpressions(sourceCode, generator);
    }),
    Array.flatMap((returned) => {
      return alternativesOf(writtenValue(sourceCode, returned));
    }),
    Array.map(yieldedEffect),
    Array.getSomes,
    Array.map(endWith),
  );
};

/**
 * The function a pipe step or a call calls: the callee of a call, or the step itself.
 */
const calleeOf = (step: ESTree.Node): ESTree.Node => {
  if (step.type !== 'CallExpression') {
    return step;
  }

  return step.callee;
};

/**
 * What a pipe ends with after a step, given what it ended with before: what a {@link CONTINUING} function goes on with,
 * nothing after a {@link VALUE_STEP}, what a function that is not of `Effect` makes, and the same as before after any
 * other function of `Effect` (`Effect.withSpan`, `Effect.tap`).
 */
const endsAfter = (references: References, ends: readonly End[], step: ESTree.Node): readonly End[] => {
  const callee = calleeOf(step);

  if (!isReferenceStartingWith(references, callee, 'Effect.')) {
    return [
      {
        isCalled: true,
        node: step,
      },
    ];
  }

  if (step.type === 'CallExpression' && isReferenceTo(references, callee, CONTINUING)) {
    return continuation(references, step.arguments);
  }

  const endsInValue = Option.exists(referencePath(references, callee), (path) => {
    return VALUE_STEP.test(path);
  });

  if (endsInValue) {
    return [];
  }

  return ends;
};

/**
 * What a call ends with, one level down: what its pipe ends with after each step, what an `Effect.gen` yields to as it
 * returns, what a {@link CONTINUING} function goes on with, and the first argument of `Effect.tap`. None for any other
 * node, which is an effect of its own.
 */
const endsOf = (references: References, node: ESTree.Node): Option.Option<readonly End[]> => {
  if (node.type !== 'CallExpression') {
    return Option.none();
  }

  const piped = Option.map(pipeCall(references, node), ({ steps, value }) => {
    const start: readonly End[] = [endWith(value)];

    return Array.reduce(steps, start, (ends, step) => {
      return endsAfter(references, ends, step);
    });
  });

  if (Option.isSome(piped)) {
    return piped;
  }

  if (isReferenceTo(references, node.callee, ['Effect.gen'])) {
    return Option.some(yieldedAtReturn(references, node));
  }

  if (isReferenceTo(references, node.callee, ['Effect.tap'])) {
    return pipe(node.arguments, Array.take(1), Array.map(endWith), Option.some);
  }

  return Option.liftPredicate(continuation(references, node.arguments), () => {
    return isReferenceTo(references, node.callee, CONTINUING);
  });
};

/**
 * What an end ends with itself, as far as the file shows it: each branch of a conditional, and what a call ends with
 * ({@link endsOf}).
 */
const finalEnds = (references: References, end: End, depth = 0): readonly End[] => {
  if (end.isCalled || depth > DEPTH_LIMIT) {
    return [end];
  }

  return Array.flatMap(alternativesOf(writtenValue(references.sourceCode, end.node)), (effect) => {
    const ends = endsOf(references, effect);

    if (Option.isNone(ends)) {
      return [endWith(effect)];
    }

    return Array.flatMap(ends.value, (part) => {
      return finalEnds(references, part, depth + 1);
    });
  });
};

/**
 * The definitions of the binding an expression reads its value from.
 */
const definitionsOf = ({ sourceCode }: References, expression: ESTree.Node): readonly Definition[] => {
  return pipe(
    readIdentifier(expression),
    Option.flatMap((identifier) => {
      return resolveVariable(sourceCode, identifier);
    }),
    Option.match({
      onNone: Array.empty<Definition>,
      onSome: ({ defs }) => {
        return defs;
      },
    }),
  );
};

/**
 * Whether an expression reads a parameter of the given function.
 */
const readsParameterOf = (references: References, fn: ESTree.Node, expression: ESTree.Node): boolean => {
  return Array.some(definitionsOf(references, expression), ({ node, type }) => {
    return type === 'Parameter' && containsNode(Option.some(node), fn);
  });
};

/**
 * Whether the file does not show what an end of a handler does: it is the handler's own parameter, the error, or what a
 * function the file imports from a module other than `effect` makes.
 */
const isUnseen = (references: References, handler: ESTree.Node, { isCalled, node }: End): boolean => {
  const target = calleeOf(node);

  if (readsParameterOf(references, handler, target)) {
    return true;
  }

  if (!isCalled && node.type !== 'CallExpression') {
    return false;
  }

  const isImported = Array.some(definitionsOf(references, target), ({ type }) => {
    return type === 'ImportBinding';
  });

  return isImported && Option.isNone(referencePath(references, target));
};

/**
 * The function of the file an end calls, if it calls one.
 */
const helperOf = ({ sourceCode }: References, { isCalled, node }: End): Option.Option<ESTree.Node> => {
  const called = Option.flatMap(Option.liftPredicate(node, isNodeOfType('CallExpression')), (call) => {
    return calledDefinition(sourceCode, call);
  });

  return Option.orElse(called, () => {
    return Option.filter(Option.liftPredicate(writtenValue(sourceCode, node), isRuntimeFunction), Function.constant(isCalled));
  });
};

/**
 * Whether a handler yields to its own parameter, the error, anywhere in what it returns, which fails there.
 */
const yieldsParameter = (references: References, { handler, returned }: Returned): boolean => {
  return holdsNode(returned, references.sourceCode.visitorKeys, (node) => {
    return Option.exists(yieldedEffect(node), (effect) => {
      return readsParameterOf(references, handler, effect);
    });
  });
};

/**
 * Whether what a handler returns ends with an effect the file does not show, which may fail again: the error it is
 * given, or what an imported function makes ({@link isUnseen}), itself or through a function of the file. An effect the
 * handler only runs on its way, as a report before `Effect.as('')`, is none.
 */
export const endsUnseen = (references: References, judged: Returned, helpers = 0): boolean => {
  if (yieldsParameter(references, judged)) {
    return true;
  }

  return Array.some(finalEnds(references, endWith(judged.returned)), (end) => {
    if (isUnseen(references, judged.handler, end)) {
      return true;
    }

    if (helpers >= HELPER_LIMIT) {
      return false;
    }

    return Option.exists(helperOf(references, end), (helper) => {
      return Array.some(returnedExpressions(references.sourceCode, helper), (returned) => {
        const called: Returned = {
          handler: helper,
          returned,
        };

        return endsUnseen(references, called, helpers + 1);
      });
    });
  });
};
