import { Array, Boolean, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { isDiscarded } from './discarded-values.ts';
import { returnedExpression } from './file-system-calls.ts';
import { isFileSystemEffect } from './file-system-reach.ts';
import { isRuntimeFunction } from './node-types.ts';
import { isReferenceTo, type References } from './references.ts';
import { FAILURE_KEEPING_STEPS, FAILURE_PASSING_STEPS, isInspectingStep, isLoggingTap } from './swallowing-steps.ts';
import { unwrapSyntax } from './typed-wrappers.ts';

/**
 * The steps that run another effect after the one they are applied to, so its failure joins the failure of the pipe:
 * `Effect.andThen(fileSystem.remove(path))`, `Effect.flatMap(() => fileSystem.remove(path))`.
 */
const SEQUENCING_STEPS = ['Effect.andThen', 'Effect.flatMap', 'Effect.tap', 'Effect.zip', 'Effect.zipWith'];

/**
 * The arguments of a call of a sequencing step that run as effects (or as functions that return one); none for any
 * other node. `Effect.zipWith(that, f)` runs only `that`: its combining function takes the two values and is no effect,
 * so it is argument 0 of the data-last form and argument 1 of the data-first one (`dataFirst`).
 */
const sequencedArguments = (references: References, node: ESTree.Node, dataFirst: boolean): readonly ESTree.Node[] => {
  const call = unwrapSyntax(node);

  if (call.type !== 'CallExpression' || !isReferenceTo(references, call.callee, SEQUENCING_STEPS)) {
    return [];
  }

  if (isReferenceTo(references, call.callee, ['Effect.zipWith'])) {
    return Array.take(Array.drop(call.arguments, dataFirst ? 1 : 0), 1);
  }

  return call.arguments;
};

/**
 * The effects whose failure a data-first call of a failure-keeping step keeps: the effect it wraps, and for a sequencing
 * step the effects it runs too; none for any other node and for a `tapError` that logs.
 */
const keptEffects = (references: References, effect: ESTree.Node): readonly ESTree.Node[] => {
  if (effect.type !== 'CallExpression' || !isReferenceTo(references, effect.callee, [...FAILURE_KEEPING_STEPS, ...FAILURE_PASSING_STEPS])) {
    return [];
  }

  if (isLoggingTap(references, effect, 1)) {
    return [];
  }

  return Array.appendAll(Array.take(effect.arguments, 1), sequencedArguments(references, effect, true));
};

/**
 * Whether an effect keeps the failure of a file system call, so a swallow of it drops a `PlatformError`: it is such a call
 * (or a call of a function of the module that reaches one), a function that returns one, or a data-first call of a
 * failure-keeping step that wraps one (`Effect.mapError(read, toFailure)`, `Effect.map(read, parse)`, a `tapError` that
 * does not log) or that runs one after another effect (`Effect.andThen(other, fileSystem.remove(path))`,
 * `Effect.zip(other, fileSystem.remove(path))`). A pipe is judged by its caller.
 */
export const keepsFileSystemFailure = (references: References, node: ESTree.Node): boolean => {
  const effect = unwrapSyntax(node);

  if (isRuntimeFunction(effect)) {
    return Option.exists(returnedExpression(effect), (returned) => {
      return keepsFileSystemFailure(references, returned);
    });
  }

  if (isFileSystemEffect(references, effect)) {
    return true;
  }

  return Array.some(keptEffects(references, effect), (kept) => {
    return keepsFileSystemFailure(references, kept);
  });
};

/**
 * Whether a call is `Effect.exit(fileSystem.…(…))` or `Effect.result(…)` whose value is discarded.
 */
export const inspectsAndDiscardsDataFirst = (references: References, call: ESTree.CallExpression): boolean => {
  const onFileSystem = Option.exists(Array.head(call.arguments), (first) => {
    return isFileSystemEffect(references, first);
  });

  return Boolean.every([isInspectingStep(references, call.callee), isDiscarded(references, call), onFileSystem]);
};

/**
 * Whether one of the steps of a pipe runs a file system call after the value
 * (`other.pipe(Effect.andThen(fileSystem.remove(path)), …)`).
 */
export const sequencesFileSystem = (references: References, steps: readonly ESTree.Node[]): boolean => {
  return Array.some(steps, (step) => {
    return Array.some(sequencedArguments(references, step, false), (argument) => {
      return keepsFileSystemFailure(references, argument);
    });
  });
};
