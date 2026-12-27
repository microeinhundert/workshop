import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, Record, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { observeProject } from '#src/features/observe/lib/observe-project.ts';
import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import type { TargetWorkspace } from '#src/features/workspaces/lib/target-workspaces.ts';
import type { Deployment, GitHubRelease } from '#src/shared/model/github-records.ts';
import { makeWorld, RELEASED_COMMIT, type World } from '#tests/helpers/fake-world.ts';
import { FILES_CONFIG, FILES_PUBLISHED, filesDeployment, RETAGGED_CONFIG } from '#tests/helpers/observed-files.ts';
import { attachedAsset, halfUploadedAsset } from '#tests/helpers/release-assets.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * What the world holds of `@acme/widgets` before it is observed.
 */
type Held = Pick<World, 'deployments' | 'releases'>;

/**
 * The files target of `@acme/widgets` as observed at 1.3.0, in a world whose GitHub holds the given releases, each with
 * its tag, and Deployments, declared by the widgets Project where no other configuration is given.
 */
const observedIn = Effect.fnUntraced(function* (held: Held, input: ReleaseConfigInput = FILES_CONFIG) {
  const config = yield* decodedConfig(input);

  const world = yield* makeWorld((empty) => {
    return {
      ...empty,
      ...held,
      tags: Record.fromEntries(
        Array.map(held.releases, ({ tag }) => {
          return [tag, RELEASED_COMMIT];
        }),
      ),
    };
  });

  const targets = Array.map(config.targets, (target): TargetWorkspace => {
    return {
      target,
      workspace: {
        directory: '/widgets/packages/widgets',
        folder: 'packages/widgets',
        manifest: {
          name: '@acme/widgets',
          version: '1.3.0',
        },
        name: '@acme/widgets',
      },
    };
  });

  return yield* observeProject(config, targets, {
    bumped: [],
    read: 'required',
  }).pipe(inWorld(world, 'run-1'));
});

/**
 * A draft GitHub Release of a version carrying the given assets.
 */
const draftOf = (id: number, version: string, assets: GitHubRelease['assets']): GitHubRelease => {
  return {
    assets,
    body: '',
    draft: true,
    id,
    name: `widgets@${version}`,
    prerelease: false,
    tag: `widgets@${version}`,
  };
};

layer(SCENARIO_SERVICES)('Observe: files targets', (it) => {
  it.effect('names the files the configuration declares at the version, each whole only where the release carries it so', () => {
    return Effect.gen(function* () {
      const { files } = yield* observedIn({
        deployments: [],
        releases: [draftOf(7, '1.3.0', [attachedAsset(7, 'schema.json'), halfUploadedAsset(7, 'widgets-1.3.0.tar.gz')])],
      });

      assert.deepStrictEqual(Array.map(files, Struct.pick(['deployment', 'files', 'version', 'workspace'])), [
        {
          deployment: Option.none(),
          files: [
            {
              builder: 'workflow',
              name: 'schema.json',
              whole: true,
            },
            {
              builder: 'workflow',
              name: 'widgets-1.3.0.tar.gz',
              whole: false,
            },
          ],
          version: '1.3.0',
          workspace: '@acme/widgets',
        },
      ]);
    });
  });

  it.effect('names a person as the builder of a file the configuration says a person builds', () => {
    return Effect.gen(function* () {
      const { files } = yield* observedIn(
        {
          deployments: [],
          releases: [],
        },
        {
          ...FILES_CONFIG,
          targets: [
            {
              files: [
                {
                  builder: 'person',
                  file: 'dist/widgets.dmg',
                  name: 'widgets-{version}.dmg',
                },
              ],
              kind: 'files',
              tag: 'widgets@{version}',
              workspace: '@acme/widgets',
            },
          ],
        },
      );

      assert.deepStrictEqual(Array.flatMap(files, Struct.get('files')), [
        {
          builder: 'person',
          name: 'widgets-1.3.0.dmg',
          whole: false,
        },
      ]);
    });
  });

  it.effect('takes the names a version’s Deployment recorded, whatever the configuration says since', () => {
    return Effect.gen(function* () {
      const made = filesDeployment('1.3.0', []);

      const recorded: Deployment = {
        ...made,
        payload: {
          ...made.payload,
          files: [
            {
              builder: 'workflow',
              name: 'renamed.json',
            },
          ],
        },
      };

      const { files } = yield* observedIn({
        deployments: [recorded],
        releases: [draftOf(7, '1.3.0', [attachedAsset(7, 'schema.json')])],
      });

      assert.deepStrictEqual(Array.flatMap(files, Struct.get('files')), [
        {
          builder: 'workflow',
          name: 'renamed.json',
          whole: false,
        },
      ]);
    });
  });

  it.effect('reads each version whose Deployment is open under the tag it was deployed from, whatever the configuration says since', () => {
    return Effect.gen(function* () {
      const { files } = yield* observedIn(
        {
          deployments: [filesDeployment('1.3.0', []), filesDeployment('1.2.0', [])],
          releases: [draftOf(7, '1.3.0', []), draftOf(6, '1.2.0', [])],
        },
        RETAGGED_CONFIG,
      );

      const versions = Array.flatMap(files, (target) => {
        return [target, ...target.earlier];
      });

      assert.deepStrictEqual(Array.map(versions, Struct.get('tag')), [
        {
          commit: Option.some(RELEASED_COMMIT),
          name: 'widgets@1.3.0',
        },
        {
          commit: Option.some(RELEASED_COMMIT),
          name: 'widgets@1.2.0',
        },
      ]);
    });
  });

  it.effect('reads the earlier versions a run still has to settle, those that failed or were rejected, and none it released', () => {
    return Effect.gen(function* () {
      const { files } = yield* observedIn({
        deployments: [
          filesDeployment('1.0.0', [
            {
              description: '',
              state: 'inactive',
            },
            FILES_PUBLISHED,
          ]),
          filesDeployment('1.1.0', [
            {
              description: 'The environment refused it.',
              state: 'failure',
            },
          ]),
          filesDeployment('1.1.0', [FILES_PUBLISHED]),
          filesDeployment('1.2.0', [
            {
              description: 'The environment refused it.',
              state: 'failure',
            },
          ]),
          filesDeployment('1.2.1', [
            {
              description: REJECTION_MARKER,
              state: 'failure',
            },
          ]),
        ],
        releases: [],
      });

      const earlier = Array.flatMap(files, Struct.get('earlier'));

      assert.deepStrictEqual(Array.map(earlier, Struct.pick(['rejected', 'version'])), [
        {
          rejected: true,
          version: '1.2.1',
        },
        {
          rejected: false,
          version: '1.2.0',
        },
      ]);
    });
  });

  it.effect('leaves out the Deployments of another target of the same workspace', () => {
    return Effect.gen(function* () {
      const npm: Deployment = Struct.assign(filesDeployment('1.2.0', []), {
        payload: {
          handle: '@acme/widgets@1.2.0',
          run: 'run-1',
          target: '@acme/widgets',
          version: '1.2.0',
        },
      });

      const { files } = yield* observedIn({
        deployments: [npm],
        releases: [],
      });

      assert.deepStrictEqual(Array.map(files, Struct.pick(['deployments', 'earlier'])), [
        {
          deployments: [],
          earlier: [],
        },
      ]);
    });
  });

  it.effect('fails a Deployment that names no semver version as malformed, rather than ordering it somewhere', () => {
    return Effect.gen(function* () {
      const failure = yield* observedIn({
        deployments: [filesDeployment('nightly', [])],
        releases: [],
      }).pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'VersionMalformed');
    });
  });
});
