import { DigitsNumberSchema } from '@microeinhundert/effect-kit';
import { Array, Clock, Duration, Effect, Function, Option, Result, Schema } from 'effect';

import { hasIndex } from '#src/features/codegraph/api/codegraph-build.ts';
import { syncClearingStaleLock } from '#src/features/codegraph/api/codegraph-sync.ts';
import { installedIn } from '#src/features/codegraph/lib/codegraph-index.ts';
import { heldBy } from '#src/features/codegraph/model/codegraph-context.ts';
import { LockLookSchema } from '#src/features/codegraph/model/codegraph-lock.ts';
import type { CodeGraphSettings } from '#src/features/codegraph/model/codegraph-options.ts';
import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { checkWithin, sessionCheckoutRoot } from '#src/features/session/lib/session-start-check.ts';
import { sessionTouches } from '#src/features/session/lib/touches.ts';
import { stateName } from '#src/features/session/model/state-name.ts';

/**
 * The folder of the session state that holds each codegraph entry's record of its last sync at a stop.
 */
const MARKERS = 'codegraph-stop-sync';

/**
 * The name of an entry's record in the session state.
 */
const markerOf = (entry: ConstructedEntry) => {
  return `${MARKERS}/${stateName(entry.id)}`;
};

/**
 * Reads a record as the time of a sync in milliseconds: digits only, as {@link claimSync} writes it.
 */
const decodeRecord = Schema.decodeOption(DigitsNumberSchema);

/**
 * Whether the last sync at a stop, recorded as the time it began in milliseconds, lies within the debounce time of
 * `now`; a record that is not a time, or lies after `now`, counts as none.
 */
const isDebounced = (recorded: Option.Option<string>, now: number, settings: CodeGraphSettings) => {
  return Option.exists(Option.flatMap(recorded, decodeRecord), (last) => {
    return last <= now && Duration.isLessThan(Duration.millis(now - last), settings.debounce);
  });
};

/**
 * Syncs the index of the checkout at `root` with the `codegraph` of the settings, where the checkout has both the
 * command and an index; one without either is left to the session start, which skips or builds. What a sync that exits
 * with an error printed, if it did; none otherwise.
 */
const syncCheckout = Effect.fnUntraced(function* (root: string, settings: CodeGraphSettings) {
  const { installed } = yield* installedIn(root, settings);

  if (Option.isNone(installed) || !(yield* hasIndex(root))) {
    return Option.none<string>();
  }

  return yield* syncClearingStaleLock(installed.value, root).pipe(
    Effect.as(Option.none<string>()),
    Effect.catchTag('CodeGraphSyncUnresolved', ({ failure, lock }) => {
      return Effect.succeedSome(
        LockLookSchema.match(lock, {
          Gone: () => {
            return failure.message;
          },
          Held: ({ pid }) => {
            return `the index is ${heldBy(pid)}`;
          },
          Unknown: () => {
            return failure.message;
          },
        }),
      );
    }),
  );
});

/**
 * Claims the sync at this stop: false when the last sync at a stop began within the debounce time, else records the
 * time, before the sync, so a sync that fails or outlasts its deadline is not retried at every stop, and returns true.
 */
const claimSync = Effect.fnUntraced(function* (input: HookInput, entry: ConstructedEntry, settings: CodeGraphSettings) {
  const sessionState = yield* SessionState;
  const now = yield* Clock.currentTimeMillis;
  const recorded = yield* sessionState.read(input, markerOf(entry));

  if (isDebounced(recorded, now, settings)) {
    return false;
  }

  yield* sessionState.write(input, markerOf(entry), `${now}`);

  return true;
});

/**
 * Syncs the checkout's index under the deadline of the settings ({@link syncCheckout}) and logs what keeps it from
 * finishing (`codegraph_stop_sync_failed`, with the reason as `problem`).
 */
const syncAndLog = Effect.fnUntraced(function* (root: string, settings: CodeGraphSettings) {
  const synced = yield* checkWithin(syncCheckout(root, settings), settings.deadline);

  const failure = Result.match(synced, {
    onFailure: Option.some,
    onSuccess: Function.identity,
  });

  if (Option.isSome(failure)) {
    yield* Effect.logWarning('codegraph_stop_sync_failed').pipe(
      Effect.annotateLogs({
        problem: failure.value,
        root,
      }),
    );
  }
});

/**
 * The rule of the codegraph Policy at a stop of the main agent, run with `syncAtStop`: when the session touched the
 * checkout it works in (a Touch of its root) and no sync at a stop began within the debounce time ({@link claimSync}),
 * it syncs the checkout's index ({@link syncAndLog}), so the next session or subagent reads the index current where no
 * CodeGraph MCP server watched the edits. The stop is always allowed: a sync that cannot be run is logged and nothing
 * more.
 */
export const codeGraphStopSync = (settings: CodeGraphSettings, entry: ConstructedEntry) => {
  return Effect.fn('codeGraphStopSync')(function* (input: HookInput) {
    if (!settings.syncAtStop) {
      return DecisionSchema.cases.Allow.make({});
    }

    const root = yield* sessionCheckoutRoot(input);
    const touches = yield* sessionTouches(input);

    const touched = Array.some(touches, (touch) => {
      return touch.root === root;
    });

    if (touched && (yield* claimSync(input, entry, settings))) {
      yield* syncAndLog(root, settings);
    }

    return DecisionSchema.cases.Allow.make({});
  });
};
