import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { commandRuns } from '@microeinhundert/test-kit';
import { Effect, Inspectable, Option, Ref } from 'effect';
import { TestConsole } from 'effect/testing';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { failureTag } from '#tests/helpers/approval-scenario.ts';
import { BASE_COMMIT, checkedFiles, checkedPullRequest, patchChangeset, pullRequest, type PullRequestCheckout } from '#tests/helpers/checked-repository.ts';
import { PERSON_CONFIG } from '#tests/helpers/person-files.ts';
import { emptyReport, recordedRunner } from '#tests/helpers/recorded-runner.ts';
import { withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * The command line, run on the given arguments.
 */
const releaseKit = commandRuns(releaseKitCommand);

/**
 * Runs `release-kit check --base <base commit> --root <root>` on a pull request's checkout, with a recording runner and
 * console and the world's GitHub, npm and git, and returns what it printed and reported, or its failure.
 */
const runCheck = Effect.fn('runCheck')(function* (pull: PullRequestCheckout) {
  const report = yield* emptyReport;

  const exit = yield* releaseKit(['check', '--base', BASE_COMMIT, '--root', pull.root]).pipe(Effect.provideService(Runner, recordedRunner(report)), Effect.provideServiceEffect(Changesets, Changesets.make), withWorldPlatforms(pull.world), Effect.exit);

  const errors = yield* TestConsole.errorLines;
  const lines = yield* TestConsole.logLines;
  const reported = yield* Ref.get(report);

  return {
    errors,
    exit,
    lines,
    report: reported,
  };
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('release-kit check', (it) => {
  it.effect('passes a covered change, saying what it checked on standard output and in the job summary', () => {
    return Effect.gen(function* () {
      const pull = yield* checkedPullRequest({
        '.changeset/brave-cats.md': patchChangeset('@acme/gadgets'),
        'packages/gadgets/src/index.ts': 'export const gadget = 2;\n',
      });

      const run = yield* runCheck(pull);

      assert.strictEqual(run.exit._tag, 'Success');
      assert.deepStrictEqual(run.lines, ['release-kit check passed: 2 Projects, 2 targets.']);
      assert.strictEqual(run.report.summary, '## release-kit check\n\nPassed: 2 Projects, 2 targets.\n');
    });
  });

  it.effect('names the files a person attaches to every release, with the command run from the repository’s root', () => {
    return Effect.gen(function* () {
      const base = yield* checkedFiles({}, PERSON_CONFIG);

      const pull = yield* pullRequest(base, {
        'README.md': 'The repository.\n',
      });

      const run = yield* runCheck(pull);

      const line = '- Every release of `@acme/widgets` waits for a person to build and attach `widgets-{version}.tar.gz`: in a checkout of its tag, with `npx release-kit attach @acme/widgets@<version> --config packages/widgets/release.config.ts`.';
      assert.deepStrictEqual(run.lines, [`release-kit check passed: 2 Projects, 2 targets.\n${line}`]);
      assert.strictEqual(run.report.summary, `## release-kit check\n\nPassed: 2 Projects, 2 targets.\n\n### Files a person attaches\n\n${line}\n`);
    });
  });

  it.effect('fails an uncovered change, printing the problem and the fix once on standard error', () => {
    return Effect.gen(function* () {
      const pull = yield* checkedPullRequest({
        'packages/gadgets/src/index.ts': 'export const gadget = 2;\n',
      });

      const run = yield* runCheck(pull);

      assert.deepStrictEqual(failureTag(run.exit), Option.some('CheckFailed'));
      assert.deepStrictEqual(run.lines, []);
      assert.lengthOf(run.errors, 1);
      assert.include(Inspectable.toStringUnknown(run.errors[0]), '`@acme/gadgets` of the Project `gadgets` changed with no changeset covering it (packages/gadgets/src/index.ts)');
      assert.include(Inspectable.toStringUnknown(run.errors[0]), '\nFix: ');
    });
  });
});
