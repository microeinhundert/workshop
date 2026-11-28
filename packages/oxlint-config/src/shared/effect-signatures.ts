import { Array, Number, Option, pipe, Record, Tuple } from 'effect';

import { proofOfName } from './effect-dual-call.ts';
import type { DualProof } from './effect-dual-predicate.ts';
import { isUnary, type Overload, overloadsOfName, requiredCount, signatureThreshold } from './effect-overloads.ts';
import { hasPlainDataLast } from './effect-plain-types.ts';
import { type ModuleFile, type Resolve, scopeOf } from './effect-source-scope.ts';

/**
 * What a helper's overloads and `dual` predicate make it.
 */
export interface Classification {
  /**
   * Whether a call of this helper with a `pipe` as its first argument is data-first: its `dual` is told by the first
   * argument (`isX(args[0])`) and the data-last form never takes a `pipe` there.
   */
  readonly firstArgument: boolean;
  /**
   * The index of the argument that is a function when the call is data-first (`typeof args[1] === "function"`).
   */
  readonly functionAt: Option.Option<number>;
  /**
   * The fewest arguments that prove a call data-first: more than the widest data-last overload takes, or as many as the
   * `dual` asks for.
   */
  readonly threshold: Option.Option<number>;
  /**
   * Whether the one required argument of the helper is its data, so the bare helper is a `pipe` step.
   */
  readonly unary: boolean;
}

/**
 * The helpers whose data-first form takes the data first (a value that is not a tag, a span name, a scope, a number or an
 * options object) and whose data-last form takes nothing but one of those first, so a `pipe` as the first argument is the
 * data. Their declarations are a conditional signature (`forkChild`), take type parameters constrained by types the
 * syntax cannot resolve (`catchTag`), or decide by `typeof arguments[0]` instead of `dual` (`withSpan`), so they are
 * reviewed by hand; the other helpers whose `dual` predicate is `isX(args[0])` are classified from their data-last overloads.
 */
const REVIEWED_FIRST_ARGUMENTS: readonly string[] = ['Effect.catchTag', 'Effect.forkChild', 'Effect.forkDetach', 'Effect.forkIn', 'Effect.forkScoped', 'Effect.fromOption', 'Effect.replicateEffect', 'Effect.withSpan'];

/**
 * Whether a helper whose first argument is its data takes one argument at most besides it, so that the data alone is a
 * call: the data-last forms need a second argument, the data-first form needs none.
 */
const takesDataAlone = (overloads: readonly Overload[]): boolean => {
  return Array.every(overloads, (overload) => {
    return requiredCount(overload) <= 1;
  });
};

/**
 * What the overloads and the proof of one helper make it.
 */
const classify = (overloads: readonly Overload[], proof: DualProof, name: string): Classification => {
  const firstArgument = Array.contains(REVIEWED_FIRST_ARGUMENTS, name) || (proof.firstArgument && hasPlainDataLast(overloads));

  return {
    firstArgument,
    functionAt: proof.functionAt,
    threshold: pipe([signatureThreshold(overloads), proof.count], Array.getSomes, Number.ReducerMin.combineAll, Option.liftPredicate(Number.isLessThan(Infinity))),
    unary: isUnary(overloads) || (firstArgument && takesDataAlone(overloads)),
  };
};

/**
 * The classification of every helper a module exports, by exported name (`export { catch_ as catch }` is `catch`).
 */
export const helpersOf = (module: string, file: ModuleFile, resolve: Resolve): Record.ReadonlyRecord<string, Classification> => {
  const scope = scopeOf(file);

  return Record.mapEntries(scope.exports, (local, exported) => {
    return Tuple.make(exported, classify(overloadsOfName(scope, local, resolve), proofOfName(scope, local, resolve), `${module}.${exported}`));
  });
};
