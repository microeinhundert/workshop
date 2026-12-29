import { Effect, Schema } from 'effect';

/**
 * What the Launcher knows of the Stage's process and of the Show on it.
 */
export const StageRun = Schema.TaggedUnion({
  /**
   * The process ended or stopped answering without being asked to.
   */
  Lost: {},
  /**
   * Something else on this machine already answers where the Stage would, such as a Stage
   * started from the project. It is left alone, and no Stage of the Launcher's runs.
   */
  PortTaken: {},
  /**
   * The Stage runs and answers.
   */
  Running: {
    isFlashWarningGiven: Schema.Boolean,
    isPlaying: Schema.Boolean,
    /**
     * How long the Opening still plays until the Show's first beat, in seconds. None in the Show.
     */
    openingSecondsLeft: Schema.OptionFromNullOr(Schema.Finite).pipe(Schema.withConstructorDefault(Effect.succeedNone)),
    /**
     * The moment of the Score the Show is at, 0 all through the Opening.
     */
    seconds: Schema.Finite,
  },
  Starting: {},
  Stopped: {},
  /**
   * The Stage speaks another version of the Remote Control API than the Launcher, and is closed again.
   */
  VersionMismatch: {},
});

/**
 * What the Launcher knows of the Stage's process and of the Show on it.
 */
export type StageRun = typeof StageRun.Type;
