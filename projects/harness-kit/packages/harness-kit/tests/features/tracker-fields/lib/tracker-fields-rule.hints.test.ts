import { assert, layer } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Effect, Result, Schema } from 'effect';

import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { TrackerFieldsOptionsSchema } from '#src/features/tracker-fields/model/tracker-fields-options.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { fieldsAnswer, fixesOf, refusal, update, withFields } from '#tests/helpers/tracker-fields-world.ts';

/**
 * The denial a Decision is; fails the test when it is any other Decision.
 */
const denial = (decision: Decision) => {
  if (DecisionSchema.guards.Deny(decision)) {
    return decision;
  }

  return assert.fail('expected a denial');
};

layer(SESSION_STATE_LAYER)('tracker-fields fix texts', (it) => {
  it.effect("a fix text per field replaces the kit's for that field only, with the issue's facts in place", () => {
    return Effect.gen(function* () {
      const { decision } = yield* fieldsAnswer(
        update('HAP-1'),
        [
          withFields('HAP-1', {
            estimate: null,
            sprint: [],
          }),
        ],
        {
          options: {
            hints: {
              estimate: 'estimate {key} in story points (project {project})',
            },
          },
        },
      );

      const lines = fixesOf(decision, 'HAP-1');

      assert.include(refusal(decision), 'HAP-1: no estimate → estimate HAP-1 in story points (project HAP)');
      assert.strictEqual(lines.length, 2);
      assert.include(refusal(decision), 'HAP-1: no sprint → ');
    }).pipe(withEnvironment({}));
  });

  it.effect("the refusal carries the issue keys as the {key} fact and marks a fix an option wrote as the Policy's own", () => {
    return Effect.gen(function* () {
      const plain = yield* fieldsAnswer(update('HAP-1'), [
        withFields('HAP-1', {
          estimate: null,
        }),
      ]);

      const hinted = yield* fieldsAnswer(
        update('HAP-1'),
        [
          withFields('HAP-1', {
            estimate: null,
          }),
        ],
        {
          options: {
            hints: {
              estimate: 'estimate {key}',
            },
          },
        },
      );

      assert.deepStrictEqual([denial(plain.decision).facts, denial(plain.decision).ownFix, denial(hinted.decision).ownFix], [{ key: 'HAP-1' }, undefined, true]);
    }).pipe(withEnvironment({}));
  });

  it('a field fix text with a placeholder the check does not fill is refused', () => {
    const decode = Schema.decodeUnknownResult(TrackerFieldsOptionsSchema);

    assert.isTrue(
      Result.isSuccess(
        decode({
          hints: {
            owner: 'assign {key}',
          },
        }),
      ),
    );

    const refused = decode({
      hints: {
        owner: 'assign {nobody}',
      },
    });

    assertTrue(Result.isFailure(refused));
    assert.include(refused.failure.message, 'names nobody, which the check does not fill');
  });
});
