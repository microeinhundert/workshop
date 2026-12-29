import { Array, Duration, Effect, Option, Path, pipe } from 'effect';

import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { EDITING_TOOLS } from '#src/features/protection/model/editing-tools.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import type { SessionCall } from '#src/features/session/api/state-entry.ts';
import { agentStateName } from '#src/features/session/model/state-name.ts';
import { decodeTouch, encodeTouch, type Touch } from '#src/features/session/model/touch.ts';
import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';

/**
 * The folder of the session state that holds its Touches, one entry each.
 */
const TOUCHES = 'touches';

/**
 * How long recording a Touch may take: a few small file reads and one write.
 */
const TOUCH_TIMEOUT = Duration.seconds(2);

/**
 * A call that touches a branch: its session, and the subagent it comes from, if any.
 */
type TouchingCall = Partial<Pick<HookInput, 'agentId'>> & SessionCall;

/**
 * The folders a call's Touches are recorded in, in that order: its session's, and for a call of a subagent the
 * subagent's own beside it, by which the subagent's stop is judged.
 */
const touchLists = ({ agentId = Option.none() }: TouchingCall) => {
  return Array.dedupe([TOUCHES, agentStateName(TOUCHES, agentId)]);
};

/**
 * Records that the call's session touched the branch checked out in the working copy the given folder lies in, and
 * returns the Touch; records nothing outside a repository or on a detached `HEAD`. A Touch is one state entry named by
 * its text (`SessionState.keyed`), so recording it again, or from two hooks at once, keeps one. A Touch of a subagent
 * is recorded as that subagent's too.
 */
export const recordTouch = Effect.fn('recordTouch')(function* (call: TouchingCall, folder: string) {
  const sessionState = yield* SessionState;
  const checkout = yield* sessionState.checkout(folder);

  const touch = Option.flatMap(checkout, (found) => {
    return Option.map(found.branch, (branch): Touch => {
      return {
        branch,
        root: found.root,
      };
    });
  });

  if (Option.isNone(touch)) {
    return touch;
  }

  const text = yield* encodeTouch(touch.value);

  // One after the other, so a subagent's list that cannot be written leaves the session's Touch in place.
  yield* Effect.forEach(
    touchLists(call),
    Effect.fnUntraced(function* (list) {
      const entry = yield* sessionState.keyed(list, text);
      yield* sessionState.write(call, entry, text);
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );

  return touch;
});

/**
 * The Touches in a folder of the session state; an entry that is no Touch is skipped.
 */
const listedTouches = Effect.fnUntraced(function* (call: SessionCall, folder: string) {
  const sessionState = yield* SessionState;
  const texts = yield* sessionState.list(call, folder);

  const touches = yield* Effect.forEach(
    texts,
    (text) => {
      return Effect.option(decodeTouch(text));
    },
    {
      concurrency: 'unbounded',
    },
  );

  return Array.getSomes(touches);
});

/**
 * Every Touch the call's session recorded, those of its subagents included.
 */
export const sessionTouches = Effect.fn('sessionTouches')(function* (call: SessionCall) {
  return yield* listedTouches(call, TOUCHES);
});

/**
 * Every Touch the subagent of the given call recorded itself, without those of its session and of other subagents; the
 * session's where the call names no agent.
 */
export const subagentTouches = Effect.fn('subagentTouches')(function* (call: Pick<HookInput, 'agentId'> & SessionCall) {
  return yield* listedTouches(call, agentStateName(TOUCHES, call.agentId));
});

/**
 * The reader of the folders a command line commits in, with the shell parser it reads a command line by, loaded on the
 * first finished Bash call, so no other hook call loads the parser for it.
 */
const commitReader = loadChunk(() => {
  return import('#src/features/session/model/commit-places.ts');
});

/**
 * The folders a finished tool call touched: the folder of the file an edit tool changed (by its `file_path` or
 * `notebook_path`, relative to the call's folder), or each folder a Bash command ran `git commit` in.
 */
const touchedFolders = Effect.fnUntraced(function* (input: HookInput) {
  const path = yield* Path.Path;
  const call = Option.liftPredicate(input, HookInputSchema.isAnyOf(['PostToolUse']));

  const command = pipe(
    call,
    Option.filter((finished) => {
      return finished.toolName === 'Bash';
    }),
    Option.flatMap((finished) => {
      return finished.toolInput.command;
    }),
  );

  if (Option.isSome(command)) {
    const { commitFolders } = yield* commitReader;

    return commitFolders(command.value, input.cwd);
  }

  const file = Option.flatMap(call, (finished) => {
    return Option.orElse(finished.toolInput.filePath, () => {
      return finished.toolInput.notebookPath;
    });
  });

  return Option.match(file, {
    onNone: Array.empty<string>,
    onSome: (edited) => {
      return [path.dirname(path.resolve(input.cwd, edited))];
    },
  });
});

/**
 * Records the Touches of a finished tool call: the branch of each working copy it touched. The call is always allowed.
 */
const recordCallTouches = Effect.fn('recordCallTouches')(function* (input: HookInput) {
  const folders = yield* touchedFolders(input);

  yield* Effect.forEach(
    folders,
    (folder) => {
      return recordTouch(input, folder);
    },
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );

  return DecisionSchema.cases.Allow.make({});
});

/**
 * The Policy that records Touches, for stop checks to judge: after every edit tool (`Edit`, `MultiEdit`,
 * `NotebookEdit`, `Write`) the branch the edited file lies on, and after a Bash command that runs `git commit` (read by
 * the shell parser, `commitFolders`) the branch of each working copy it commits in. It never objects and fails open, so
 * a Touch it cannot record only spares the session a stop check.
 */
export const touchPolicy: Policy<Path.Path | SessionState> = {
  events: ['PostToolUse'],
  failMode: 'open',
  id: PolicyIdSchema.make('touches'),
  run: recordCallTouches,
  timeout: TOUCH_TIMEOUT,
  tools: [...EDITING_TOOLS, 'Bash'],
};
