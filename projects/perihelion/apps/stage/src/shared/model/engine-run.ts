/**
 * One run of an engine program: what it is called in a message (`The build`), the program, its arguments, the folder it
 * runs in and the variables it adds to the environment it inherits.
 */
export interface EngineRun {
  readonly args: readonly string[];
  readonly command: string;
  readonly cwd: string;
  readonly environment: {
    readonly [Name in string]: string;
  };
  readonly title: string;
}
