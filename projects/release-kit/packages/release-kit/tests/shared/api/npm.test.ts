import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertExitSuccess, assertSome } from '@effect/vitest/utils';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, Exit, Option, pipe, String } from 'effect';

import { DIST_TAG_FIX } from '#src/shared/api/npm-staging.ts';
import { NpmCommandFailed, VersionAlreadyExists } from '#src/shared/model/npm-failures.ts';
import { type RegistryVersion, StageIdSchema, type Tarball } from '#src/shared/model/npm-records.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedNpm, withNpmVersion } from '#tests/helpers/scripted-npm.ts';
import { failing, printing } from '#tests/helpers/scripted-processes.ts';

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
  version: '1.3.0',
};

/**
 * What `npm stage view --json` prints for the staged version: its record, with the commit it was packed from.
 */
const STAGE_VIEW = '{ "gitHead": "c0ffee0000000000000000000000000000000001" }';

/**
 * A registry that knows no package.
 */
const EMPTY_REGISTRY = respondWith(() => {
  return jsonResponse(404, {
    error: 'Not found',
  });
});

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
          gitHead: COMMIT,
        },
      },
    });
  });
};

/**
 * The lines of a run that start with a prefix.
 */
const linesStarting = (lines: readonly string[], prefix: string) => {
  return Array.filter(lines, String.startsWith(prefix));
};

layer(NodeServices.layer)('npm over its command line and registry', (it) => {
  it.effect('refuses an npm older than 11.21 before its first command, naming the version needed', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return printing('');
        }, '11.20.0'),
        EMPTY_REGISTRY,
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

  it.effect('fails a dist-tag move npm refuses with 403 at once, naming "Allow npm dist-tag"', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return failing('npm error code E403\nnpm error 403 Forbidden - PUT https://registry.npmjs.org/-/package/@acme%2fwidgets/dist-tags/latest\n');
        }),
        widgetsRegistry(),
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

  it.effect('retries a dist-tag move while the registry answers 503, five tries in all', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return failing('npm error code E503\nnpm error 503 Service Unavailable\n');
        }),
        widgetsRegistry(),
        (npm) => {
          return npm.addDistTag('@acme/widgets', '1.2.0', 'latest');
        },
      );

      assert.strictEqual(run.exit._tag, 'Failure');
      assert.strictEqual(linesStarting(run.lines, 'npm dist-tag').length, 5);
    });
  });

  it.effect('stages a tarball under an explicit dist-tag and reads the stage id', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return printing('{\n  "id": "@acme/widgets@1.3.0",\n  "stageId": "6f1c2a3e-0000-4000-8000-000000000001"\n}\n');
        }),
        EMPTY_REGISTRY,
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

  it.effect('fails `VersionAlreadyExists` where npm refuses to publish over a version, without retrying', () => {
    return Effect.gen(function* () {
      const run = yield* overScriptedNpm(
        withNpmVersion(() => {
          return failing('npm error code E403\nnpm error You cannot publish over the previously published versions: 1.3.0.\n');
        }),
        EMPTY_REGISTRY,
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

  it.effect('reads a published version with the commit it was packed from, without the command line', () => {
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
        status: 'published',
        version: '1.2.0',
      };

      assertExitSuccess(run.exit, Option.some(published));
      assert.deepStrictEqual(run.lines, []);
    });
  });

  it.effect('reads a staged version with its commit from its stage record', () => {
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
        gitHead: Option.some(COMMIT),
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
        EMPTY_REGISTRY,
        (npm) => {
          return npm.version('@acme/widgets', '1.3.0');
        },
      );

      assertExitSuccess(run.exit, Option.none());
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
        EMPTY_REGISTRY,
        (npm) => {
          return npm.published('@acme/gadgets');
        },
      );

      assertExitSuccess(known.exit, ['1.2.0']);
      assertExitSuccess(unknown.exit, []);
    });
  });
});
