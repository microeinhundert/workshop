import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertExitSuccess, assertSome } from '@effect/vitest/utils';
import { answerNext, failing, printing, respondWith } from '@microeinhundert/test-kit';
import { Effect, Exit, Option, pipe, String } from 'effect';

import { CREDENTIALS_FIX } from '#src/shared/api/npm-cli.ts';
import { NpmCommandFailed } from '#src/shared/model/npm-failures.ts';
import type { RegistryVersion } from '#src/shared/model/npm-records.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { emptyRegistry, linesStarting, overScriptedNpm, withNpmVersion } from '#tests/helpers/scripted-npm.ts';

/**
 * The commit the cases release.
 */
const COMMIT = 'c0ffee0000000000000000000000000000000001';

/**
 * What `npm stage view --json` prints for the staged version, as npm 11 printed it for a real staged publish: its
 * record, with the tarball's `shasum` and no commit.
 */
const STAGE_VIEW =
  '{"id":"6f1c2a3e-0000-4000-8000-000000000001","packageName":"@acme/widgets","version":"1.3.0","tag":"latest","createdAt":"2026-12-09T20:07:07.674Z","actor":"acme","actorType":"user","access":"public","shasum":"15716b04d3ee7c92e2a52e3960d9804875f4b117","status":"staged"}';

/**
 * A registry that has published `@acme/widgets@1.2.0` from {@link COMMIT}, with `latest` on it.
 */
const widgetsRegistry = () => {
  return respondWith((url) => {
    if (pipe(url, String.includes('/dist-tags'))) {
      return jsonResponse(200, {
        latest: '1.2.0',
      });
    }

    return jsonResponse(200, {
      'dist-tags': {
        latest: '1.2.0',
      },
      versions: {
        '1.2.0': {
          dist: {
            shasum: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678',
          },
          gitHead: COMMIT,
        },
      },
    });
  });
};

layer(NodeServices.layer)('npm over its command line and registry', (it) => {
  it.effect('refuses an npm older than 11.21 before its first command, naming the version needed', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return printing('');
        }, '11.20.0'),
        emptyRegistry(),
        (npm) => {
          return npm.addDistTag('@acme/widgets', '1.2.0', 'latest');
        },
      );

      assertSome(
        Exit.findErrorOption(run.exit),
        NpmCommandFailed.make({
          fix: 'Install npm 11.21.0 or later before release-kit runs: `npm install --global npm@^11.21.0`.',
          message: "release-kit needs npm 11.21.0 or later, whose `npm dist-tag` signs in with the job's OIDC token, but found npm 11.20.0.",
        }),
      );
      assert.deepStrictEqual(run.lines, ['npm --version']);
    });
  });

  it.effect('checks the npm version once for every command of a run', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return printing('');
        }),
        widgetsRegistry(),
        (npm) => {
          return Effect.andThen(npm.addDistTag('@acme/widgets', '1.2.0', 'latest'), npm.addDistTag('@acme/widgets', '1.2.0', 'next'));
        },
      );

      assertExitSuccess(run.exit, undefined);
      assert.deepStrictEqual(run.lines, ['npm --version', 'npm dist-tag add @acme/widgets@1.2.0 latest', 'npm dist-tag add @acme/widgets@1.2.0 next']);
    });
  });

  it.effect('reads a published version with the commit it was packed from and its shasum, without the command line', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return printing('');
        }),
        widgetsRegistry(),
        (npm) => {
          return npm.version('@acme/widgets', '1.2.0');
        },
      );

      const published: RegistryVersion = {
        gitHead: Option.some(COMMIT),
        shasum: Option.some('a1b2c3d4e5f60718293a4b5c6d7e8f9012345678'),
        status: 'published',
        version: '1.2.0',
      };

      assertExitSuccess(run.exit, Option.some(published));
      assert.deepStrictEqual(run.lines, []);
    });
  });

  it.effect('reads a staged version with its tarball’s shasum from its stage record, which names no commit', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion((line) => {
          if (pipe(line, String.startsWith('npm stage list'))) {
            return printing('[{ "id": "6f1c2a3e-0000-4000-8000-000000000001", "version": "1.3.0" }]');
          }

          return printing(STAGE_VIEW);
        }),
        widgetsRegistry(),
        (npm) => {
          return npm.version('@acme/widgets', '1.3.0');
        },
      );

      const staged: RegistryVersion = {
        gitHead: Option.none(),
        shasum: Option.some('15716b04d3ee7c92e2a52e3960d9804875f4b117'),
        status: 'staged',
        version: '1.3.0',
      };

      assertExitSuccess(run.exit, Option.some(staged));
      assert.deepStrictEqual(linesStarting(run.lines, 'npm stage'), ['npm stage list @acme/widgets --json', 'npm stage view 6f1c2a3e-0000-4000-8000-000000000001 --json']);
    });
  });

  it.effect('reads no staged version where the job has no npm credentials to list them', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return failing('npm error code ENEEDAUTH\nnpm error need auth This command requires you to be logged in.\n');
        }),
        emptyRegistry(),
        (npm) => {
          return npm.version('@acme/widgets', '1.3.0');
        },
      );

      assertExitSuccess(run.exit, Option.none());
    });
  });

  it.effect('fails a listing of staged versions npm asks a one-time password for, rather than reading none', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return failing('npm error code EOTP\nnpm error This operation requires a one-time password.\n');
        }),
        emptyRegistry(),
        (npm) => {
          return npm.version('@acme/widgets', '1.3.0');
        },
      );

      assertSome(
        Exit.findErrorOption(run.exit),
        NpmCommandFailed.make({
          fix: CREDENTIALS_FIX,
          message: 'npm failed listing the staged versions of @acme/widgets (EOTP): npm error code EOTP\nnpm error This operation requires a one-time password.',
        }),
      );
    });
  });

  it.effect('retries a registry read that answers 503, then reads on', () => {
    return Effect.gen(function* () {
      const fetch = widgetsRegistry();

      answerNext(fetch, () => {
        return Promise.resolve(
          jsonResponse(503, {
            error: 'Service Unavailable',
          }),
        );
      });

      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return printing('');
        }),
        fetch,
        (npm) => {
          return npm.distTags('@acme/widgets');
        },
      );

      assertExitSuccess(run.exit, {
        latest: '1.2.0',
      });
    });
  });

  it.effect('reads the published versions of a package, none of one the registry does not know', () => {
    return Effect.gen(function* () {
      const known = yield* overScriptedNpm(
        withNpmVersion(() => {
          return printing('');
        }),
        widgetsRegistry(),
        (npm) => {
          return npm.published('@acme/widgets');
        },
      );

      const unknown = yield* overScriptedNpm(
        withNpmVersion(() => {
          return printing('');
        }),
        emptyRegistry(),
        (npm) => {
          return npm.published('@acme/gadgets');
        },
      );

      assertExitSuccess(known.exit, ['1.2.0']);
      assertExitSuccess(unknown.exit, []);
    });
  });
});
