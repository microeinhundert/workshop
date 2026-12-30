import type { Option } from 'effect';

import type { StageRemote } from '#src/shared/api/stage-remote.ts';
import type { StageStruct } from '#src/shared/model/reference/stage-fields.ts';
import type { StageFunction } from '#src/shared/model/stage-object.ts';

/**
 * A function of the stage actor as its reference tells it.
 */
export interface StageFunctionReference {
  /**
   * What it answers with as `ReturnValue`, none where it answers with the command it read.
   */
  readonly answers: Option.Option<StageStruct>;
  /**
   * What it does, as a sentence.
   */
  readonly description: string;
  /**
   * Whether a command answers with its `ReturnValue` alone,
   * without the command it read, as one that carries files does.
   */
  readonly isAnswerAlone?: boolean;
  /**
   * Its name on the stage actor, which a request calls it by.
   */
  readonly name: StageFunction;
  /**
   * The operation of `StageRemote` that calls it.
   */
  readonly operation: keyof StageRemote['Service'];
  /**
   * What it takes as `Command`, none where it takes no parameter.
   */
  readonly takes: Option.Option<StageStruct>;
}
