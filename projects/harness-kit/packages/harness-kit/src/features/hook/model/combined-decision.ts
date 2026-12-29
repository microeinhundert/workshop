import { Array, Filter, Option, pipe, Predicate } from 'effect';

import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { paragraphs } from '#src/features/hook/model/verdict.ts';

/**
 * One Decision of a Policy that ran in several folders for one call, weighed as `mergeDecisions`
 * weighs those of several Policies: its first deny, else its first question or block-stop
 * reason, else its contexts joined as paragraphs, else an allow (also where it ran nowhere).
 */
export const combinedDecision = (decisions: readonly Decision[]): Decision => {
  const contexts = Array.map(Array.filterMap(decisions, Filter.tagged('Context')), (context) => {
    return context.text;
  });

  return pipe(
    Array.head(Array.filterMap(decisions, Filter.tagged('Deny'))),
    Option.orElse(() => {
      return Array.findFirst(decisions, Predicate.not(Predicate.or(Predicate.isTagged('Allow'), Predicate.isTagged('Context'))));
    }),
    Option.orElse(() => {
      return Option.map(paragraphs(contexts), (text) => {
        return DecisionSchema.cases.Context.make({
          text,
        });
      });
    }),
    Option.getOrElse(() => {
      return DecisionSchema.cases.Allow.make({});
    }),
  );
};
