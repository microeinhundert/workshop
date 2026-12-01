import { Schema } from 'effect';

import { UnresolvedItemsSchema } from '#src/features/hook/model/unresolved-question.ts';

/**
 * What a Policy answers for one hook call; build one with `DecisionSchema.cases.<Case>.make({ … })`.
 *
 * - `Allow`: no objection.
 * - `Deny`: refuse the tool call or the prompt; `reason` says what is wrong and `fix` the exact command or step that clears it.
 * - `Ask`: let the user confirm the tool call; `reason` says what to weigh. A guard that asks because it cannot resolve
 *   a Bash call adds what it could not resolve (`unresolved`), so that the questions of several guards merge into one.
 * - `Context`: text for the agent's context, such as a session-start notice.
 * - `BlockStop`: keep the agent working instead of stopping; `reason` and `fix` as for `Deny`.
 *
 * The dispatcher merges the Decisions of every matching Policy into one `Verdict`, and the codec answers Claude Code
 * with it in the way each event takes.
 */
export const DecisionSchema = Schema.TaggedUnion({
  Allow: {},
  Ask: {
    reason: Schema.NonEmptyString,
    unresolved: Schema.optionalKey(UnresolvedItemsSchema),
  },
  BlockStop: {
    fix: Schema.NonEmptyString,
    reason: Schema.NonEmptyString,
  },
  Context: {
    text: Schema.NonEmptyString,
  },
  Deny: {
    fix: Schema.NonEmptyString,
    reason: Schema.NonEmptyString,
  },
});

/**
 * A Policy's answer for one hook call.
 */
export type Decision = typeof DecisionSchema.Type;
