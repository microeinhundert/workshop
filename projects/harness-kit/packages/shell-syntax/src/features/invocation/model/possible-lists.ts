import { Array, Option } from 'effect';

import { anyOf } from '#src/features/invocation/model/possible-shells.ts';
import { type Outcome, settled, type Walk } from '#src/features/invocation/model/reading.ts';
import type { Shell } from '#src/features/invocation/model/shell-state.ts';
import type { AndOr, Pipeline } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * The shells of an `&&`/`||` list as far as it ran: where the last pipeline succeeded, where one failed, which a `||`
 * runs in, those an `&&` after the last pipeline leaves as they are, and those an `&&` before it left so.
 */
interface ListState {
  readonly failed: readonly Shell[];
  readonly skipped: readonly Shell[];
  readonly skipping: readonly Shell[];
  readonly succeeded: readonly Shell[];
}

/**
 * The outcome of a pipeline from the given shells as its list sees it: `!` turns success and failure around, so either
 * leaves both.
 */
const listed = (pipeline: Pipeline, shells: readonly Shell[], walk: Walk): Outcome => {
  const outcome = walk.walkPipeline(pipeline, shells, walk);

  if (!pipeline.negated) {
    return outcome;
  }

  return settled(anyOf(walk, outcome.succeeded, outcome.failed));
};

/**
 * The shells of a list after a pipeline that runs where the list succeeded so far: its first, or one after `&&`.
 */
const afterSuccess = (state: ListState, pipeline: Pipeline, walk: Walk): ListState => {
  const { failed, skipping, succeeded } = listed(pipeline, state.succeeded, walk);

  return {
    failed: anyOf(walk, state.failed, failed),
    skipped: anyOf(walk, state.skipped, state.skipping),
    skipping,
    succeeded,
  };
};

/**
 * The shells of a list after a pipeline that runs where the list failed: one after `||`.
 */
const afterFailure = (state: ListState, pipeline: Pipeline, walk: Walk): ListState => {
  const { failed, skipping, succeeded } = listed(pipeline, state.failed, walk);

  return {
    failed,
    skipped: [],
    skipping,
    succeeded: anyOf(walk, state.succeeded, succeeded),
  };
};

/**
 * The shells after an `&&`/`||` list: a pipeline after `&&` runs where the list succeeded so far, one after `||` where
 * it failed, and the shells that skip it stay as they were. A move (`cd /srv`) is taken to succeed, as a line that only
 * passes through a folder means it to, but for the `||` that catches its failure.
 */
export const afterPossibleList = ({ operators, pipelines }: AndOr, shells: readonly Shell[], walk: Walk): Outcome => {
  const start: ListState = {
    failed: [],
    skipped: [],
    skipping: [],
    succeeded: shells,
  };

  const { failed, skipped, skipping, succeeded } = Array.reduce(pipelines, start, (state: ListState, pipeline, index) => {
    if (index > 0 && Option.contains(Array.get(operators, index - 1), '||')) {
      return afterFailure(state, pipeline, walk);
    }

    return afterSuccess(state, pipeline, walk);
  });

  return {
    after: anyOf(walk, succeeded, skipped),
    failed,
    skipping,
    succeeded,
  };
};
