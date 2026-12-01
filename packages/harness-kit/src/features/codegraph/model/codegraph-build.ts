import { Array, Data, Duration, Function, Number, Option, pipe, String } from 'effect';

/**
 * The file a CodeGraph index lives in, relative to the checkout's root; a checkout without it has no index, which
 * `codegraph sync` refuses to update ("CodeGraph not initialized").
 */
export const INDEX_FILE = '.codegraph/codegraph.db';

/**
 * The log of the index build the codegraph Policy starts in the background, in the kit's folder of the checkout's own
 * git dir (`<git dir>/harness-kit/`), so a linked worktree has its own: everything the build prints, then the line
 * {@link endLine} writes. Creating it is what starts a build, so a checkout gets one build however many sessions start
 * in it.
 */
export const BUILD_LOG = 'codegraph-index.log';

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
 * - `Stopped`: the log ends with the end line, with `codegraph`'s exit code, or has had none for longer than
 *   {@link BUILD_IDLE_LIMIT}, as a build that was stopped without finishing.
 */
export type IndexBuild = Data.TaggedEnum<{
  readonly Running: {
    readonly idle: Duration.Duration;
  };
  readonly Stopped: {
    readonly exitCode: Option.Option<number>;
  };
}>;

/**
 * Builds and matches index builds.
 */
export const IndexBuild = Data.taggedEnum<IndexBuild>();

/**
 * The exit code the last end line of a log names, if it has one.
 */
const endedWith = (log: string) => {
  return pipe(
    String.split(log, '\n'),
    Array.map(String.trim),
    Array.findLast(String.startsWith(END_PREFIX)),
    Option.flatMap((line) => {
      return pipe(line, String.slice(END_PREFIX.length), Number.parse);
    }),
  );
};

/**
 * Where a build stands whose log holds the given text and last changed `idle` ago.
 */
export const indexBuildOf = (log: string, idle: Duration.Duration): IndexBuild => {
  const exitCode = endedWith(log);

  if (Option.isNone(exitCode) && Duration.isLessThanOrEqualTo(idle, BUILD_IDLE_LIMIT)) {
    return IndexBuild.Running({
      idle,
    });
  }

  return IndexBuild.Stopped({
    exitCode,
  });
};

/**
 * Why a build left no index behind, for the context that says how to build it by hand: it ended with the given exit
 * code, or, with none, stopped without finishing; its output is in the log at `log`.
 */
export const unbuiltReason = (exitCode: Option.Option<number>, log: string) => {
  const ended = Option.match(exitCode, {
    onNone: Function.constant('stopped without finishing'),
    onSome: (code) => {
      return `exited with code ${code} and left no index`;
    },
  });

  return `the background \`codegraph init --yes\` ${ended}; its output is in ${log}`;
};
