import { Array, Option, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

import type { Stage, Walk } from '#src/features/invocation/model/reading.ts';
import { emit, noteStage } from '#src/features/invocation/model/walk.ts';
import type { Pipeline } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * How a pipe joins two commands: standard error too for `|&`.
 */
const pipeOptions = (operator: Option.Option<'|&' | '|'>): ChildProcess.PipeOptions => {
  if (Option.contains(operator, '|&')) {
    return {
      from: 'all',
    };
  }

  return {};
};

/**
 * The pipe of a pipeline's stages, joined as its operators join them.
 */
const pipedCommand = (pipeline: Pipeline, stages: readonly [Stage, ...Stage[]]) => {
  const first: ChildProcess.Command = Array.headNonEmpty(stages).command;

  return Array.reduce(Array.drop(stages, 1), first, (left: ChildProcess.Command, stage, index): ChildProcess.Command => {
    return ChildProcess.pipeTo(left, stage.command, pipeOptions(Array.get(pipeline.pipes, index)));
  });
};

/**
 * Emits the stages of a pipeline one by one, each as a command of its own.
 */
export const emitEach = (walk: Walk, pipeline: Pipeline, stages: readonly Stage[]) => {
  Array.forEach(stages, (stage) => {
    noteStage(walk, stage);
    emit(
      walk,
      {
        ...stage,
        values: [stage.values],
      },
      pipeline.span,
    );
  });
};

/**
 * Emits the stages of a pipe: one piped command when every command of the pipeline is one, or one by one otherwise.
 */
export const emitPipe = (walk: Walk, pipeline: Pipeline, stages: readonly Stage[]) => {
  const whole = Array.isReadonlyArrayNonEmpty(stages) && stages.length === pipeline.commands.length;

  if (!whole) {
    emitEach(walk, pipeline, stages);

    return;
  }

  Array.forEach(stages, (stage) => {
    noteStage(walk, stage);
  });

  emit(
    walk,
    {
      command: pipedCommand(pipeline, stages),
      values: Array.map(stages, Struct.get('values')),
      words: Array.flatMap(stages, Struct.get('words')),
      wrappers: Array.flatMap(stages, Struct.get('wrappers')),
    },
    pipeline.span,
  );
};
