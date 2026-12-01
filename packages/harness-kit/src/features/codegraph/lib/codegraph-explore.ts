import { Duration, Effect, Exit, Function, Option, Path, Result, Schema } from 'effect';

import { hasIndex, syncLockOf } from '#src/features/codegraph/api/codegraph-build.ts';
import { syncIndex, syncIndexAlone } from '#src/features/codegraph/api/codegraph-sync.ts';
import { type CodeGraphCheckout, installedIn, pendingBuild } from '#src/features/codegraph/lib/codegraph-index.ts';
import { SYNC_LOCK_STALE_AFTER } from '#src/features/codegraph/model/codegraph-build.ts';
import { busyIndexContext, type CodeGraphSettings, type ExploreRefusal, otherCheckoutRefusal, staleIndexContext, uncheckedRefusal, unindexedRefusal, uninstalledRefusal } from '#src/features/codegraph/model/codegraph-context.ts';
import type { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { repositoryRoot } from '#src/features/project/api/repository-root.ts';
import { findCheckout } from '#src/features/session/api/git-checkout.ts';
import { checkWithin, sessionCheckoutRoot } from '#src/features/session/lib/session-start-check.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';

/**
 * How long the look for the index of a checkout whose check could not finish may take, a single `stat`.
 */
const INDEX_CHECK_BOUND = Duration.seconds(1);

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
 * Reads the `projectPath` of a call of `codegraph_explore`, where it gives one as text.
 */
const decodeProjectPath = Schema.decodeUnknownOption(
  Schema.Struct({
    projectPath: Schema.String,
  }),
);

/**
 * Whether a call of `codegraph_explore` gives a `projectPath` that, resolved against the agent's `cwd`, lies in the
 * checkout at `root`.
 */
const pointsInto = (path: Path.Path, input: ExploreCall, root: string) => {
  return Option.exists(decodeProjectPath(input.toolInput.raw), ({ projectPath }) => {
    return liesWithin(path, path.resolve(input.cwd, projectPath), root);
  });
};

/**
 * Syncs the index of the checkout at `root` with `bin` under the sync lock in the kit's folder of its `gitDir`: false
 * when another call's sync holds it and this one skipped its own.
 */
const syncUnderLock = Effect.fnUntraced(function* (bin: string, root: string, gitDir: string) {
  const file = yield* syncLockOf(gitDir);

  return yield* syncIndexAlone(bin, root, {
    file,
    staleAfter: SYNC_LOCK_STALE_AFTER,
  });
});

/**
 * Syncs the index of the checkout, which no MCP server watches, unless another call's sync of it runs: in a git
 * checkout, the sync holds the lock beside the build log ({@link syncIndexAlone}): false when another call's sync
 * holds it and this one skipped its own.
 */
const lockedSync = Effect.fnUntraced(function* ({ bin, root }: CodeGraphCheckout) {
  const found = yield* findCheckout(root);

  return yield* Option.match(found, {
    onNone: () => {
      return Effect.as(syncIndex(bin, root), true);
    },
    onSome: ({ gitDir }) => {
      return syncUnderLock(bin, root, gitDir);
    },
  });
});

/**
 * Answers a call of `codegraph_explore` for the checkout at `root`, which has the `codegraph` command `bin`: refused
 * while its index is missing or being built, which this call starts in the background where none runs; else let
 * through once its index is synced ({@link lockedSync}), or, where the sync fails, with a context that says how to sync
 * by hand.
 */
const syncedExplore = Effect.fnUntraced(function* (checkout: CodeGraphCheckout) {
  const { manager, root } = checkout;
  const pending = yield* pendingBuild(checkout);

  if (Option.isSome(pending)) {
    return refuse(unindexedRefusal(root, pending.value, manager.exec));
  }

  return yield* lockedSync(checkout).pipe(
    Effect.map((synced) => {
      if (!synced) {
        return DecisionSchema.cases.Context.make({
          text: busyIndexContext(root),
        });
      }

      return ALLOW;
    }),
    Effect.catchTag('CodeGraphSyncFailed', (failure) => {
      return Effect.succeed(
        DecisionSchema.cases.Context.make({
          text: staleIndexContext(root, failure.message, Option.some(manager.exec)),
        }),
      );
    }),
  );
});

/**
 * The answer to a call of `codegraph_explore` for the checkout at `root` whose check could not finish, for the given
 * reason: let through with a context that says how to sync by hand where the checkout has an index; refused where it
 * has none, or where that cannot be told within {@link INDEX_CHECK_BOUND} (a failure, a defect, a hang), since the call
 * would read another checkout's index.
 */
const uncheckedExplore = Effect.fnUntraced(function* (root: string, reason: string) {
  const indexed = yield* hasIndex(root).pipe(Effect.timeout(INDEX_CHECK_BOUND), Effect.exit);

  if (!Exit.isSuccess(indexed) || !indexed.value) {
    return refuse(uncheckedRefusal(root, reason));
  }

  return DecisionSchema.cases.Context.make({
    text: staleIndexContext(root, reason, Option.none()),
  });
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
 * Answers a call of `codegraph_explore` for the checkout at `root` as `ownIndexExplore` does, under the Policy's
 * deadline; a check that cannot finish answers as `uncheckedExplore` says.
 */
const checkedExplore = Effect.fnUntraced(function* (root: string, settings: CodeGraphSettings) {
  const checked = yield* checkWithin(ownIndexExplore(root, settings), settings.deadline);

  return yield* Result.match(checked, {
    onFailure: (reason) => {
      return uncheckedExplore(root, reason);
    },
    onSuccess: Effect.succeed,
  });
});

/**
 * Answers a call of `codegraph_explore`. Its MCP server answers from the index of the checkout the session started in
 * (`CLAUDE_PROJECT_DIR`), and from the nearest index at or above the call's `projectPath` where it gives one. A call
 * from that checkout is let through. A call from an agent in another checkout, such as a git worktree, is refused
 * unless its `projectPath` lies in that checkout, which then needs its own index (`checkedExplore`).
 */
export const exploreDecision = Effect.fnUntraced(function* (input: ExploreCall, settings: CodeGraphSettings) {
  const path = yield* Path.Path;
  const root = yield* sessionCheckoutRoot(input);
  const served = yield* repositoryRoot(Option.some(input.cwd));

  if (served === root) {
    return ALLOW;
  }

  if (!pointsInto(path, input, root)) {
    return refuse(otherCheckoutRefusal(served, root));
  }

  return yield* checkedExplore(root, settings);
});
