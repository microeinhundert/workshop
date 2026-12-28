import { Clock, Effect, Option, pipe } from 'effect';

import type { ConstructedEntry } from '#src/features/config/model/policy-constructor.ts';
import { takeMark } from '#src/features/format/api/shell-mark-store.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { Verdict } from '#src/features/hook/model/verdict.ts';
import { callCheckout } from '#src/features/project/lib/call-checkout.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';

/**
 * The id Claude Code gives a tool call, if it sends one; none for any other call.
 */
export const toolUseOf = (input: HookInput) => {
  return pipe(
    Option.liftPredicate(input, HookInputSchema.isAnyOf(['PostToolUse', 'PreToolUse'])),
    Option.flatMap((call) => {
      return call.toolUseId;
    }),
  );
};

/**
 * Marks the working copy a `Bash` call runs in (`callCheckout`) before it, for the files it writes to be told after it
 * (`writtenSince`); not for a call the Verdict refuses, which never runs. A call the Verdict asks the user about is
 * marked, since it runs once they allow it; the mark of one they decline is dropped by a later call (`takeMark`).
 * Nothing outside a working copy.
 */
export const markWorkingCopy = (entry: ConstructedEntry) => {
  return Effect.fnUntraced(function* (input: HookInput, verdict: Verdict) {
    if (Option.isSome(verdict.denial)) {
      return;
    }

    const { root } = yield* PolicyRoot;
    const checkout = yield* callCheckout(root, input.cwd);

    if (Option.isNone(checkout)) {
      return;
    }

    const time = yield* Clock.currentTimeMillis;

    yield* takeMark(input, {
      checkout: checkout.value,
      cwd: input.cwd,
      folder: root,
      policy: entry.id,
      time,
      toolUse: toolUseOf(input),
    });
  });
};
