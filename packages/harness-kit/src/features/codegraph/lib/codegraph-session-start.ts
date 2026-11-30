import { Array, Effect, Match, Path } from 'effect';

import { syncCodeGraph, type SyncOutcome } from '#src/features/codegraph/api/codegraph-sync.ts';
import { type CodeGraphOptions, CodeGraphOptionsSchema, type CodeGraphSettings, codeGraphSettings, skippedContext, syncedContext, unsyncedContext } from '#src/features/codegraph/model/codegraph-context.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { sessionStartRule } from '#src/features/session/lib/session-start-check.ts';
import { SESSION_START_TIMEOUT, sessionStartTimeout } from '#src/features/session/model/session-start-deadline.ts';

/**
 * The contexts once the sync of the repository at `root` ended as it did: the "ask CodeGraph first" context for a
 * synced index unless the settings turn it off, the one-line note for a skipped one.
 */
const outcomeContexts = (root: string, settings: CodeGraphSettings) => {
  return Match.type<SyncOutcome>().pipe(
    Match.withReturnType<readonly string[]>(),
    Match.when('skipped', () => {
      return [skippedContext(root, settings.bin, settings.installCommand)];
    }),
    Match.when('synced', () => {
      if (!settings.context) {
        return Array.empty<string>();
      }

      return [syncedContext(root)];
    }),
    Match.exhaustive,
  );
};

/**
 * Syncs the CodeGraph index of the checkout at `root` and returns the contexts for the session; a sync that exits with
 * an error adds the context that says how to sync by hand.
 */
export const codeGraphContexts = Effect.fn('codeGraphContexts')(function* (root: string, settings: CodeGraphSettings) {
  const path = yield* Path.Path;

  return yield* syncCodeGraph(path.resolve(root, settings.bin), root).pipe(
    Effect.map(outcomeContexts(root, settings)),
    Effect.catchTag('CodeGraphSyncFailed', (failure) => {
      const contexts: readonly string[] = [unsyncedContext(root, failure.message, settings.context)];

      return Effect.succeed(contexts);
    }),
  );
});

/**
 * The codegraph Policy's rule for the given options: at a session start, syncs the CodeGraph index of the checkout the
 * session works in and adds the context that tells the agent to ask CodeGraph first. A sync that cannot be run, that
 * a signal ends, that crashes or that outlasts its deadline says why and how to sync by hand.
 */
const codeGraphRule = (options: CodeGraphOptions): PolicyRule => {
  const settings = codeGraphSettings(options);

  return {
    events: ['SessionStart'],
    run: sessionStartRule(
      {
        check: (root) => {
          return codeGraphContexts(root, settings);
        },
        unchecked: (root, reason) => {
          return unsyncedContext(root, reason, settings.context);
        },
      },
      settings.deadline,
    ),
  };
};

/**
 * The constructor `codegraph`: `{ "use": "codegraph", "id": "codegraph", "options": { "bin":
 * "node_modules/.bin/codegraph" } }` syncs, at a session start, the CodeGraph index of the checkout the session works
 * in (the payload's `cwd`, so the worktree for an agent in one) and adds the context that tells the agent to ask
 * CodeGraph first. A checkout without the `codegraph` command skips the sync with a one-line note that names the
 * install command, and a sync that fails or outlasts its deadline says why and how to sync by hand. Its timeout covers
 * the deadline its options give. It fails open, and no change of its options loosens a guardrail, since it guards
 * nothing.
 */
export const CODEGRAPH_CONSTRUCTOR = policyConstructor({
  failMode: 'open',
  loosenings: () => {
    return Array.empty<string>();
  },
  make: codeGraphRule,
  name: PolicyConstructorNameSchema.make('codegraph'),
  options: CodeGraphOptionsSchema,
  timeout: SESSION_START_TIMEOUT,
  timeoutOf: (options) => {
    return sessionStartTimeout(codeGraphSettings(options).deadline);
  },
});
