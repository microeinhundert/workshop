import type { Duration } from 'effect';

/**
 * One run of an engine program: what it is called in a message (`The build`, or a plural such as `The Automation
 * tests`), the program, its arguments, the folder it runs in, how long it may take before it is stopped (infinite for
 * one that a person or the program itself ends) and the variables it adds to the environment it inherits.
 */
interface ProgramRun {
  readonly args: readonly string[];
  /**
   * The files and folders the run writes its results to, which an earlier run may have left there: removed before the
   * program starts, so that a run which writes nothing cannot pass on the old ones.
   */
  readonly clears: readonly string[];
  readonly command: string;
  readonly cwd: string;
  readonly deadline: Duration.Duration;
  readonly environment: {
    readonly [Name in string]: string;
  };
  readonly title: string;
}

/**
 * A run of the engine that nobody attends, in agent mode: it takes a
 * turn on the host's engine line, and its exit code is no verdict.
 */
export interface UnattendedRun extends ProgramRun {
  readonly kind: 'unattended';
}

/**
 * A run of the engine that a person is at and ends: it takes a turn on the host's engine line.
 */
export interface AttendedRun extends ProgramRun {
  readonly kind: 'attended';
}

/**
 * A run of a tool of the engine's that is not the engine itself: the build tool, whose runs wait for each other, and
 * the MCP client, which talks to the editor that has the turn and would wait for it without end.
 */
export interface ToolRun extends ProgramRun {
  readonly kind: 'tool';
}

/**
 * A run of any kind.
 */
export type EngineRun = AttendedRun | ToolRun | UnattendedRun;
