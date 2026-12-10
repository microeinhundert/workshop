import { Schema } from 'effect';

import { UnresolvedItemsSchema } from '#src/features/hook/model/unresolved-question.ts';

/**
 * The facts of a refusal, by the placeholder's name without braces.
 */
export type Facts = { readonly [Name in string]: string };

/**
 * The facts of a refusal that an entry's `hint` may name as placeholders, by the placeholder's name without braces, as
 * the Policy that refuses documents them (`key` for `tracker-fields`).
 */
const FactsSchema = Schema.Record(Schema.String, Schema.String)
  .annotate({
    description: "The facts of the refusal an entry's `hint` may name as placeholders, by name without braces.",
    examples: [{ key: 'OPS-12' }],
  })
  .pipe(Schema.optionalKey);

/**
 * Whether the fix is written by an option of the Policy itself (a `hint` or `message` it takes), which an entry's
 * `hint` does not replace.
 */
const OwnFixSchema = Schema.Boolean.annotate({
  description: "Whether an option of the Policy itself wrote the fix, so that an entry's `hint` does not replace it.",
}).pipe(Schema.optionalKey);

/**
 * What a Policy answers for one hook call; build one with `DecisionSchema.cases.<Case>.make({ … })`.
 *
 * - `Allow`: no objection.
 * - `Deny`: refuse the tool call or the prompt; `reason` says what is wrong and `fix` the exact command or step that
 *   clears it.
 * - `Ask`: let the user confirm the tool call; `reason` says what to weigh. A guard that asks because it cannot resolve
 *   a Bash call adds what it could not resolve (`unresolved`), so that the questions of several guards merge into one.
 * - `Context`: text for the agent's context, such as a session-start notice.
 * - `BlockStop`: keep the agent working instead of stopping; `reason` and `fix` as for `Deny`.
 *
 * A `Deny` or `BlockStop` may carry `facts` (placeholders an entry's `hint` fills) and `ownFix` (the Policy's own
 * option wrote the fix, which an entry's `hint` leaves alone).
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
    facts: FactsSchema,
    fix: Schema.NonEmptyString.annotate({
      description: 'The exact command or step that clears what keeps the agent from stopping.',
      examples: ['Run `npm run test` and fix the failures.'],
    }),
    ownFix: OwnFixSchema,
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
    facts: FactsSchema,
    fix: Schema.NonEmptyString.annotate({
      description: 'The exact command or step that clears what the Policy objects to.',
      examples: ['Create a branch first with `git switch -c fix-checkout-total`.'],
    }),
    ownFix: OwnFixSchema,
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

/**
 * The `ownFix` field of a refusal whose fix a Policy's own option wrote: set when `written`, absent otherwise, as the
 * refusal's constructor takes it.
 */
export const ownFixWhen = (written: boolean) => {
  if (written) {
    return {
      ownFix: true,
    };
  }

  return {};
};
