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
    reason: Schema.NonEmptyString.annotate({
      description: 'What the user is asked to weigh before confirming the tool call.',
      examples: ['This command pushes to a protected branch.'],
    }),
    unresolved: UnresolvedItemsSchema.annotate({
      description: 'What a guard could not resolve about a Bash call, so that the questions of several guards merge into one; none when the guard resolved the call.',
    }).pipe(Schema.optionalKey),
  },
  BlockStop: {
    fix: Schema.NonEmptyString.annotate({
      description: 'The exact command or step that clears what keeps the agent from stopping.',
      examples: ['Run `npm run test` and fix the failures.'],
    }),
    reason: Schema.NonEmptyString.annotate({
      description: 'Why the agent must keep working instead of stopping.',
      examples: ['The tests of the changed files have not run.'],
    }),
  },
  Context: {
    text: Schema.NonEmptyString.annotate({
      description: "The text added to the agent's context, such as a session-start notice.",
      examples: ['The repository follows docs/conventions.md.'],
    }),
  },
  Deny: {
    fix: Schema.NonEmptyString.annotate({
      description: 'The exact command or step that clears what the Policy objects to.',
      examples: ['Create a branch first with `git switch -c fix-checkout-total`.'],
    }),
    reason: Schema.NonEmptyString.annotate({
      description: 'What is wrong with the tool call or the prompt.',
      examples: ['Committing on `main` is not allowed.'],
    }),
  },
}).annotate({
  description: 'What a Policy answers for the hook call, tagged by `_tag`: `Allow`, `Ask`, `BlockStop`, `Context` or `Deny`.',
});

/**
 * A Policy's answer for one hook call.
 */
export type Decision = typeof DecisionSchema.Type;
