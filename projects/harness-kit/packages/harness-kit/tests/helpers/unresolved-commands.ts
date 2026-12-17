import { DecisionSchema } from '#src/features/hook/model/decision.ts';

/**
 * A guard's question about a construct it could not resolve.
 */
export const UNRESOLVED = DecisionSchema.cases.Ask.make({
  reason: 'harness-kit cannot tell what this command writes.',
  unresolved: {
    guarded: 'the protected files',
    items: ['$(cat target.txt)'],
  },
});

/**
 * A question of a Policy that resolved the call.
 */
export const PUSH_QUESTION = DecisionSchema.cases.Ask.make({
  reason: 'This command pushes to a protected branch.',
});
