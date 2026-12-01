import { Array, Effect, Option, Path } from 'effect';

import { buildLogOf, hasIndex, readIndexBuild, restartIndexBuild, startIndexBuild } from '#src/features/codegraph/api/codegraph-build.ts';
import { installedCodeGraph, syncIndex } from '#src/features/codegraph/api/codegraph-sync.ts';
import { IndexBuild, unbuiltReason } from '#src/features/codegraph/model/codegraph-build.ts';
import { buildingContext, type CodeGraphSettings, type PendingBuild, skippedContext, syncedContext, unsyncedContext } from '#src/features/codegraph/model/codegraph-context.ts';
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
 * A checkout the codegraph Policy checks: its `root`, the `codegraph` command it has (`bin`), the Policy's settings and
 * the project's package manager, whose program runner and install command the contexts name.
 */
export interface CodeGraphCheckout {
  readonly bin: string;
  readonly manager: ProjectPackageManager;
  readonly root: string;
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
 * Syncs the index of the checkout: the "ask CodeGraph first" context unless the settings turn it off, or, for a sync
 * that exits with an error, the context that says how to sync by hand.
 */
const syncedContexts = (checkout: CodeGraphCheckout) => {
  const { bin, manager, root, settings } = checkout;

  return syncIndex(bin, root).pipe(
    Effect.as(settings.context ? [syncedContext(root, manager.exec)] : Array.empty<string>()),
    Effect.catchTag('CodeGraphSyncFailed', (failure) => {
      return Effect.succeed([unbuiltContext(checkout, failure.message)]);
    }),
  );
};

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
 * The build for a git checkout without an index, or with one a build still writes, whose build logs to `log` and
 * stands as `build` says: the build that is running; the build that failed without an index, recently; or the build
 * this hook call begins in the background, without waiting for it, where none was started or the last one is stale.
 */
const unindexedBuild = Effect.fnUntraced(function* (checkout: CodeGraphCheckout, log: string, build: Option.Option<IndexBuild>) {
  const { bin, root } = checkout;

  const pending = yield* Option.match(build, {
    onNone: () => {
      return Effect.map(startIndexBuild(bin, root, log), (started) => {
        return runningBuild(checkout, log, started);
      });
    },
    onSome: IndexBuild.$match({
      Failed: ({ exitCode }) => {
        return Effect.succeed<PendingBuild>({
          context: unbuiltContext(checkout, unbuiltReason(exitCode, log)),
          failed: true,
        });
      },
      Running: () => {
        return Effect.succeed(runningBuild(checkout, log, false));
      },
      Stale: () => {
        return Effect.map(restartIndexBuild(bin, root, log), (started) => {
          return runningBuild(checkout, log, started);
        });
      },
    }),
  });

  return pending;
});

/**
 * The build of the checkout's index (`unindexedBuild`) for a git checkout without an index, or while a build of its
 * index that a hook call began in the background runs; none when its index can be synced. A folder
 * outside a repository has no git dir to log a build in, so it is synced, which fails with the manual steps where it
 * has no index.
 */
export const pendingBuild = Effect.fnUntraced(function* (checkout: CodeGraphCheckout) {
  const found = yield* findCheckout(checkout.root);

  if (Option.isNone(found)) {
    return Option.none<PendingBuild>();
  }

  const log = yield* buildLogOf(found.value.gitDir);
  const indexed = yield* hasIndex(checkout.root);
  const build = yield* readIndexBuild(log);

  if (!indexed || Option.exists(build, IndexBuild.$is('Running'))) {
    const pending = yield* unindexedBuild(checkout, log, build);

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
