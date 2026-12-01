import { Array, Filter, Option, pipe, Predicate, Result } from 'effect';

import type { Decision } from '#src/features/hook/model/decision.ts';
import { mergedUnresolved, type UnresolvedItems, unresolvedQuestionText } from '#src/features/hook/model/unresolved-question.ts';

/**
 * The Decisions of every Policy that ran for one hook call, merged into what the hook answers: each part as the text
 * Claude Code shows, or none. The codec decides how each event carries it.
 */
export interface Verdict {
  readonly context: Option.Option<string>;
  readonly denial: Option.Option<string>;
  readonly question: Option.Option<string>;
  readonly stopBlock: Option.Option<string>;
}

/**
 * What separates the texts of several Policies in one part of a Verdict.
 */
const PARAGRAPH_BREAK = '\n\n';

/**
 * A refusal as the agent reads it: what is wrong, then the step that clears it.
 */
const refusalText = (refusal: { readonly fix: string; readonly reason: string }) => {
  return `${refusal.reason}\nFix: ${refusal.fix}`;
};

/**
 * The given texts as paragraphs of one text, or none when there are none; how one part of a Verdict, or a whole
 * Verdict printed as plain text, joins several texts.
 */
export const paragraphs = (texts: readonly string[]) => {
  return Option.map(Option.liftPredicate(texts, Array.isReadonlyArrayNonEmpty), Array.join(PARAGRAPH_BREAK));
};

/**
 * The questions of the given Decisions: the questions of the guards that could not resolve a Bash call merged into one
 * that lists each construct once (`mergedUnresolved`), then every other question.
 */
const questions = (decisions: readonly Decision[]) => {
  const asks = Array.filterMap(decisions, Filter.tagged('Ask'));

  const unresolved: readonly UnresolvedItems[] = Array.getSomes(
    Array.map(asks, (ask) => {
      return Option.fromNullishOr(ask.unresolved);
    }),
  );

  const merged = Option.map(Option.liftPredicate(unresolved, Array.isReadonlyArrayNonEmpty), (all) => {
    return unresolvedQuestionText(mergedUnresolved(all));
  });

  const others = Array.filterMap(asks, (ask) => {
    if (!Predicate.isUndefined(ask.unresolved)) {
      return Result.failVoid;
    }

    return Result.succeed(ask.reason);
  });

  return paragraphs([...Option.toArray(merged), ...others]);
};

/**
 * Merges the Decisions of the Policies that ran for one hook call, given in the order the Policies are configured: the
 * first deny wins, every block-stop reason is joined, the questions are joined after the questions about what guards
 * could not resolve are merged into one (`questions`), and the context of every Policy is concatenated. Allows add
 * nothing.
 */
export const mergeDecisions = (decisions: readonly Decision[]): Verdict => {
  return {
    context: pipe(
      decisions,
      Array.filterMap(Filter.tagged('Context')),
      Array.map((context) => {
        return context.text;
      }),
      paragraphs,
    ),
    denial: pipe(decisions, Array.filterMap(Filter.tagged('Deny')), Array.head, Option.map(refusalText)),
    question: questions(decisions),
    stopBlock: pipe(decisions, Array.filterMap(Filter.tagged('BlockStop')), Array.map(refusalText), paragraphs),
  };
};
