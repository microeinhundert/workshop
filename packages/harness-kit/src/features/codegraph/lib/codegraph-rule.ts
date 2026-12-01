import { Array, Duration, Effect, Function, Option, Path, pipe, Predicate, Record } from 'effect';

import { buildLogOf, hasIndex, readIndexBuild, restartIndexBuild, startIndexBuild } from '#src/features/codegraph/api/codegraph-build.ts';
import { installedCodeGraph, syncIndex } from '#src/features/codegraph/api/codegraph-sync.ts';
import { IndexBuild, unbuiltReason } from '#src/features/codegraph/model/codegraph-build.ts';
import {
  buildingContext,
  type CodeGraphOptions,
  type CodeGraphSettings,
  codeGraphSettings,
  type ExploreRefusal,
  otherCheckoutRefusal,
  skippedContext,
  staleIndexContext,
  syncedContext,
  unindexedRefusal,
  uninstalledRefusal,
  unsyncedContext,
} from '#src/features/codegraph/model/codegraph-context.ts';
import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import { modulePaths, type ProjectPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { repositoryRoot } from '#src/features/project/api/repository-root.ts';
import { findCheckout } from '#src/features/session/api/git-checkout.ts';
import { sessionCheckoutRoot, sessionStartRule } from '#src/features/session/lib/session-start-check.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';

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
 * The context for a git checkout without an index, or with one a build still writes, whose build logs to `log` and
 * stands as `build` says: the build that is running; the build that failed without an index, recently; or the build
 * this hook call begins in the background, without waiting for it, where none was started or the last one is stale.
 */
const unindexedContext = Effect.fnUntraced(function* (checkout: CodeGraphCheckout, log: string, build: Option.Option<IndexBuild>) {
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

  return context;
});

/**
 * The context of the build of the checkout's index (`unindexedContext`) for a git checkout without an index, or while
 * a build of its index that a hook call began in the background runs; none when its index can be synced. A folder
 * outside a repository has no git dir to log a build in, so it is synced, which fails with the manual steps where it
 * has no index.
 */
const pendingBuild = Effect.fnUntraced(function* (checkout: CodeGraphCheckout) {
  const found = yield* findCheckout(checkout.root);

  if (Option.isNone(found)) {
    return Option.none<string>();
  }

  const log = yield* buildLogOf(found.value.gitDir);
  const indexed = yield* hasIndex(checkout.root);
  const build = yield* readIndexBuild(log);

  if (!indexed || Option.exists(build, IndexBuild.$is('Running'))) {
    const context = yield* unindexedContext(checkout, log, build);

    return Option.some(context);
  }

  return Option.none<string>();
});

/**
 * The contexts for the checkout: the context of the build of its index where one is pending (`pendingBuild`), else
 * those of a sync of its index.
 */
const indexContexts = Effect.fnUntraced(function* (checkout: CodeGraphCheckout) {
  const pending = yield* pendingBuild(checkout);

  if (Option.isSome(pending)) {
    const contexts: readonly string[] = [pending.value];

    return contexts;
  }

  return yield* syncedContexts(checkout);
});

/**
 * The project's package manager at `root` and the first `codegraph` command of the settings' `bin` in its module
 * folders, if any.
 */
const installedIn = Effect.fnUntraced(function* (root: string, settings: CodeGraphSettings) {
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

/**
 * A call the Policy lets through.
 */
const ALLOW = DecisionSchema.cases.Allow.make({});

/**
 * A call of `codegraph_explore`, as the Policy's tool matcher lets only that tool's `PreToolUse` calls reach it.
 */
type ExploreCall = typeof HookInputSchema.cases.PreToolUse.Type;

/**
 * The refusal of a call of `codegraph_explore`.
 */
const refuse = ({ fix, reason }: ExploreRefusal) => {
  return DecisionSchema.cases.Deny.make({
    fix,
    reason,
  });
};

/**
 * The `projectPath` of a call of `codegraph_explore`, resolved against the agent's `cwd`, if it gives one.
 */
const projectPathOf = (path: Path.Path, input: ExploreCall) => {
  return pipe(
    Record.get(input.toolInput.raw, 'projectPath'),
    Option.filter(Predicate.isString),
    Option.map((projectPath) => {
      return path.resolve(input.cwd, projectPath);
    }),
  );
};

/**
 * Answers a call of `codegraph_explore` for the checkout at `root`, which has the `codegraph` command `bin`: refused
 * while its index is missing or being built, which this call starts in the background where none runs; else let
 * through once its index is synced, since no MCP server watches it, or, where the sync fails or outlasts the deadline,
 * with a context that says how to sync by hand.
 */
const syncedExplore = Effect.fnUntraced(function* (checkout: CodeGraphCheckout) {
  const { bin, manager, root, settings } = checkout;
  const pending = yield* pendingBuild(checkout);

  if (Option.isSome(pending)) {
    return refuse(unindexedRefusal(root, pending.value));
  }

  return yield* syncIndex(bin, root).pipe(
    Effect.as(ALLOW),
    Effect.timeout(settings.deadline),
    Effect.catchTags({
      CodeGraphSyncFailed: (failure) => {
        return Effect.succeed(failure.message);
      },
      TimeoutError: () => {
        return Effect.succeed(`the sync took longer than ${Duration.format(settings.deadline)}`);
      },
    }),
    Effect.map((answer) => {
      if (Predicate.isString(answer)) {
        return DecisionSchema.cases.Context.make({
          text: staleIndexContext(root, answer, manager.exec),
        });
      }

      return answer;
    }),
  );
});

/**
 * Answers a call of `codegraph_explore` that reads the index of the checkout at `root`, the agent's own: refused, with
 * how to install, where the checkout has no `codegraph` to build that index with; else answered by `syncedExplore`.
 */
const ownIndexExplore = Effect.fnUntraced(function* (root: string, settings: CodeGraphSettings) {
  const { installed, manager } = yield* installedIn(root, settings);

  return yield* Option.match(installed, {
    onNone: () => {
      return Effect.succeed(
        refuse(
          uninstalledRefusal(root, settings.bin, {
            exec: manager.exec,
            install: Option.getOrElse(settings.installCommand, Function.constant(manager.install)),
          }),
        ),
      );
    },
    onSome: (bin) => {
      return syncedExplore({
        bin,
        manager,
        root,
        settings,
      });
    },
  });
});

/**
 * Answers a call of `codegraph_explore`. Its MCP server answers from the index of the checkout the session started in
 * (`CLAUDE_PROJECT_DIR`), and from the nearest index at or above the call's `projectPath` where it gives one. A call
 * from that checkout is let through. A call from an agent in another checkout, such as a git worktree, is refused
 * unless its `projectPath` lies in that checkout, which then needs its own index (`ownIndexExplore`).
 */
const exploreDecision = Effect.fnUntraced(function* (input: ExploreCall, settings: CodeGraphSettings) {
  const path = yield* Path.Path;
  const root = yield* sessionCheckoutRoot(input);
  const served = yield* repositoryRoot(Option.some(input.cwd));

  if (served === root) {
    return ALLOW;
  }

  const projectPath = projectPathOf(path, input);

  const pointed = Option.exists(projectPath, (folder) => {
    return liesWithin(path, folder, root);
  });

  if (!pointed) {
    return refuse(otherCheckoutRefusal(served, root));
  }

  return yield* ownIndexExplore(root, settings);
});

/**
 * The codegraph Policy's rule for the given options. At a session start, it syncs the CodeGraph index of the checkout
 * the session works in and adds the context that tells the agent to ask CodeGraph first; a sync that cannot be run,
 * that a signal ends, that crashes or that outlasts its deadline says why and how to sync by hand. On a call of
 * `codegraph_explore`, it keeps an agent in another checkout than the session's, such as a git worktree, to that
 * checkout's own index (`exploreDecision`).
 */
export const codeGraphRule = (options: CodeGraphOptions): RuleRun => {
  const settings = codeGraphSettings(options);

  const atSessionStart = sessionStartRule(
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

  return (input) => {
    if (HookInputSchema.guards.PreToolUse(input)) {
      return exploreDecision(input, settings);
    }

    return atSessionStart(input);
  };
};
