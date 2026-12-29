import { commandRuns } from '@microeinhundert/test-kit';
import { Array, Effect, type Exit, Option, pipe, Record, type Scope, String, Struct } from 'effect';
import type { Command } from 'effect/cli';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { StageIdSchema } from '#src/shared/model/npm-records.ts';
import { attach, writeBuilt } from '#tests/helpers/attach-scenario.ts';
import { type FakeWorld, makeWorld, runExit, type World } from '#tests/helpers/fake-world.ts';
import { filesRepository } from '#tests/helpers/files-scenario.ts';
import { NPM_TARGET, PAGES_TARGET } from '#tests/helpers/files-targets.ts';
import { ONLY_PERSON_CONFIG, PERSON_CONFIG, releasing } from '#tests/helpers/person-files.ts';
import { cutOffAfter, factsOf, onMaintainersMachine, rejectOnNpm, uncut, workflowRun } from '#tests/helpers/release-scenario.ts';
import { withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * release-kit's command tree, run on the given arguments.
 */
const releaseKit = commandRuns(releaseKitCommand);

/**
 * A Project of files with an npm target of the same workspace, whose approval the `prod` lane asks for.
 */
export const besideNpm = (config: ReleaseConfigInput): ReleaseConfigInput => {
  return {
    ...config,
    lanes: {
      prod: {
        approval: true,
        source: 'release',
      },
    },
    targets: [
      {
        ...NPM_TARGET,
        tag: 'widgets@{version}',
      },
      ...config.targets,
    ],
  };
};

/**
 * The files of `@acme/widgets` the build job makes: its schema and what its `compile` script builds.
 */
const BUILT_CONFIG = releasing(
  {
    file: 'schema.json',
    name: 'schema.json',
  },
  {
    buildScript: 'compile',
    name: 'widgets-{version}.tar.gz',
    pack: ['dist/widgets'],
  },
);

/**
 * `@acme/widgets` on npm with a schema of the workflow and an archive of a person.
 */
export const NPM_AND_PERSON: ReleaseConfigInput = besideNpm(PERSON_CONFIG);

/**
 * `@acme/widgets` on npm with files of the workflow alone.
 */
export const NPM_AND_BUILT: ReleaseConfigInput = besideNpm(BUILT_CONFIG);

/**
 * `@acme/widgets` on npm with an archive of a person alone.
 */
export const NPM_AND_ONLY_PERSON: ReleaseConfigInput = besideNpm(ONLY_PERSON_CONFIG);

/**
 * {@link NPM_AND_PERSON} with a lane without approval behind `prod`, which npm's
 * version is promoted into once it is approved, whatever its files wait for.
 */
export const NPM_PROMOTED: ReleaseConfigInput = {
  ...NPM_AND_PERSON,
  lanes: {
    ...NPM_AND_PERSON.lanes,
    stable: {
      after: 'prod',
      approval: false,
      source: 'release',
    },
  },
};

/**
 * {@link NPM_AND_PERSON} with lanes of which none is `prod`: npm carries `stable` under `latest`, beside `next`.
 */
export const NPM_WITHOUT_PROD: ReleaseConfigInput = {
  ...NPM_AND_PERSON,
  lanes: {
    next: {
      approval: true,
      source: 'release',
    },
    stable: {
      approval: true,
      source: 'release',
    },
  },
  targets: [
    {
      distTags: {
        stable: 'latest',
      },
      kind: 'npm',
      tag: 'widgets@{version}',
      workspace: '@acme/widgets',
    },
    ...PERSON_CONFIG.targets,
  ],
};

/**
 * {@link NPM_AND_PERSON} in a `beta` prerelease train.
 */
export const NPM_TRAIN: ReleaseConfigInput = {
  ...NPM_AND_PERSON,
  lanes: {
    ...NPM_AND_PERSON.lanes,
    beta: {
      approval: true,
      source: 'release',
    },
  },
  prerelease: 'beta',
};

/**
 * The site of `@acme/widgets` with files of the workflow.
 */
export const PAGES_AND_BUILT: ReleaseConfigInput = {
  ...BUILT_CONFIG,
  targets: [
    {
      ...PAGES_TARGET,
      tag: 'widgets@{version}',
    },
    ...BUILT_CONFIG.targets,
  ],
};

/**
 * The version `@acme/widgets` has unless a case says otherwise.
 */
const FIRST_VERSION = '1.3.0';

/**
 * A repository of `@acme/widgets`, and the world its GitHub and npm are.
 */
export interface SharedPlace {
  readonly configFile: string;
  readonly version: string;
  readonly world: FakeWorld;
}

/**
 * The world with `@acme/widgets` 1.2.0 published on npm, from an earlier commit and before release-kit: a train
 * releases no prerelease of a package without a stable version.
 */
const withStable = (empty: World): World => {
  return {
    ...empty,
    distTags: {
      '@acme/widgets': {
        latest: '1.2.0',
      },
    },
    registry: {
      '@acme/widgets': {
        '1.2.0': {
          distTag: 'latest',
          gitHead: 'beef000000000000000000000000000000000001',
          integrity: 'sha512-stable',
          shasum: 'sha1-stable',
          stageId: StageIdSchema.make('stage-stable'),
          status: 'published',
        },
      },
    },
  };
};

/**
 * A repository of `@acme/widgets` at a version, with the archive a person built, before any run of release-kit.
 */
export const sharedProject = Effect.fnUntraced(function* (config: ReleaseConfigInput, version: string = FIRST_VERSION) {
  const configFile = yield* filesRepository(version, config);
  const world = yield* makeWorld(withStable);
  yield* writeBuilt(configFile, 'dist/widgets/widgets');

  const place: SharedPlace = {
    configFile,
    version,
    world,
  };

  return place;
});

/**
 * Something that happens to a version: a run, or a command of a maintainer, and how it ends.
 */
export type StoryStep = (place: SharedPlace) => Effect.Effect<Exit.Exit<unknown, unknown>, never, Command.Environment | Scope.Scope>;

/**
 * A command of release-kit about the version, on a maintainer's machine.
 */
const command = (name: 'approve' | 'reject') => {
  return ({ configFile, version, world }: SharedPlace) => {
    return releaseKit([name, `@acme/widgets@${version}`, '--config', configFile]).pipe(withWorldPlatforms(world, {}), onMaintainersMachine(world), Effect.flatten, runExit(world));
  };
};

/**
 * `release-kit approve` of the version.
 */
export const approveStep = command('approve');

/**
 * `release-kit reject` of the version.
 */
export const rejectStep = command('reject');

/**
 * `release-kit attach` of the archive to the version.
 */
export const attachStep = ({ configFile, version, world }: SharedPlace) => {
  return attach(
    {
      configFile,
      world,
    },
    [],
    `@acme/widgets@${version}`,
  );
};

/**
 * A run of the release workflow under the given name.
 */
export const runStep = (run: string) => {
  return ({ configFile, world }: SharedPlace) => {
    return workflowRun(world, configFile, run);
  };
};

/**
 * A maintainer rejects the version on npmjs.com.
 */
export const freeOnNpm = ({ version, world }: SharedPlace) => {
  return rejectOnNpm(world, version);
};

/**
 * Runs a step cut off right after the given write, then again to its end: how each ended.
 */
export const cutAndAgain = Effect.fnUntraced(function* (place: SharedPlace, step: StoryStep, write: number) {
  yield* cutOffAfter(place.world, write);
  const cut = yield* step(place);
  yield* uncut(place.world);
  const again = yield* step(place);

  return {
    again,
    cut,
  };
});

/**
 * How many writes the first run of {@link NPM_AND_PERSON} makes before its deploy job
 * starts: the version staged, the tag, the draft, the npm tarball and the schema.
 */
export const WRITES_BEFORE_DEPLOY = 5;

/**
 * What {@link shownShared} shows of a version.
 */
export interface ShownShared {
  readonly deployments: readonly string[];
  readonly latest: null | string;
  readonly npm: 'published' | 'staged' | null;
  readonly releases: readonly string[];
}

/**
 * What a world shows of a version two targets share: each GitHub Release by its tag with its files, each Deployment by
 * its kind and version with its states, newest first, npm's status of the version, and the tag with the latest badge.
 */
export const shownShared = Effect.fnUntraced(function* ({ version, world }: SharedPlace) {
  const facts = yield* factsOf(world);

  const latest = pipe(
    facts.latest,
    Option.flatMap((id) => {
      return Array.findFirst(facts.releases, (release) => {
        return release.id === id;
      });
    }),
    Option.map(Struct.get('tag')),
  );

  const shown: ShownShared = {
    deployments: Array.sort(
      Array.map(facts.deployments, ({ environment, payload, statuses }) => {
        return `${payload.kind ?? 'package'} ${payload.version} in ${environment}: ${Array.join(Array.map(statuses, Struct.get('state')), ' < ')}`;
      }),
      String.Order,
    ),
    latest: Option.getOrNull(latest),
    npm: pipe(Record.get(facts.registry, '@acme/widgets'), Option.flatMap(Record.get(version)), Option.map(Struct.get('status')), Option.getOrNull),
    releases: Array.map(facts.releases, ({ assets, draft, tag }) => {
      return `${tag} ${draft ? 'draft' : 'published'} with ${Array.join(Array.map(assets, Struct.get('name')), ', ')}`;
    }),
  };

  return shown;
});
