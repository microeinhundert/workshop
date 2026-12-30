import { PROCESS_GRACE, runBoundedProcess, runProcess } from '@microeinhundert/effect-kit';
import { type Duration, Effect, Path, Predicate, Stream } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * How a test starts a Node program beside its arguments.
 */
export interface ProgramStart {
  /**
   * The folder it runs in; the test's own where none is given.
   */
  readonly cwd?: string;
  /**
   * How long it may run, on the clock of the test: a suite that gives one runs on a
   * live clock (`excludeTestServices`). Without one, the timeout of the case ends it.
   */
  readonly deadline?: Duration.Duration;
  /**
   * What its environment has beside the test's own; a variable given as `undefined` is left out.
   */
  readonly env?: { readonly [Name in string]: string | undefined };
  /**
   * The Node.js that runs it, by its path or its name on `PATH`; `node` where none is given.
   */
  readonly node?: string;
  /**
   * The options of Node that stand before the program, such as a module it loads first (`--import`).
   */
  readonly nodeOptions?: readonly string[];
  /**
   * The text on its standard input, which is closed where none is given.
   */
  readonly stdin?: string;
}

/**
 * Runs a file with Node in a process of its own, on the given arguments, and gives its exit code and what it wrote to
 * each output. A coverage run of the test (`NODE_V8_COVERAGE`) does not reach it, since it would write a report too,
 * nor does the colour `vp run` turns on for its tasks (`FORCE_COLOR`): the program writes to a pipe, as plain text.
 */
export const runProgram = Effect.fn('runProgram')(function* (file: string, args: readonly string[], { cwd, deadline, env = {}, node = 'node', nodeOptions = [], stdin }: ProgramStart = {}) {
  const command = ChildProcess.make(node, [...nodeOptions, file, ...args], {
    cwd,
    env: {
      FORCE_COLOR: undefined,
      NODE_V8_COVERAGE: undefined,
      ...env,
    },
    extendEnv: true,
    forceKillAfter: PROCESS_GRACE,
    stdin: Predicate.isUndefined(stdin) ? 'ignore' : Stream.encodeText(Stream.make(stdin)),
  });

  if (Predicate.isUndefined(deadline)) {
    return yield* runProcess(command);
  }

  return yield* runBoundedProcess(command, deadline);
});

/**
 * Runs of a package's command line, `src/app/cli.ts`, as a program of its own, as a shell starts it: what `commandRuns`
 * cannot show, since it runs the command in the test's process, is that the entry starts, which output a text is on and
 * what the process exits with. It is given the folder of the suite, `import.meta.dirname` of `tests/app/cli.test.ts`.
 */
export const commandLineRuns = (suiteFolder: string) => {
  return Effect.fnUntraced(function* (args: readonly string[], start: ProgramStart = {}) {
    const path = yield* Path.Path;

    return yield* runProgram(path.join(suiteFolder, '..', '..', 'src', 'app', 'cli.ts'), args, start);
  });
};
