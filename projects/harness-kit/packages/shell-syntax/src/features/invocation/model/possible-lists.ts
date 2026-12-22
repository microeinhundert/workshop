import { Array, Option } from 'effect';

import { anyOf } from '#src/features/invocation/model/possible-shells.ts';
import { type Outcome, type PipelineWalker, settled } from '#src/features/invocation/model/reading.ts';
import type { Shell } from '#src/features/invocation/model/shell-state.ts';
import type { AndOr, Pipeline } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * The shells of an `&&`/`||` list as far as it ran: where the last pipeline succeeded, where one failed, which a `||`
 * runs in, those the last pipeline failed in though it changed nothing, which an `&&` after it leaves as they are, and
 * those an `&&` before it left so.
 */
interface ListState {
  readonly failed: readonly Shell[];
  readonly skipped: readonly Shell[];
  readonly succeeded: readonly Shell[];
  readonly unchanged: readonly Shell[];
}

/**
 * The outcome of a pipeline as its list sees it: `!` turns success and failure around, so either leaves both.
 */
const signed = ({ negated }: Pipeline, outcome: Outcome): Outcome => {
  if (!negated) {
    return outcome;
  }

  return settled(anyOf(outcome.succeeded, outcome.failed));
};

/**
 * The shells of a list after a pipeline that ran where the list succeeded so far: its first, or one after `&&`.
 */
const afterSuccess = (state: ListState, outcome: Outcome): ListState => {
  return {
    failed: anyOf(state.failed, outcome.failed),
    skipped: anyOf(state.skipped, state.unchanged),
    succeeded: outcome.succeeded,
    unchanged: Array.intersection(outcome.failed, outcome.succeeded),
  };
};

/**
 * The shells of a list after a pipeline that ran where the list failed: one after `||`.
 */
const afterFailure = (state: ListState, outcome: Outcome): ListState => {
  return {
    failed: outcome.failed,
    skipped: [],
    succeeded: anyOf(state.succeeded, outcome.succeeded),
    unchanged: Array.intersection(outcome.failed, outcome.succeeded),
  };
};

/**
 * The shells after an `&&`/`||` list: a pipeline after `&&` runs where the list succeeded so far, one after `||` where
 * it failed, and the shells that skip it stay as they were. A move (`cd /srv`) is taken to succeed, as a line that only
 * passes through a folder means it to, but for the `||` that catches its failure.
 */
export const afterPossibleList = ({ operators, pipelines }: AndOr, shells: readonly Shell[], walkPipeline: PipelineWalker): Outcome => {
  const start: ListState = {
    failed: [],
    skipped: [],
    succeeded: shells,
    unchanged: [],
  };

  const { failed, skipped, succeeded } = Array.reduce(pipelines, start, (state: ListState, pipeline, index) => {
    if (index > 0 && Option.contains(Array.get(operators, index - 1), '||')) {
      return afterFailure(state, signed(pipeline, walkPipeline(pipeline, state.failed)));
    }

    return afterSuccess(state, signed(pipeline, walkPipeline(pipeline, state.succeeded)));
  });

  return {
    after: anyOf(succeeded, skipped),
    failed,
    succeeded,
  };
};
