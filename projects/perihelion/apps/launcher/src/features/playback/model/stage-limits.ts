import { Context, Duration } from 'effect';

/**
 * How long the Launcher waits for the Stage.
 */
interface StageWaits {
  /**
   * How long one attempt to connect, or one question to a running Stage, may take.
   */
  readonly answer: Duration.Duration;
  /**
   * How long a running Stage is left in peace between two questions whether it still answers.
   */
  readonly check: Duration.Duration;
  /**
   * How long a connection that broke is dialled again before the Stage counts as lost.
   */
  readonly reconnect: Duration.Duration;
  /**
   * How long a Stage may take from its start until it answers.
   */
  readonly start: Duration.Duration;
}

/**
 * How long the Launcher waits for the Stage, unless a caller, such as a test, provides other limits. A start is given
 * minutes, since the first one on a machine compiles shaders.
 */
export const StageLimits = Context.Reference<StageWaits>('@microeinhundert/perihelion-launcher/features/playback/model/stage-limits/StageLimits', {
  defaultValue: () => {
    return {
      answer: Duration.seconds(10),
      check: Duration.seconds(5),
      reconnect: Duration.seconds(10),
      start: Duration.minutes(3),
    };
  },
});
