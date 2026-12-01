import { Array, Data, Duration, Number, Option, pipe, String } from 'effect';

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
 * The lock a sync of the index before a call of `codegraph_explore` holds while it runs, in the same folder as
 * {@link BUILD_LOG}: taking it is what lets a call sync, so no two live calls from one worktree sync its index at once
 * while no live call holds it longer than {@link SYNC_LOCK_STALE_AFTER} (`tooling/models/SyncLock.tla`). A lock a
 * killed call left behind stands until it is that old, and the calls until then skip their sync.
 */
export const SYNC_LOCK = 'codegraph-sync.lock';

/**
 * How long a sync lock may go unchanged before it counts as left behind by a call that died holding it: far longer than
 * a live call holds it, which the Policy's timeout bounds, so a lock this old has no live holder.
 */
export const SYNC_LOCK_STALE_AFTER = Duration.minutes(1);

/**
 * How old the mutex that clears a stale sync lock or build log must be before a call breaks it: clearing takes
 * milliseconds, so a mutex this old was left by a call killed while it cleared.
 */
export const CLEARING_STALE_AFTER = Duration.seconds(10);

/**
 * The range of each of the two random numbers a sync lock's nonce is made of.
 */
export const LOCK_NONCE_RANGE = 2 ** 31;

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
  return `the background \`codegraph init --yes\` exited with code ${exitCode} and left no index; its output is in ${log}, and a session start or CodeGraph query ${Duration.format(BUILD_IDLE_LIMIT)} after it ended builds again`;
};
