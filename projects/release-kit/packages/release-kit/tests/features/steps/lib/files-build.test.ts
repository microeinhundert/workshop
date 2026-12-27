import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Path, Record, Ref, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { FileRelease } from '#src/features/plan/model/files-plan.ts';
import { buildFiles } from '#src/features/steps/lib/files-build.ts';
import { targetWorkspaces } from '#src/features/workspaces/lib/target-workspaces.ts';
import { makeWorld, RELEASED_COMMIT, type World } from '#tests/helpers/fake-world.ts';
import { filesRepository, handedOverFiles } from '#tests/helpers/files-scenario.ts';
import { FILE_RELEASE, FILES_CONFIG } from '#tests/helpers/observed-files.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * The widgets Project with four release files: two of the `compile` script around one of the `manual` script, and one
 * as it lies in the repository.
 */
const MANY_FILES: ReleaseConfigInput = {
  ...FILES_CONFIG,
  targets: [
    {
      files: [
        {
          buildScript: 'compile',
          name: 'widgets-{version}.tar.gz',
          pack: ['dist/widgets'],
        },
        {
          buildScript: 'manual',
          file: 'dist/manual.txt',
          name: 'manual.txt',
        },
        {
          buildScript: 'compile',
          file: 'dist/widgets/widgets',
          name: 'widgets',
        },
        {
          file: 'schema.json',
          name: 'schema.json',
        },
      ],
      kind: 'files',
      tag: 'widgets@{version}',
      workspace: '@acme/widgets',
    },
  ],
};

/**
 * A world whose `manual` script writes the manual beside what `compile` writes.
 */
const withManual = (empty: World): World => {
  return Struct.assign(empty, {
    scriptOutputs: Struct.assign(empty.scriptOutputs, {
      manual: {
        'dist/manual.txt': 'the manual',
      },
    }),
  });
};

/**
 * Builds a release's files in a fresh widgets repository, as the build job does: the scripts run, the files handed over
 * and the text of each, by its name.
 */
const built = Effect.fnUntraced(function* (config: ReleaseConfigInput, release: FileRelease) {
  const path = yield* Path.Path;
  const configFile = yield* filesRepository('1.3.0', config);
  const decoded = yield* decodedConfig(config);
  const targets = yield* targetWorkspaces(configFile, decoded, 'acme/widgets');
  const world = yield* makeWorld(withManual);
  const out = yield* temporaryDirectory({});

  yield* buildFiles(
    {
      root: path.dirname(configFile),
      targets,
    },
    [release],
    out,
  ).pipe(inWorld(world, 'run-1'));

  const { scriptRuns } = yield* Ref.get(world.state);

  return {
    files: yield* handedOverFiles(out),
    scriptRuns,
  };
});

layer(SCENARIO_SERVICES)('Build of release files', (it) => {
  it.effect('runs each build script once and hands over every file under its name', () => {
    return Effect.gen(function* () {
      const { files, scriptRuns } = yield* built(MANY_FILES, {
        ...FILE_RELEASE,
        files: ['widgets-1.3.0.tar.gz', 'manual.txt', 'widgets', 'schema.json'],
      });

      assert.deepStrictEqual(scriptRuns, ['widgets: compile', 'widgets: manual']);
      assert.deepStrictEqual(files, {
        'manual.txt': `the manual from ${RELEASED_COMMIT}`,
        'schema.json': '{"widgets":true}',
        widgets: `compiled from ${RELEASED_COMMIT}`,
        'widgets-1.3.0.tar.gz': '{"widgets/widgets":"compiled from c0ffee0000000000000000000000000000000001"}',
      });
    });
  });

  it.effect('builds only what the draft still lacks', () => {
    return Effect.gen(function* () {
      const { files, scriptRuns } = yield* built(MANY_FILES, {
        ...FILE_RELEASE,
        files: ['manual.txt'],
      });

      assert.deepStrictEqual(scriptRuns, ['widgets: manual']);
      assert.deepStrictEqual(Record.keys(files), ['manual.txt']);
    });
  });

  it.effect('refuses a file the version was drafted with and the configuration no longer names', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        built(FILES_CONFIG, {
          ...FILE_RELEASE,
          files: ['schema.json', 'manual.txt'],
        }),
      );

      assert.strictEqual(failure._tag, 'ReleaseFileRefused');
      assert.strictEqual(failure.message, '@acme/widgets 1.3.0 is to be released with `manual.txt`, which its files target no longer names.');
    });
  });
});
