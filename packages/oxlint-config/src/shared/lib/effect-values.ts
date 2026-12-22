import { Array, Function, Option, pipe } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { calledDefinition, namedDefinition } from './called-definition.ts';
import { fileSystemCallee } from './file-system-calls.ts';
import { isNodeOfType, isRuntimeFunction } from './node-types.ts';
import { pipedSteps } from './pipe-calls.ts';
import { referencePath, type References } from './references.ts';
import { returnedExpressions } from './result-functions.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * A function of `Effect` that gives an effect: all of them but the guard `isEffect`, the runs (`runSync`, `runPromise`,
 * …), which give what the effect does, and the few that give a list or a function. `Effect.isSuccess` and
 * `Effect.isFailure` answer with an effect.
 */
const GIVES_EFFECT = /^Effect\.(?!(?:effectify|isEffect|replicate|requestUnsafe|run[A-Z]\w*|satisfies\w*|TypeId)$)/u;

/**
 * Whether an expression is an effect, or a function that gives one, by its own syntax: a function of `Effect`
 * ({@link GIVES_EFFECT}), a call of one (`Effect.succeed(…)`, `Effect.fn('name')(…)`), a pipe whose last step is one,
 * or a call of the `fileSystem` service.
 */
export const isSurelyEffect = (references: References, expression: ESTree.Node): boolean => {
  const node = unwrapSyntax(expression);

  if (node.type !== 'CallExpression') {
    return Option.exists(referencePath(references, node), (path) => {
      return GIVES_EFFECT.test(path);
    });
  }

  return Option.match(Array.last(pipedSteps(references, node)), {
    onNone: () => {
      return Option.isSome(fileSystemCallee(node)) || isSurelyEffect(references, node.callee);
    },
    onSome: (step) => {
      return isSurelyEffect(references, step);
    },
  });
};

/**
 * Whether a function written out returns an effect: it is a function of `Effect`, or one of its returns is an effect by
 * its own syntax. The call of a generator gives no effect.
 */
const givesEffect = (references: References, definition: ESTree.Node): boolean => {
  if (!isRuntimeFunction(definition)) {
    return isSurelyEffect(references, definition);
  }

  return (
    !definition.generator &&
    Array.some(returnedExpressions(references.sourceCode, definition), (value) => {
      return isSurelyEffect(references, value);
    })
  );
};

/**
 * Whether a function returns an effect, as far as the file shows it: written out or held by a `const`, it returns an
 * effect by its own syntax or by a call of such a function of the file. An imported function, a parameter and a method
 * show nothing.
 */
export const isEffectful = (references: References, fn: ESTree.Node): boolean => {
  const definition = Option.getOrElse(namedDefinition(references.sourceCode, fn), () => {
    return unwrapSyntax(fn);
  });

  if (givesEffect(references, definition)) {
    return true;
  }

  return pipe(
    Option.liftPredicate(definition, isRuntimeFunction),
    Option.map((written) => {
      return returnedExpressions(references.sourceCode, written);
    }),
    Option.getOrElse(Function.constant(Array.empty<ESTree.Node>())),
    Array.filter(isNodeOfType('CallExpression')),
    Array.some((call) => {
      return Option.exists(calledDefinition(references.sourceCode, call), (called) => {
        return givesEffect(references, called);
      });
    }),
  );
};
