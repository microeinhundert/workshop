import { Array, Effect, Function, Option, Path, pipe, Result } from 'effect';

import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { callWrites, type ToolUse, WRITE_MARKER } from '#src/features/protection/lib/tool-call-writes.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import type { SessionCall } from '#src/features/session/api/state-entry.ts';

/**
 * The folder of the session state that holds the files the session wrote, one entry each: the file's absolute path.
 */
const WRITES = 'writes';

/**
 * The entry that shows the session's record of written files began: written by the first finished call the record
 * watches, so a session whose record never began (the kit was installed mid-session) is told from one that wrote
 * nothing.
 */
const BEGUN = 'writes-begun';

/**
 * Records the files as written by the call's session, each as one state entry named by its path
 * (`SessionState.keyed`), so recording a file again keeps one, and then notes that the record began, once
 * (`SessionState.once`): after the entries, so a call that reads the record as begun finds the files of the call that
 * began it, and a first call whose entries could not be written leaves the record not begun.
 */
export const recordWrites = Effect.fn('recordWrites')(function* (call: SessionCall, files: readonly string[]) {
  const sessionState = yield* SessionState;

  yield* Effect.forEach(
    files,
    (file) => {
      return Effect.flatMap(sessionState.keyed(WRITES, file), (entry) => {
        return sessionState.write(call, entry, file);
      });
    },
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );

  yield* sessionState.once(call, BEGUN);
});

/**
 * The absolute paths of the files the call's session wrote; none when its record never began, which is a session the
 * kit did not watch from its start and says nothing of what it wrote.
 */
export const sessionWrites = Effect.fn('sessionWrites')(function* (call: SessionCall) {
  const sessionState = yield* SessionState;
  const begun = yield* sessionState.read(call, BEGUN);

  if (Option.isNone(begun)) {
    return Option.none<readonly string[]>();
  }

  const files = yield* sessionState.list(call, WRITES);

  return Option.some(files);
});

/**
 * The absolute paths a finished tool call wrote: the file an edit tool changed, or each file a Bash command writes, as
 * `shellWrites` reads them (a pattern the shell expands and a target it cannot resolve are left out). A Bash command
 * with no word that may write is not read.
 */
const writtenPaths = Effect.fnUntraced(function* (call: ToolUse) {
  const path = yield* Path.Path;

  const mayWrite = Option.exists(call.toolInput.command, (text) => {
    return WRITE_MARKER.test(text);
  });

  if (call.toolName === 'Bash' && !mayWrite) {
    return [];
  }

  const found = yield* callWrites(call);

  return pipe(
    [...found.writes, ...found.resolved],
    Array.filterMap((write) => {
      return Result.liftPredicate(write.path, path.isAbsolute, Function.constVoid);
    }),
    Array.dedupe,
  );
});

/**
 * Records the files a finished tool call wrote (`writtenPaths`), and that the record began, whatever the call wrote.
 */
export const recordCallWrites = Effect.fn('recordCallWrites')(function* (input: HookInput) {
  const call = Option.liftPredicate(input, HookInputSchema.isAnyOf(['PostToolUse']));

  if (Option.isNone(call)) {
    return;
  }

  const files = yield* writtenPaths(call.value);

  yield* recordWrites(input, files);
});
