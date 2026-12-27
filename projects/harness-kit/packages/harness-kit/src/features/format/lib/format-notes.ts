import { Console, Effect, Function, Option } from 'effect';

import { tellAgent } from '#src/features/hook/lib/agent-notes.ts';
import { missingProgramText } from '#src/features/project-tool/model/missing-program.ts';
import type { ToolProgramMissing } from '#src/features/project-tool/model/project-tool-failures.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import type { SessionCall } from '#src/features/session/api/state-entry.ts';

/**
 * A note as it is read, led by the Policy it comes from.
 */
const noteText = (note: string) => {
  return `format-on-edit: ${note}`;
};

/**
 * Writes a skip note on standard error, for whoever reads Claude Code's debug log to find out why a file was not
 * formatted: of a hook that exits with 0 Claude Code shows it nowhere else, and hands the agent none of it.
 */
export const skipNote = (note: string) => {
  return Console.error(noteText(note));
};

/**
 * The folder of the session state that holds an entry for each missing program the agent was told of.
 */
const MISSING_FORMATTERS = 'missing-formatters';

/**
 * Whether the call is the first of its session to miss the program in the checkout the folder lies in (the folder
 * itself outside one): each checkout has an install of its own, and an agent in a linked worktree shares the session of
 * the one that started it. Of calls at once, one is the first. Where the session state gives no answer, none is, which
 * is logged at the debug level (`missing_formatter_claim_failed`, with the problem): the note then goes to standard
 * error, never to the agent at every edit.
 */
const isFirstMiss = Effect.fnUntraced(
  function* (call: SessionCall, root: string, program: string) {
    const sessionState = yield* SessionState;
    const checkout = yield* sessionState.checkout(root);

    const place = Option.match(checkout, {
      onNone: Function.constant(root),
      onSome: (found) => {
        return found.root;
      },
    });

    const entry = yield* sessionState.keyed(MISSING_FORMATTERS, `${program}\n${place}`);

    return yield* sessionState.once(call, entry);
  },
  Effect.tapError((error) => {
    return Effect.logDebug('missing_formatter_claim_failed').pipe(
      Effect.annotateLogs({
        problem: error.message,
      }),
    );
  }),
  Effect.orElseSucceed(Function.constFalse),
);

/**
 * Notes that a formatter is not installed, with its hint: for the agent the first time ({@link isFirstMiss}), who can
 * install it, and on standard error after that, since every edit would say the same.
 */
export const noteMissing = Effect.fnUntraced(function* (call: SessionCall, root: string, missing: ToolProgramMissing) {
  const note = missingProgramText(missing, 'the edited file was not formatted');

  if (yield* isFirstMiss(call, root, missing.program)) {
    yield* tellAgent(noteText(note));

    return;
  }

  yield* skipNote(note);
});
