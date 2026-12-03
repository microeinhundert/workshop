import { Array, pipe, Schema } from 'effect';

/**
 * What a guard asks the user about when it cannot resolve what a Bash call writes or runs: each construct it could not
 * resolve, as the question lists it, and what it guards. The dispatcher merges the questions of several guards about
 * one call into one (`mergeDecisions`).
 */
export const UnresolvedItemsSchema = Schema.Struct({
  guarded: Schema.NonEmptyString.annotate({
    description: 'What the guard protects, as the question names it.',
    examples: ['the protected files'],
  }),
  items: Schema.NonEmptyString.annotate({
    examples: ['$(cat target.txt)'],
  })
    .pipe(Schema.NonEmptyArray)
    .annotate({
      description: 'Each construct of the command the guard could not resolve, as the question lists it.',
    }),
});

/**
 * What a guard could not resolve about a Bash call, and what it guards.
 */
export type UnresolvedItems = typeof UnresolvedItemsSchema.Type;

/**
 * How many unresolved constructs a question lists before it counts the rest.
 */
const LISTED_UNRESOLVED = 4;

/**
 * The question about the constructs one or more guards could not resolve: the first few, then how many more, and what
 * the guards guard. A guard lets a Bash call through on its own only when every write it can make resolves to a
 * literal path outside what it guards and the command evaluates no data as code.
 */
export const unresolvedQuestionText = ({ guarded, items }: UnresolvedItems) => {
  const rest = items.length - LISTED_UNRESOLVED;
  const more = rest > 0 ? [`${rest} more`] : [];
  const listed = [...Array.take(items, LISTED_UNRESOLVED), ...more];

  return `harness-kit cannot tell what this command writes or runs: ${Array.join(listed, '; ')}. It lets a Bash call through on its own only when every write resolves to a literal path outside ${guarded} and the command runs no data as code, so it asks you: allow it only if none of this touches ${guarded}.`;
};

/**
 * The questions of several guards about one Bash call as one: every construct listed once, in the order the guards
 * name them, and everything they guard.
 */
export const mergedUnresolved = (all: readonly [UnresolvedItems, ...UnresolvedItems[]]): UnresolvedItems => {
  return {
    guarded: pipe(
      all,
      Array.map(({ guarded }) => {
        return guarded;
      }),
      Array.dedupe,
      Array.join(', '),
    ),
    items: pipe(
      all,
      Array.flatMap(({ items }) => {
        return items;
      }),
      Array.dedupe,
    ),
  };
};
