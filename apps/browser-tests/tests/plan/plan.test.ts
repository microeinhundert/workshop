import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';

import { CandidatePlanSchema } from '#src/plan/plan.ts';

/**
 * Reads the planner's answer.
 */
const decodeCandidate = Schema.decodeUnknownEffect(CandidatePlanSchema);

/**
 * A valid case as the planner answers it.
 */
const CASE = {
  bflBehaviour: 'failed',
  id: 'failed-generation-in-gallery',
  scenario: [{ builder: 'failed-generation' }],
  seededState: 'One failed generation.',
  steps: [{ action: 'Open /generations.', expected: 'The card shows Error.' }],
  userStory: 'As a user, I see that my generation failed.',
  usesOneOffBuilder: false,
};

describe('Plan', () => {
  it.effect('reads a plan with cases', () => {
    return Effect.gen(function* () {
      const candidate = yield* decodeCandidate({ cases: [CASE], kind: 'cases' });

      assert.strictEqual(candidate.kind, 'cases');
    });
  });

  it.effect('reads a "nothing to test" plan with its reason', () => {
    return Effect.gen(function* () {
      const candidate = yield* decodeCandidate({ kind: 'nothing-to-test', reason: 'A pure refactor.' });

      assert.deepStrictEqual(candidate, { kind: 'nothing-to-test', reason: 'A pure refactor.' });
    });
  });

  it.effect.each([
    { answer: { cases: [], kind: 'cases' }, name: 'a plan without cases' },
    { answer: { cases: [{ ...CASE, scenario: [{ builder: 'teleported-user' }] }], kind: 'cases' }, name: 'a case naming an unknown builder' },
    { answer: { cases: [{ ...CASE, scenario: [{ builder: 'completed-generations', count: 99 }] }], kind: 'cases' }, name: 'a case with an invalid builder parameter' },
    { answer: { cases: [{ ...CASE, bflBehaviour: 'on-fire' }], kind: 'cases' }, name: 'a case with an unknown BFL behaviour' },
    { answer: { cases: [{ ...CASE, id: 'Not A Slug' }], kind: 'cases' }, name: 'a case whose id is not a file name' },
    { answer: { cases: [{ ...CASE, steps: [] }], kind: 'cases' }, name: 'a case without steps' },
    { answer: { kind: 'nothing-to-test' }, name: '"nothing to test" without a reason' },
    { answer: { cases: [CASE] }, name: 'an answer of no kind' },
  ])('rejects $name', ({ answer }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(decodeCandidate(answer));

      assert.strictEqual(failure._tag, 'SchemaError');
    });
  });
});
