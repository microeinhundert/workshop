import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertExitSuccess, assertSome } from '@effect/vitest/utils';
import { failing, HANGING, printing, signalled } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { Array, Duration, Effect, Exit, Function, Option, pipe, String, Struct } from 'effect';

import { NpmCommandFailed, VersionAlreadyExists } from '#src/shared/model/npm-failures.ts';
import { type StagedVersion, StageIdSchema, type Tarball } from '#src/shared/model/npm-records.ts';
import { emptyRegistry, linesStarting, overScriptedNpm, withNpmVersion } from '#tests/helpers/scripted-npm.ts';

/**
 * The commit the cases release.
 */
const COMMIT = 'c0ffee0000000000000000000000000000000001';

/**
 * The tarball the cases stage.
 */
const TARBALL: Tarball = {
  file: '/work/widgets/acme-widgets-1.3.0.tgz',
  gitHead: COMMIT,
  integrity: 'sha512-widgets',
  name: '@acme/widgets',
  shasum: 'sha1-widgets',
  version: '1.3.0',
};

/**
 * The stage id of the staged publish the cases approve and reject.
 */
const STAGE_ID = StageIdSchema.make('6f1c2a3e-0000-4000-8000-000000000001');

layer(NodeServices.layer)('npm over its command line: staged publishes', (it) => {
  it.effect('stages a tarball under an explicit dist-tag and reads the stage id', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return printing('{\n  "id": "@acme/widgets@1.3.0",\n  "stageId": "6f1c2a3e-0000-4000-8000-000000000001"\n}\n');
        }),
        emptyRegistry(),
        (npm) => {
          return npm.stagePublish(TARBALL, 'latest');
        },
      );

      assertExitSuccess(run.exit, {
        stageId: StageIdSchema.make('6f1c2a3e-0000-4000-8000-000000000001'),
      });
      assert.deepStrictEqual(linesStarting(run.lines, 'npm stage'), ['npm stage publish /work/widgets/acme-widgets-1.3.0.tgz --tag latest --json']);
    });
  });

  it.effect('rehearses a publish with `npm publish --dry-run` under an explicit dist-tag, staging nothing', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return printing('+ @acme/widgets@1.3.0\n');
        }),
        emptyRegistry(),
        (npm) => {
          return npm.publishDryRun(TARBALL, 'latest');
        },
      );

      assertExitSuccess(run.exit, undefined);
      assert.deepStrictEqual(linesStarting(run.lines, 'npm publish'), ['npm publish /work/widgets/acme-widgets-1.3.0.tgz --tag latest --dry-run']);
      assert.deepStrictEqual(linesStarting(run.lines, 'npm stage'), []);
    });
  });

  it.effect('fails a dry run npm refuses, with its fix', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return failing('npm error code EBADENGINE\nnpm error the package is broken\n');
        }),
        emptyRegistry(),
        (npm) => {
          return npm.publishDryRun(TARBALL, 'latest');
        },
      );

      const failure = Exit.findErrorOption(run.exit);

      assertSome(Option.map(failure, Struct.get('_tag')), 'NpmCommandFailed');
      assert.include(
        Option.match(failure, {
          onNone: Function.constant(''),
          onSome: Struct.get('message'),
        }),
        'rehearsing the publish of @acme/widgets@1.3.0',
      );
    });
  });

  it.effect('fails `VersionAlreadyExists` where npm refuses to publish over a version, without retrying', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return failing('npm error code E403\nnpm error You cannot publish over the previously published versions: 1.3.0.\n');
        }),
        emptyRegistry(),
        (npm) => {
          return npm.stagePublish(TARBALL, 'latest');
        },
      );

      assertSome(
        Exit.findErrorOption(run.exit),
        VersionAlreadyExists.make({
          packageName: '@acme/widgets',
          version: '1.3.0',
        }),
      );
      assert.strictEqual(linesStarting(run.lines, 'npm stage').length, 1);
    });
  });

  it.effect('lists the staged publishes of a package with their stage ids', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return printing('[{ "id": "6f1c2a3e-0000-4000-8000-000000000001", "version": "1.3.0" }]');
        }),
        emptyRegistry(),
        (npm) => {
          return npm.stagedPublishes('@acme/widgets');
        },
      );

      const staged: StagedVersion = {
        stageId: STAGE_ID,
        version: '1.3.0',
      };

      assertExitSuccess(run.exit, [staged]);
      assert.deepStrictEqual(linesStarting(run.lines, 'npm stage'), ['npm stage list @acme/widgets --json']);
    });
  });

  it.effect('approves and rejects a staged publish by its stage id', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return printing('');
        }),
        emptyRegistry(),
        (npm) => {
          return Effect.andThen(npm.approveStage(STAGE_ID), npm.rejectStage(STAGE_ID));
        },
      );

      assertExitSuccess(run.exit, undefined);
      assert.deepStrictEqual(linesStarting(run.lines, 'npm stage'), ['npm stage approve 6f1c2a3e-0000-4000-8000-000000000001', 'npm stage reject 6f1c2a3e-0000-4000-8000-000000000001']);
    });
  });

  it.effect("shares the maintainer's terminal with approve and reject, so npm's 2FA prompt reaches them", () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(withNpmVersion(Function.constant(printing(''))), emptyRegistry(), (npm) => {
        return Effect.andThen(npm.approveStage(STAGE_ID), npm.rejectStage(STAGE_ID));
      });

      const staging = Array.filter(run.processes, (process) => {
        return pipe(process.line, String.startsWith('npm stage'));
      });

      assertExitSuccess(run.exit, undefined);
      assert.deepStrictEqual(
        Array.map(staging, (process) => {
          return process.inheritsTerminal;
        }),
        [true, true],
      );
    });
  });

  it.effect('waits for the maintainer as long as approve takes, without stopping it after five minutes', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion((line) => {
          if (pipe(line, String.startsWith('npm stage approve'))) {
            return HANGING;
          }

          return printing('');
        }),
        emptyRegistry(),
        (npm) => {
          return npm.approveStage(STAGE_ID).pipe(Effect.timeoutOption(Duration.minutes(6)));
        },
      );

      assertExitSuccess(run.exit, Option.none());
    });
  });

  it.effect('fails an approve a signal ended with a rerun fix, not an install fix', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion((line) => {
          if (pipe(line, String.startsWith('npm stage approve'))) {
            return signalled('SIGKILL');
          }

          return printing('');
        }),
        emptyRegistry(),
        (npm) => {
          return npm.approveStage(STAGE_ID);
        },
      );

      assertSome(
        Exit.findErrorOption(run.exit),
        NpmCommandFailed.make({
          fix: 'Run the command again.',
          message: '`npm stage approve 6f1c2a3e-0000-4000-8000-000000000001` was ended by SIGKILL before it finished.',
        }),
      );
    });
  });

  it.effect("fails a stage command npm refuses for the maintainer's credentials, naming the sign-in", () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return failing('npm error code ENEEDAUTH\nnpm error need auth This command requires you to be logged in.\n');
        }),
        emptyRegistry(),
        (npm) => {
          return npm.stagedPublishes('@acme/widgets');
        },
      );

      assertSome(
        Exit.findErrorOption(run.exit),
        NpmCommandFailed.make({
          fix: 'Sign in to npm as a maintainer of the package (`npm login`), then run the command again.',
          message: 'npm failed listing the staged publishes of @acme/widgets (ENEEDAUTH): npm error code ENEEDAUTH\nnpm error need auth This command requires you to be logged in.',
        }),
      );
      assert.strictEqual(linesStarting(run.lines, 'npm stage').length, 1);
    });
  });
});
