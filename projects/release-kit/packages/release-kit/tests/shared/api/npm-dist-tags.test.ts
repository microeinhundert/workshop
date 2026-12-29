import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { failing } from '@microeinhundert/test-kit';
import { Array, Effect, Exit, pipe, String } from 'effect';

import { DIST_TAG_FIX } from '#src/shared/api/npm-dist-tags.ts';
import { NpmCommandFailed } from '#src/shared/model/npm-failures.ts';
import { secondsFromFirst, TRANSIENT_TRY_SECONDS } from '#tests/helpers/elapsed-retries.ts';
import { emptyRegistry, linesStarting, overScriptedNpm, overScriptedNpmIn, withNpmVersion } from '#tests/helpers/scripted-npm.ts';

/**
 * npm asking for a one-time password.
 */
const askingOneTimePassword = () => {
  return failing('npm error code EOTP\nnpm error This operation requires a one-time password.\n');
};

/**
 * What the failure of a move says where npm asks for a one-time password.
 */
const ONE_TIME_PASSWORD_MESSAGE = 'npm refused moving the dist-tag latest of @acme/widgets to 1.2.0 without a one-time password, which release-kit cannot enter: npm error code EOTP\nnpm error This operation requires a one-time password.';

layer(NodeServices.layer)('moving a dist-tag with npm', (it) => {
  it.effect('fails a dist-tag move npm refuses with 403 at once, naming "Allow npm dist-tag"', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return failing('npm error code E403\nnpm error 403 Forbidden - PUT https://registry.npmjs.org/-/package/@acme%2fwidgets/dist-tags/latest\n');
        }),
        emptyRegistry(),
        (npm) => {
          return npm.addDistTag('@acme/widgets', '1.2.0', 'latest');
        },
      );

      assertSome(
        Exit.findErrorOption(run.exit),
        NpmCommandFailed.make({
          fix: DIST_TAG_FIX,
          message: 'npm refused moving the dist-tag latest of @acme/widgets to 1.2.0: npm error code E403\nnpm error 403 Forbidden - PUT https://registry.npmjs.org/-/package/@acme%2fwidgets/dist-tags/latest',
        }),
      );
      assert.include(DIST_TAG_FIX, 'Allow npm dist-tag');
      assert.strictEqual(linesStarting(run.lines, 'npm dist-tag').length, 1);
    });
  });

  it.effect('fails a dist-tag move npm asks a one-time password for at once in a job, naming the setting and the command to run by hand', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpmIn({
        GITHUB_ACTIONS: 'true',
      })(withNpmVersion(askingOneTimePassword), emptyRegistry(), (npm) => {
        return npm.addDistTag('@acme/widgets', '1.2.0', 'latest');
      });

      assertSome(
        Exit.findErrorOption(run.exit),
        NpmCommandFailed.make({
          fix: `${DIST_TAG_FIX} Or move it yourself, signed in to npm: run \`npm dist-tag add @acme/widgets@1.2.0 latest\`, then rerun the job.`,
          message: ONE_TIME_PASSWORD_MESSAGE,
        }),
      );
      assert.strictEqual(linesStarting(run.lines, 'npm dist-tag').length, 1);
    });
  });

  it.effect('names the command alone where npm asks a one-time password on a person’s machine, which has no job to set up', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(withNpmVersion(askingOneTimePassword), emptyRegistry(), (npm) => {
        return npm.addDistTag('@acme/widgets', '1.2.0', 'latest');
      });

      assertSome(
        Exit.findErrorOption(run.exit),
        NpmCommandFailed.make({
          fix: 'Move it yourself, signed in to npm: run `npm dist-tag add @acme/widgets@1.2.0 latest`, then run the command again.',
          message: ONE_TIME_PASSWORD_MESSAGE,
        }),
      );
    });
  });

  it.effect('retries a dist-tag move while the registry answers 503, five tries in all', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return failing('npm error code E503\nnpm error 503 Service Unavailable\n');
        }),
        emptyRegistry(),
        (npm) => {
          return npm.addDistTag('@acme/widgets', '1.2.0', 'latest');
        },
      );

      const tries = Array.filter(run.processes, (process) => {
        return pipe(process.line, String.startsWith('npm dist-tag'));
      });

      assertSome(
        Exit.findErrorOption(run.exit),
        NpmCommandFailed.make({
          fix: 'Rerun the job once the registry answers again.',
          message: 'npm failed moving the dist-tag latest of @acme/widgets to 1.2.0 (E503): npm error code E503\nnpm error 503 Service Unavailable; the registry still did not answer after 5 tries.',
        }),
      );
      assert.deepStrictEqual(
        secondsFromFirst(
          Array.map(tries, (process) => {
            return process.at;
          }),
        ),
        TRANSIENT_TRY_SECONDS,
      );
    });
  });
});
