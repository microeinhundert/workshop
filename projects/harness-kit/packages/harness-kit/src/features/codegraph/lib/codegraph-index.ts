import type { ProcessSignalled } from '@microeinhundert/effect-kit';
import { Array, Effect, Option, Path, type PlatformError, Predicate, Ref } from 'effect';

import { buildLogOf, hasIndex, latestGeneration, type NextBuild, readIndexBuild, startIndexBuild } from '#src/features/codegraph/api/codegraph-build.ts';
import { clearStaleLock, installedCodeGraph, syncIndex } from '#src/features/codegraph/api/codegraph-sync.ts';
import { generationName, IndexBuild, unbuiltReason } from '#src/features/codegraph/model/codegraph-build.ts';
import { buildingContext, type CodeGraphSettings, lockedContext, type PendingBuild, skippedContext, syncedContext, unsyncedContext } from '#src/features/codegraph/model/codegraph-context.ts';
import type { CodeGraphSyncFailed } from '#src/features/codegraph/model/codegraph-failures.ts';
import { StaleLock } from '#src/features/codegraph/model/codegraph-lock.ts';
import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import { modulePaths, type ProjectPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { findCheckout } from '#src/features/session/api/git-checkout.ts';

/**
 * The one-line note for a checkout without `codegraph`, naming the install command of the settings, else the project's
 * package manager's.
 */
const skippedContexts = (root: string, settings: CodeGraphSettings, manager: ProjectPackageManager): readonly string[] => {
  return [
    skippedContext(root, settings.bin, {
      exec: manager.exec,
      install: Option.getOrElse(settings.installCommand, () => {
        return manager.install;
      }),
    }),
  ];
};

/**
 * A checkout the codegraph Policy checks.
 */
export interface CodeGraphCheckout {
  /**
   * The `codegraph` command the checkout has.
   */
  readonly bin: string;
  /**
   * The project's package manager, whose program runner and install command the contexts name.
   */
  readonly manager: ProjectPackageManager;
  /**
   * The root of the checkout.
   */
  readonly root: string;
  /**
   * The Policy's settings.
   */
  readonly settings: CodeGraphSettings;
}

/**
 * The context that says how to sync or build the index of the checkout by hand, with the reason it is not.
 */
const unbuiltContext = ({ manager, root, settings }: CodeGraphCheckout, reason: string) => {
  return unsyncedContext(root, reason, {
    ask: settings.context,
    exec: Option.some(manager.exec),
  });
};

/**
 * The outcome of a look at the lock that turned a sync away ({@link clearStaleLock}), `Unknown` where the look itself
 * failed: the lock stays, and the sync's own failure reaches the context.
 */
const lockOutcome = (bin: string, root: string) => {
  return clearStaleLock(bin, root).pipe(
    Effect.catchTags({
      GateFailed: () => {
        return Effect.succeed(StaleLock.Unknown());
      },
      PlatformError: () => {
        return Effect.succeed(StaleLock.Unknown());
      },
      ProcessSignalled: () => {
        return Effect.succeed(StaleLock.Unknown());
      },
    }),
  );
};

/**
 * The context for a sync that failed with `failure`, given how the lock it was turned away by stands: the note that
 * says a running process holds it, else the one that says how to sync by hand.
 */
const failedSyncContext = (checkout: CodeGraphCheckout, lock: StaleLock, failure: CodeGraphSyncFailed) => {
  return StaleLock.$match(lock, {
    Cleared: () => {
      return unbuiltContext(checkout, failure.message);
    },
    Held: ({ pid }) => {
      return lockedContext(checkout.root, pid, {
        ask: checkout.settings.context,
        exec: Option.some(checkout.manager.exec),
      });
    },
    Unknown: () => {
      return unbuiltContext(checkout, failure.message);
    },
  });
};

/**
 * Whether a sync that failed with `error` is worth running again: it was turned away by a lock whose process is gone
 * and that `codegraph unlock` cleared. What the look at the lock found is set in `lock`.
 */
const clearedAfter = (checkout: CodeGraphCheckout, lock: Ref.Ref<StaleLock>, error: CodeGraphSyncFailed | PlatformError.PlatformError | ProcessSignalled) => {
  if (!Predicate.isTagged(error, 'CodeGraphSyncFailed')) {
    return Effect.succeed(false);
  }

  return lockOutcome(checkout.bin, checkout.root).pipe(
    Effect.tap((outcome) => {
      return Ref.set(lock, outcome);
    }),
    Effect.map(StaleLock.$is('Cleared')),
  );
};

/**
 * Syncs the index of the checkout: the "ask CodeGraph first" context unless the settings turn it off, or, for a sync
 * that exits with an error, the context that says how to sync by hand. A sync turned away by the lock of a process that
 * is gone runs again once the lock is cleared (`clearStaleLock`); one turned away by the lock of a running process,
 * most likely the CodeGraph MCP server, gets the context that says so, without the advice to unlock.
 */
const syncedContexts = Effect.fnUntraced(function* (checkout: CodeGraphCheckout) {
  const { bin, manager, root, settings } = checkout;
  const lock = yield* Ref.make<StaleLock>(StaleLock.Unknown());

  return yield* syncIndex(bin, root).pipe(
    Effect.retry({
      times: 1,
      while: (error) => {
        return clearedAfter(checkout, lock, error);
      },
    }),
    Effect.as(settings.context ? [syncedContext(root, manager.exec)] : Array.empty<string>()),
    Effect.catchTag('CodeGraphSyncFailed', (failure) => {
      return Effect.map(Ref.get(lock), (outcome) => {
        return [failedSyncContext(checkout, outcome, failure)];
      });
    }),
  );
});

/**
 * The context while CodeGraph builds the index of the checkout in the background, its output in the log at `log`,
 * `started` by this hook call or an earlier one.
 */
const buildContext = ({ manager, root, settings }: CodeGraphCheckout, log: string, started: boolean) => {
  return buildingContext(root, log, {
    ask: settings.context,
    exec: manager.exec,
    started,
  });
};

/**
 * The build of a running or started index build of the checkout, whose context {@link buildContext} words.
 */
const runningBuild = (checkout: CodeGraphCheckout, log: string, started: boolean): PendingBuild => {
  return {
    context: buildContext(checkout, log, started),
    failed: false,
  };
};

/**
 * A generation of a build log: its file and its number.
 */
interface BuildGeneration {
  readonly file: string;
  readonly number: number;
}

/**
 * The build this hook call begins in the background as the given generation of the build log whose base path is `log`,
 * without waiting for it ({@link startIndexBuild}); another call may claim that generation first, whose build it then
 * is.
 */
const newBuild = Effect.fnUntraced(function* (checkout: CodeGraphCheckout, next: NextBuild) {
  const path = yield* Path.Path;
  const started = yield* startIndexBuild(checkout.bin, checkout.root, next);

  return runningBuild(checkout, path.join(path.dirname(next.log), generationName(next.generation)), started);
});

/**
 * The logs of a checkout's index builds as a hook call found them: the latest generation, if any, and how its build
 * stands, if its log is still there.
 */
interface FoundLogs {
  readonly build: Option.Option<IndexBuild>;
  readonly latest: Option.Option<BuildGeneration>;
  /**
   * The base path of the logs.
   */
  readonly log: string;
}

/**
 * Reads the logs of the index builds whose base path is `log`: the latest generation and how its build stands.
 */
const readLogs = Effect.fnUntraced(function* (log: string) {
  const latest = yield* latestGeneration(log);
  const build = Option.isSome(latest) ? yield* readIndexBuild(latest.value.file) : Option.none<IndexBuild>();

  const found: FoundLogs = {
    build,
    latest,
    log,
  };

  return found;
});

/**
 * The build of the latest generation of the log, which stands as `build` says: the build that is running; the build
 * that failed without an index, recently; or, where it is stale, the next generation's build this call begins. A
 * generation whose log is gone since the listing was replaced by a newer one, whose build counts as running.
 */
const latestBuild = (checkout: CodeGraphCheckout, { build, log }: FoundLogs, latest: BuildGeneration) => {
  return Option.match(build, {
    onNone: () => {
      return Effect.succeed(runningBuild(checkout, latest.file, false));
    },
    onSome: IndexBuild.$match({
      Failed: ({ exitCode }) => {
        return Effect.succeed<PendingBuild>({
          context: unbuiltContext(checkout, unbuiltReason(exitCode, latest.file)),
          failed: true,
        });
      },
      Running: () => {
        return Effect.succeed(runningBuild(checkout, latest.file, false));
      },
      Stale: () => {
        return newBuild(checkout, {
          generation: latest.number + 1,
          log,
        });
      },
    }),
  });
};

/**
 * The build for a git checkout without an index, or with one a build still writes, whose build logs' base path is
 * `log`: the first generation's build this call begins where no build ever started, else that of the latest
 * generation ({@link latestBuild}).
 */
const unindexedBuild = (checkout: CodeGraphCheckout, logs: FoundLogs) => {
  return Option.match(logs.latest, {
    onNone: () => {
      return newBuild(checkout, {
        generation: 1,
        log: logs.log,
      });
    },
    onSome: (latest) => {
      return latestBuild(checkout, logs, latest);
    },
  });
};

/**
 * The build of the checkout's index (`unindexedBuild`) for a git checkout without an index, or while the build of its
 * latest log generation runs; none when its index can be synced. A folder outside a repository has no git dir to log a
 * build in, so it is synced, which fails with the manual steps where it has no index.
 */
export const pendingBuild = Effect.fnUntraced(function* (checkout: CodeGraphCheckout) {
  const found = yield* findCheckout(checkout.root);

  if (Option.isNone(found)) {
    return Option.none<PendingBuild>();
  }

  const log = yield* buildLogOf(found.value.gitDir);
  const indexed = yield* hasIndex(checkout.root);
  const logs = yield* readLogs(log);

  if (!indexed || Option.exists(logs.build, IndexBuild.$is('Running'))) {
    const pending = yield* unindexedBuild(checkout, logs);

    return Option.some(pending);
  }

  return Option.none<PendingBuild>();
});

/**
 * The contexts for the checkout: the context of the build of its index where one is pending (`pendingBuild`), else
 * those of a sync of its index.
 */
const indexContexts = Effect.fnUntraced(function* (checkout: CodeGraphCheckout) {
  const pending = yield* pendingBuild(checkout);

  if (Option.isSome(pending)) {
    const contexts: readonly string[] = [pending.value.context];

    return contexts;
  }

  return yield* syncedContexts(checkout);
});

/**
 * The project's package manager at `root` and the first `codegraph` command of the settings' `bin` in its module
 * folders, if any.
 */
export const installedIn = Effect.fnUntraced(function* (root: string, settings: CodeGraphSettings) {
  const path = yield* Path.Path;
  const manager = yield* projectPackageManager(root);

  const bins = Array.map(modulePaths(manager, settings.bin), (bin) => {
    return path.resolve(root, bin);
  });

  const installed = yield* installedCodeGraph(bins);

  return {
    installed,
    manager,
  };
});

/**
 * Syncs the CodeGraph index of the checkout at `root` and returns the contexts for the session; a git checkout without
 * an index gets it built in the background instead (`indexContexts`), and a sync that exits with an error adds the
 * context that says how to sync by hand. The command is looked up in the module folders of the project's package
 * manager, whose program runner and install command the contexts name.
 */
export const codeGraphContexts = Effect.fn('codeGraphContexts')(function* (root: string, settings: CodeGraphSettings) {
  const { installed, manager } = yield* installedIn(root, settings);

  return yield* Option.match(installed, {
    onNone: () => {
      return Effect.succeed(skippedContexts(root, settings, manager));
    },
    onSome: (bin) => {
      return indexContexts({
        bin,
        manager,
        root,
        settings,
      });
    },
  });
});
