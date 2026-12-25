import type { Duration } from 'effect';

/**
 * One run of an engine program: what it is called in a message (`The build`, or a plural such as `The Automation
 * tests`), the program, its arguments, the folder it runs in, how long it may take before it is stopped (infinite for
 * one that a person or the program itself ends) and the variables it adds to the environment it inherits.
 */
export interface EngineRun {
  readonly args: readonly string[];
  readonly command: string;
  readonly cwd: string;
  readonly deadline: Duration.Duration;
  readonly environment: {
    readonly [Name in string]: string;
  };
  readonly title: string;
}
