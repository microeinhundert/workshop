/**
 * One run of an engine program: what it is called in a message (`The build`), the program, its arguments and the folder
 * it runs in.
 */
export interface EngineRun {
  readonly args: readonly string[];
  readonly command: string;
  readonly cwd: string;
  readonly title: string;
}
