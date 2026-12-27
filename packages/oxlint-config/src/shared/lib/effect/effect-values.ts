import { Array, Function, HashMap, HashSet, Match, Option, pipe, String } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { calledDefinition, writtenValue } from '../called-definition.ts';
import { isMemberNamed } from '../member-name.ts';
import { containsNode, isNodeOfType, isRuntimeFunction } from '../node-types.ts';
import { isReferenceStartingWith, isReferenceTo, referencePath, type References } from '../references.ts';
import { returnedExpressions } from '../returned-expressions.ts';
import { unwrapSyntax } from '../typed-wrappers.ts';
import { DUAL_THRESHOLDS, UNARY_STEPS } from './effect-helpers.ts';
import { fileSystemCallee } from './file-system-calls.ts';
import { pipeCall, pipedSteps } from './pipe-calls.ts';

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
 * A function of `Effect` that runs the effect it is given.
 */
const RUNS_EFFECT = /^Effect\.run(?:Callback|Fork|Promise|PromiseExit|Sync|SyncExit)$/u;

/**
 * Whether a function of `Effect` takes an effect as its first argument when it is called with a number of them: a run,
 * a function of one effect (`Effect.exit(effect)`), or the data-first form of a dual (`Effect.map(effect, f)`).
 */
const startsWithEffect = (path: string, passed: number): boolean => {
  if (RUNS_EFFECT.test(path)) {
    return true;
  }

  if (!pipe(path, String.startsWith('Effect.'))) {
    return false;
  }

  if (passed === 1) {
    return HashSet.has(UNARY_STEPS, path);
  }

  return Option.exists(HashMap.get(DUAL_THRESHOLDS, path), (threshold) => {
    return passed >= threshold;
  });
};

/**
 * The functions of `Effect` that make an effect of any value, a function included.
 */
const LIFTS = ['Effect.die', 'Effect.fail', 'Effect.succeed', 'Effect.succeedSome'];

/**
 * Whether a step of a pipe is a function of `Effect` that takes an effect, or a call of one: `Effect.runPromise`,
 * `Effect.map(f)`.
 */
const isEffectStep = (references: References, step: ESTree.Node): boolean => {
  const node = unwrapSyntax(step);

  if (node.type !== 'CallExpression') {
    return isReferenceStartingWith(references, node, 'Effect.') && !isReferenceTo(references, node, LIFTS);
  }

  return isReferenceStartingWith(references, node.callee, 'Effect.');
};

/**
 * Whether a call is used as an effect: it is yielded, its own `pipe` is called, `pipe` hands it to a step of `Effect`,
 * or it is the effect a function of `Effect` is given ({@link startsWithEffect}). A call that gives a function is none
 * of these: `pipe` may hand one on to a function the file does not show.
 */
export const isUsedAsEffect = (references: References, call: ESTree.CallExpression): boolean => {
  const { parent } = call;

  return Match.value(parent).pipe(
    Match.discriminator('type')('YieldExpression', ({ delegate }) => {
      return delegate;
    }),
    Match.discriminator('type')('MemberExpression', (member) => {
      return member.object === call && isMemberNamed(member, 'pipe');
    }),
    Match.discriminator('type')('CallExpression', (outer) => {
      const step = Option.flatMap(pipeCall(references, outer), ({ steps, value }) => {
        return Option.filter(Array.head(steps), () => {
          return value === call;
        });
      });

      if (Option.isSome(step)) {
        return isEffectStep(references, step.value);
      }

      return (
        containsNode(Array.head(outer.arguments), call) &&
        Option.exists(referencePath(references, outer.callee), (path) => {
          return startsWithEffect(path, outer.arguments.length);
        })
      );
    }),
    Match.orElse(Function.constFalse),
  );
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
  const definition = writtenValue(references.sourceCode, fn);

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
