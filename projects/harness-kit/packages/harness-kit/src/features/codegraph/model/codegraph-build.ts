import { DigitsNumberSchema } from '@microeinhundert/effect-kit';
import { Array, Data, Duration, Number, Option, Order, pipe, Schema, String } from 'effect';

import { shownName } from '#src/shared/model/printed-text.ts';

/**
 * The file a CodeGraph index lives in, relative to the checkout's root; a checkout without it has no index, which
 * `codegraph sync` refuses to update ("CodeGraph not initialized").
 */
export const INDEX_FILE = '.codegraph/codegraph.db';

/**
 * The name of the logs of the index builds the codegraph Policy starts in the background, in the kit's folder of the
 * checkout's own git dir (`<git dir>/harness-kit/`), so a linked worktree has its own. Each build writes a generation
 * of its own, `<name>.<n>` ({@link generationName}): everything the build prints, then the line {@link endLine} writes.
 * Readers take the highest generation; a log named without a generation, as the kit wrote before generations, is
 * generation 0.
 */
export const BUILD_LOG = 'codegraph-index.log';

/**
 * A generation of the build log: its number and its file's name.
 */
interface LogGeneration {
  readonly name: string;
  readonly number: number;
}

/**
 * The file name of the given generation of the build log.
 */
export const generationName = (number: number) => {
  return `${BUILD_LOG}.${number}`;
};

/**
 * The generation a file name of the build log's folder stands for: `<BUILD_LOG>.<n>` is generation n, `<BUILD_LOG>`
 * generation 0; none for any other name.
 */
export const generationOf = (name: string): Option.Option<LogGeneration> => {
  if (name === BUILD_LOG) {
    return Option.some({
      name,
      number: 0,
    });
  }

  return pipe(
    Option.liftPredicate(name, String.startsWith(`${BUILD_LOG}.`)),
    Option.map(String.slice(BUILD_LOG.length + 1)),
    Option.filter((suffix) => {
      return /^[1-9]\d*$/u.test(suffix);
    }),
    Option.flatMap(Number.parse),
    Option.map((number) => {
      return {
        name,
        number,
      };
    }),
  );
};

/**
 * Generations ordered by their number.
 */
const BY_NUMBER = Order.mapInput(Order.Number, (generation: LogGeneration) => {
  return generation.number;
});

/**
 * The highest generation among the file names of the build log's folder; none when there is none.
 */
export const latestOf = (names: readonly string[]): Option.Option<LogGeneration> => {
  return pipe(Array.getSomes(Array.map(names, generationOf)), Array.sort(BY_NUMBER), Array.last);
};

/**
 * The arguments the background build runs `codegraph` with, before the checkout's root: it builds the index without
 * asking anything.
 */
export const BUILD_ARGUMENTS: readonly string[] = ['init', '--yes'];

/**
 * How long a build's log may go unchanged without its end line before the build counts as abandoned, ended without
 * writing it (the machine stopped, the process was killed): far longer than CodeGraph takes for a large repository.
 */
export const BUILD_IDLE_LIMIT = Duration.minutes(15);

/**
 * The text of the line the background build appends to its log once `codegraph` has ended, before its exit code.
 */
const END_PREFIX = 'harness-kit: codegraph init ended with exit code ';

/**
 * The line the background build appends to its log once `codegraph` has ended with the given exit code, as the shell
 * writes it (`$?`).
 */
export const endLine = (exitCode: string) => {
  return String.concat(END_PREFIX, exitCode);
};

/**
 * Where the index build of a checkout stands, as its log says:
 *
 * - `Running`: the log has no end line and changed `idle` ago, within {@link BUILD_IDLE_LIMIT}.
 * - `Failed`: the log ends with the end line, with `codegraph`'s exit code, within {@link BUILD_IDLE_LIMIT}; where it
 *   left no index, a session start or a call of `codegraph_explore` says how to build one by hand.
 * - `Stale`: the log has not changed for longer than {@link BUILD_IDLE_LIMIT} (`idle`), whether the build ended or was
 *   stopped without finishing; where it left no index, the next session start or call of `codegraph_explore` replaces
 *   it with a new build.
 */
export type IndexBuild = Data.TaggedEnum<{
  readonly Failed: {
    readonly exitCode: number;
  };
  readonly Running: {
    readonly idle: Duration.Duration;
  };
  readonly Stale: {
    readonly idle: Duration.Duration;
  };
}>;

/**
 * Builds and matches index builds.
 */
export const IndexBuild = Data.taggedEnum<IndexBuild>();

/**
 * Reads an exit code as the shell writes it: decimal digits alone.
 */
const decodeExitCode = Schema.decodeOption(DigitsNumberSchema);

/**
 * The exit code the last end line of a log names, if it has one.
 */
const endedWith = (log: string) => {
  return pipe(
    String.split(log, '\n'),
    Array.map(String.trim),
    Array.findLast(String.startsWith(END_PREFIX)),
    Option.flatMap((line) => {
      return pipe(line, String.slice(END_PREFIX.length), decodeExitCode);
    }),
  );
};

/**
 * Where a build stands whose log holds the given text and last changed `idle` ago.
 */
export const indexBuildOf = (log: string, idle: Duration.Duration): IndexBuild => {
  if (Duration.isGreaterThan(idle, BUILD_IDLE_LIMIT)) {
    return IndexBuild.Stale({
      idle,
    });
  }

  return Option.match(endedWith(log), {
    onNone: () => {
      return IndexBuild.Running({
        idle,
      });
    },
    onSome: (exitCode) => {
      return IndexBuild.Failed({
        exitCode,
      });
    },
  });
};

/**
 * Why a build left no index behind, for the context that says how to build it by hand: it ended with the given exit
 * code, its output in the log at `log`, which a session start or a call of `codegraph_explore` replaces with a new
 * build once it is older than {@link BUILD_IDLE_LIMIT}.
 */
export const unbuiltReason = (exitCode: number, log: string) => {
  return `the background \`codegraph init --yes\` exited with code ${exitCode} and left no index; its output is in ${shownName(log)}, and a session start or CodeGraph query ${Duration.format(BUILD_IDLE_LIMIT)} after it ended builds again`;
};
