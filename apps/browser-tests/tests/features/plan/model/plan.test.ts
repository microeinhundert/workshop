import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Record, Schema } from 'effect';
import { AnthropicStructuredOutput } from 'effect/ai';

import { CandidatePlanSchema } from '#src/features/plan/model/plan.ts';

/**
 * Reads the planner's answer.
 */
const decodeCandidate = Schema.decodeUnknownEffect(CandidatePlanSchema);

/**
 * Writes a plan as the planner's answer.
 */
const encodeCandidate = Schema.encodeEffect(CandidatePlanSchema);

/**
 * The part of a JSON Schema these tests read: the object branches of its root `anyOf`.
 */
const AnswerBranchesSchema = Schema.Struct({
  anyOf: Schema.Array(
    Schema.Struct({
      properties: Schema.Record(Schema.String, Schema.Unknown),
    }),
  ),
});

/**
 * The property names of each branch of the planner's answer as the Anthropic API receives it, in the order structured
 * output fixes them.
 */
const answerBranchKeys = Effect.map(Schema.decodeUnknownEffect(AnswerBranchesSchema)(AnthropicStructuredOutput.toCodecAnthropic(CandidatePlanSchema).jsonSchema), ({ anyOf }) => {
  return Array.map(anyOf, (branch) => {
    return Record.keys(branch.properties);
  });
});

/**
 * A valid case as the planner answers it.
 */
const CASE = {
  bflBehaviour: 'failed',
  id: 'failed-image-in-library',
  scenario: [
    {
      builder: 'failed-generation',
    },
  ],
  seededState: 'One failed generation.',
  steps: [
    {
      action: 'Open /library.',
      expected: 'Its tile shows "Didn\'t finish".',
    },
  ],
  userStory: 'As a user, I see that my image did not finish.',
  usesOneOffBuilder: false,
};

describe('Plan', () => {
  // Structured output fixes the keys of each branch in their order; a key two branches hold at different places lets
  // Claude's first key commit it to the wrong branch.
  it.effect('answers each branch under a key of its own', () => {
    return Effect.gen(function* () {
      const branchKeys = yield* answerBranchKeys;

      assert.deepStrictEqual(branchKeys, [['nothingToTest'], ['cases']]);
    });
  });

  it.effect('reads a plan with cases', () => {
    return Effect.gen(function* () {
      const candidate = yield* decodeCandidate({
        cases: [CASE],
      });

      assert.strictEqual(candidate.kind, 'cases');
    });
  });

  it.effect('reads a "nothing to test" plan with its reason', () => {
    return Effect.gen(function* () {
      const candidate = yield* decodeCandidate({
        nothingToTest: 'A pure refactor.',
      });

      assert.deepStrictEqual(candidate, {
        kind: 'nothing-to-test',
        reason: 'A pure refactor.',
      });
    });
  });

  it.effect('writes each plan back as the answer it was read from', () => {
    return Effect.gen(function* () {
      const cases = yield* decodeCandidate({
        cases: [CASE],
      });

      const nothing = yield* decodeCandidate({
        nothingToTest: 'A pure refactor.',
      });

      const answers: readonly unknown[] = yield* Effect.forEach(
        [cases, nothing],
        (candidate) => {
          return encodeCandidate(candidate);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(answers, [
        {
          cases: [CASE],
        },
        {
          nothingToTest: 'A pure refactor.',
        },
      ]);
    });
  });

  it.effect.each([
    {
      answer: {
        cases: [],
      },
      name: 'a plan without cases',
    },
    {
      answer: {
        cases: [
          {
            ...CASE,
            scenario: [
              {
                builder: 'teleported-user',
              },
            ],
          },
        ],
      },
      name: 'a case naming an unknown builder',
    },
    {
      answer: {
        cases: [
          {
            ...CASE,
            scenario: [
              {
                builder: 'completed-generations',
                count: 99,
              },
            ],
          },
        ],
      },
      name: 'a case with an invalid builder parameter',
    },
    {
      answer: {
        cases: [
          {
            ...CASE,
            bflBehaviour: 'on-fire',
          },
        ],
      },
      name: 'a case with an unknown BFL behaviour',
    },
    {
      answer: {
        cases: [
          {
            ...CASE,
            id: 'Not A Slug',
          },
        ],
      },
      name: 'a case whose id is not a file name',
    },
    {
      answer: {
        cases: [
          {
            ...CASE,
            steps: [],
          },
        ],
      },
      name: 'a case without steps',
    },
    {
      answer: {
        nothingToTest: '',
      },
      name: '"nothing to test" without a reason',
    },
    {
      answer: {
        kind: 'cases',
      },
      name: 'an answer of neither shape',
    },
  ])('rejects $name', ({ answer }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(decodeCandidate(answer));

      assert.strictEqual(failure._tag, 'SchemaError');
    });
  });
});
