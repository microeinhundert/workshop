import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Ref } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { checkedRepository, commitChange, patchChangeset } from '#tests/helpers/checked-repository.ts';
import { emptyReport, recordedRunner } from '#tests/helpers/recorded-runner.ts';
import { withEmptyWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * The command line, run on the given arguments.
 */
const releaseKit = Command.runWith(releaseKitCommand, {
  version: '0.0.0',
});

/**
 * Runs `release-kit check --base main --root <root>` with a recording runner and console (and an empty world's GitHub and git), and returns what it printed
 * and reported, or its failure.
 */
const runCheck = Effect.fn('runCheck')(function* (root: string) {
  const report = yield* emptyReport;

  const exit = yield* releaseKit(['check', '--base', 'main', '--root', root]).pipe(Effect.provideService(Runner, recordedRunner(report)), Effect.provideServiceEffect(Changesets, Changesets.make), withEmptyWorldPlatforms, Effect.exit);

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
      const root = yield* checkedRepository();

      yield* commitChange(root, {
        '.changeset/brave-cats.md': patchChangeset('@acme/gadgets'),
        'packages/gadgets/src/index.ts': 'export const gadget = 2;\n',
      });

      const run = yield* runCheck(root);

      assert.strictEqual(run.exit._tag, 'Success');
      assert.deepStrictEqual(run.lines, ['release-kit check passed: 2 Projects, 2 targets.']);
      assert.strictEqual(run.report.summary, '## release-kit check\n\nPassed: 2 Projects, 2 targets.\n');
    });
  });

  it.effect('fails an uncovered change, printing the problem and the fix once on standard error', () => {
    return Effect.gen(function* () {
      const root = yield* checkedRepository();

      yield* commitChange(root, {
        'packages/gadgets/src/index.ts': 'export const gadget = 2;\n',
      });

      const run = yield* runCheck(root);

      assert.strictEqual(run.exit._tag, 'Failure');
      assert.deepStrictEqual(run.lines, []);
      assert.lengthOf(run.errors, 1);
      assert.include(String(run.errors[0]), '`@acme/gadgets` of the Project `gadgets` changed with no changeset covering it (packages/gadgets/src/index.ts)');
      assert.include(String(run.errors[0]), '\nFix: ');
    });
  });
});
