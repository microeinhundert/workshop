import { Schema } from 'effect';

/**
 * What the Launcher knows of the Stage's process and of the Show on it.
 */
export const StageRun = Schema.TaggedUnion({
  /**
   * The process ended or stopped answering without being asked to.
   */
  Lost: {},
  /**
   * The Stage runs and answers.
   */
  Running: {
    isFlashWarningGiven: Schema.Boolean,
    isPlaying: Schema.Boolean,
    /**
     * The moment of the Score the Show is at.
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
