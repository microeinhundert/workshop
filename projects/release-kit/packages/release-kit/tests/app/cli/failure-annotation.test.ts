import { assert, describe, it } from '@effect/vitest';
import { Effect, Ref } from 'effect';

import { withFailureAnnotation } from '#src/app/cli/failure-annotation.ts';
import { VersionConflict } from '#src/features/steps/model/step-failures.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { NpmCommandFailed } from '#src/shared/model/npm-failures.ts';
import { emptyReport, recordedRunner } from '#tests/helpers/recorded-runner.ts';

/**
 * Runs a program under the failure annotation with a recording runner, and returns the annotations it wrote.
 */
const annotationsOf = Effect.fn('annotationsOf')(function* <Value, Failure>(program: Effect.Effect<Value, Failure, Runner>) {
  const report = yield* emptyReport;

  yield* withFailureAnnotation(program).pipe(Effect.provideService(Runner, recordedRunner(report)), Effect.ignore);

  const reported = yield* Ref.get(report);

  return reported.annotations;
});

describe('failure annotation', () => {
  it.effect('annotates an actionable failure with what is wrong and its fix', () => {
    return Effect.gen(function* () {
      const failure = NpmCommandFailed.make({
        fix: 'Allow npm dist-tag on the trusted publisher.',
        message: 'npm refused to move the dist-tag.',
      });

      const annotations = yield* annotationsOf(failure.pipe(Effect.fail));

      assert.deepStrictEqual(annotations, [
        {
          level: 'error',
          message: 'npm refused to move the dist-tag.\nFix: Allow npm dist-tag on the trusted publisher.',
          title: 'release-kit: action needed',
        },
      ]);
    });
  });

  it.effect('annotates a final failure as one that stops for good', () => {
    return Effect.gen(function* () {
      const failure = VersionConflict.make({
        fix: 'Add a changeset that bumps the version.',
        message: '@acme/widgets@1.3.0 is published from another commit.',
      });

      const annotations = yield* annotationsOf(failure.pipe(Effect.fail));

      assert.deepStrictEqual(annotations, [
        {
          level: 'error',
          message: '@acme/widgets@1.3.0 is published from another commit.\nFix: Add a changeset that bumps the version.',
          title: 'release-kit: stopped for good',
        },
      ]);
    });
  });

  it.effect('annotates nothing for a failure without a fix, or a success', () => {
    return Effect.gen(function* () {
      const failed = yield* annotationsOf(Effect.fail('broken'));
      const succeeded = yield* annotationsOf(Effect.void);

      assert.deepStrictEqual([failed, succeeded], [[], []]);
    });
  });
});
