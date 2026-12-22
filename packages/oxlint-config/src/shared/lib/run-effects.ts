import { Array, Function, Match, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { writtenValue } from './called-definition.ts';
import { childNodes } from './child-nodes.ts';
import { isRuntimeFunction } from './node-types.ts';
import { pipeCall } from './pipe-calls.ts';
import { isReferenceTo, referencePath, type References } from './references.ts';
import { returnedExpressions } from './result-functions.ts';
import { resolveVariable } from './scope.ts';

/**
 * The functions of `Effect` that run another effect after one: the one they are given, or the one a function they are
 * given returns.
 */
const SEQUENCING = ['Effect.andThen', 'Effect.flatMap', 'Effect.tap'];

/**
 * How many expressions deep an effect is followed, which ends a constant that names itself.
 */
const DEPTH_LIMIT = 10;

/**
 * What a generator yields to with `yield*`, leaving the functions nested in it out.
 */
const yieldedIn = (references: References, node: ESTree.Node): readonly ESTree.Node[] => {
  return Array.flatMap(childNodes(node, references.sourceCode.visitorKeys), (child) => {
    if (isRuntimeFunction(child)) {
      return [];
    }

    const deeper = yieldedIn(references, child);

    if (child.type !== 'YieldExpression' || !child.delegate) {
      return deeper;
    }

    return [...Option.toArray(Option.fromNullishOr(child.argument)), ...deeper];
  });
};

/**
 * What an `Effect.gen` yields to, given the call.
 */
const yieldedByGen = (references: References, { arguments: args }: ESTree.CallExpression): readonly ESTree.Node[] => {
  return pipe(
    args,
    Array.flatMap((generator) => {
      return childNodes(generator, references.sourceCode.visitorKeys);
    }),
    Array.flatMap((part) => {
      return yieldedIn(references, part);
    }),
  );
};

/**
 * The effects that a call of a sequencing function runs, of the arguments it is given; none for any other node.
 */
const sequencedBy = (references: References, node: ESTree.Node): readonly ESTree.Node[] => {
  if (node.type !== 'CallExpression' || !isReferenceTo(references, node.callee, SEQUENCING)) {
    return [];
  }

  return Array.flatMap(node.arguments, (argument) => {
    const given = writtenValue(references.sourceCode, argument);

    if (isRuntimeFunction(given)) {
      return returnedExpressions(references.sourceCode, given);
    }

    return [given];
  });
};

/**
 * The effects that a call runs, one level down: the value of a pipe and what its steps run after it, what an
 * `Effect.gen` yields to, and what a sequencing function is given.
 */
const partsOfCall = (references: References, call: ESTree.CallExpression): readonly ESTree.Node[] => {
  const piped = pipeCall(references, call);

  if (Option.isSome(piped)) {
    return [
      piped.value.value,
      ...Array.flatMap(piped.value.steps, (step) => {
        return sequencedBy(references, step);
      }),
    ];
  }

  if (isReferenceTo(references, call.callee, ['Effect.gen'])) {
    return yieldedByGen(references, call);
  }

  return sequencedBy(references, call);
};

/**
 * The effects an effect is made of, one level down: both branches of a conditional, and what a call runs
 * ({@link partsOfCall}). None for an effect of its own, such as a call of a constructor.
 */
const partsOf = (references: References, effect: ESTree.Node): readonly ESTree.Node[] => {
  return Match.value(effect).pipe(
    Match.withReturnType<readonly ESTree.Node[]>(),
    Match.discriminator('type')('ConditionalExpression', ({ alternate, consequent }) => {
      return [consequent, alternate];
    }),
    Match.discriminator('type')('LogicalExpression', ({ left, right }) => {
      return [left, right];
    }),
    Match.discriminator('type')('CallExpression', (call) => {
      return partsOfCall(references, call);
    }),
    Match.orElse(Array.empty<ESTree.Node>),
  );
};

/**
 * The effects an expression runs when it is run itself, each written out as far as the file shows it ({@link partsOf},
 * at every depth). A constructor of an effect is given alone, not the value it is built from.
 */
export const effectsRunBy = (references: References, expression: ESTree.Node, depth = 0): readonly ESTree.Node[] => {
  const effect = writtenValue(references.sourceCode, expression);
  const parts = depth > DEPTH_LIMIT ? [] : partsOf(references, effect);

  if (Array.isReadonlyArrayEmpty(parts)) {
    return [effect];
  }

  return Array.flatMap(parts, (part) => {
    return effectsRunBy(references, part, depth + 1);
  });
};

/**
 * Whether the file does not show what an effect does: it is a parameter, as the error a handler is given, or a call of
 * a function that is a parameter or that the file imports from a module other than `effect`.
 */
export const isUnseenEffect = (references: References, effect: ESTree.Node): boolean => {
  return Match.value(effect).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      if (Option.isSome(referencePath(references, identifier))) {
        return false;
      }

      return pipe(
        resolveVariable(references.sourceCode, identifier),
        Option.exists(({ defs }) => {
          return Array.some(defs, ({ type }) => {
            return type === 'Parameter' || type === 'ImportBinding';
          });
        }),
      );
    }),
    Match.discriminator('type')('CallExpression', ({ callee }) => {
      return isUnseenEffect(references, callee);
    }),
    Match.discriminator('type')('MemberExpression', ({ object }) => {
      return isUnseenEffect(references, object);
    }),
    Match.orElse(Function.constFalse),
  );
};
