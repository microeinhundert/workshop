import { Array, Effect, Option, Path } from 'effect';

import { buildLogOf, hasIndex, readIndexBuild, restartIndexBuild, startIndexBuild } from '#src/features/codegraph/api/codegraph-build.ts';
import { installedCodeGraph, syncIndex } from '#src/features/codegraph/api/codegraph-sync.ts';
import { IndexBuild, unbuiltReason } from '#src/features/codegraph/model/codegraph-build.ts';
import { buildingContext, type CodeGraphOptions, type CodeGraphSettings, codeGraphSettings, skippedContext, syncedContext, unsyncedContext } from '#src/features/codegraph/model/codegraph-context.ts';
import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import { modulePaths, type ProjectPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { findCheckout } from '#src/features/session/api/git-checkout.ts';
import { sessionStartRule } from '#src/features/session/lib/session-start-check.ts';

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
interface CodeGraphCheckout {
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
 * `started` by this session start or an earlier one.
 */
const buildContext = ({ manager, root, settings }: CodeGraphCheckout, log: string, started: boolean) => {
  return buildingContext(root, log, {
    ask: settings.context,
    exec: manager.exec,
    started,
  });
};

/**
 * The contexts for a git checkout without an index, or with one a build still writes, whose build logs to `log` and
 * stands as `build` says: the build that is running; the build that failed without an index, recently; or the build
 * this session start begins in the background, without waiting for it, where none was started or the last one is
 * stale.
 */
const unindexedContexts = Effect.fnUntraced(function* (checkout: CodeGraphCheckout, log: string, build: Option.Option<IndexBuild>) {
  const { bin, root } = checkout;

  const context = yield* Option.match(build, {
    onNone: () => {
      return Effect.map(startIndexBuild(bin, root, log), (started) => {
        return buildContext(checkout, log, started);
      });
    },
    onSome: IndexBuild.$match({
      Failed: ({ exitCode }) => {
        return Effect.succeed(unbuiltContext(checkout, unbuiltReason(exitCode, log)));
      },
      Running: () => {
        return Effect.succeed(buildContext(checkout, log, false));
      },
      Stale: () => {
        return Effect.map(restartIndexBuild(bin, root, log), (started) => {
          return buildContext(checkout, log, started);
        });
      },
    }),
  });

  const contexts: readonly string[] = [context];

  return contexts;
});

/**
 * The contexts for the checkout: for a git checkout without an index, or while a build of its index that a session
 * start began in the background runs, those of the build (`unindexedContexts`); else a sync of its index. A folder
 * outside a repository has no git dir to log a build in, so it is synced, which fails with the manual steps where it
 * has no index.
 */
const indexContexts = Effect.fnUntraced(function* (checkout: CodeGraphCheckout) {
  const found = yield* findCheckout(checkout.root);

  if (Option.isNone(found)) {
    return yield* syncedContexts(checkout);
  }

  const log = yield* buildLogOf(found.value.gitDir);
  const indexed = yield* hasIndex(checkout.root);
  const build = yield* readIndexBuild(log);

  if (!indexed || Option.exists(build, IndexBuild.$is('Running'))) {
    return yield* unindexedContexts(checkout, log, build);
  }

  return yield* syncedContexts(checkout);
});

/**
 * Syncs the CodeGraph index of the checkout at `root` and returns the contexts for the session; a git checkout without
 * an index gets it built in the background instead (`indexContexts`), and a sync that exits with an error adds the
 * context that says how to sync by hand. The command is looked up in the module folders of the project's package
 * manager, whose program runner and install command the contexts name.
 */
export const codeGraphContexts = Effect.fn('codeGraphContexts')(function* (root: string, settings: CodeGraphSettings) {
  const path = yield* Path.Path;
  const manager = yield* projectPackageManager(root);

  const bins = Array.map(modulePaths(manager, settings.bin), (bin) => {
    return path.resolve(root, bin);
  });

  const installed = yield* installedCodeGraph(bins);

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

/**
 * The codegraph Policy's rule for the given options: at a session start, syncs the CodeGraph index of the checkout the
 * session works in and adds the context that tells the agent to ask CodeGraph first. A sync that cannot be run, that
 * a signal ends, that crashes or that outlasts its deadline says why and how to sync by hand.
 */
export const codeGraphRule = (options: CodeGraphOptions): RuleRun => {
  const settings = codeGraphSettings(options);

  return sessionStartRule(
    {
      check: (root) => {
        return codeGraphContexts(root, settings);
      },
      unchecked: (root, reason) => {
        return unsyncedContext(root, reason, {
          ask: settings.context,
          exec: Option.none(),
        });
      },
    },
    settings.deadline,
  );
};
