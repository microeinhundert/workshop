import { unindent } from '@microeinhundert/effect-kit';
import type { FileTree } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { ConfigProvider, Effect, Path, type Schema } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { Git } from '#src/shared/api/git.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { CHANGESETS_REPOSITORY, committedRepository } from '#tests/helpers/changesets-repository.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import type { FakeWorld } from '#tests/helpers/fake-world.ts';
import { configModuleText, VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
import { fakeGit } from '#tests/helpers/world-services.ts';

/**
 * The repository the Projects release from.
 */
const REPOSITORY_URL = 'git+https://github.com/acme/widgets.git';

/**
 * The workspace manifests of the Changesets fixture, each naming the repository, as an npm target's must.
 */
const NAMED_MANIFESTS: FileTree = {
  'packages/gadgets/package.json': {
    dependencies: {
      '@acme/widgets': '^1.0.0',
    },
    name: '@acme/gadgets',
    repository: REPOSITORY_URL,
    version: '2.0.0',
  },
  'packages/widgets/package.json': {
    name: '@acme/widgets',
    repository: REPOSITORY_URL,
    scripts: {
      version: 'node stamp.mjs',
    },
    version: '1.0.0',
  },
};

/**
 * The configuration of a Project of one npm target.
 */
export const projectConfig = (name: string, workspace: string): ReleaseConfigInput => {
  return {
    ...VALID_CONFIG,
    name,
    targets: [
      {
        kind: 'npm',
        workspace,
      },
    ],
  };
};

/**
 * The widgets Project, its configuration in the widgets workspace.
 */
export const WIDGETS_CONFIG = projectConfig('widgets', '@acme/widgets');

/**
 * The widgets Project in a `next` prerelease train, deploying to a `next` release lane.
 */
export const WIDGETS_TRAIN_CONFIG: ReleaseConfigInput = {
  ...WIDGETS_CONFIG,
  lanes: {
    next: {
      approval: true,
      source: 'release',
    },
    prod: {
      approval: true,
      source: 'release',
    },
  },
  prerelease: 'next',
};

/**
 * The gadgets Project, its configuration in the gadgets workspace.
 */
export const GADGETS_CONFIG = projectConfig('gadgets', '@acme/gadgets');

/**
 * The repository of the Changesets fixture as two Projects sharing its `.changeset/`, widgets and gadgets, each
 * configured in its own workspace, every manifest naming the repository; the given files are added or replace.
 */
export const twoProjects = Effect.fn('twoProjects')(function* (files: FileTree = {}, configs: readonly Schema.Json[] = [WIDGETS_CONFIG, GADGETS_CONFIG]) {
  const path = yield* Path.Path;
  const widgets = yield* configModuleText(configs[0] ?? WIDGETS_CONFIG);
  const gadgets = yield* configModuleText(configs[1] ?? GADGETS_CONFIG);

  const root = yield* committedRepository({
    ...CHANGESETS_REPOSITORY,
    ...NAMED_MANIFESTS,
    'packages/gadgets/release.config.ts': gadgets,
    'packages/widgets/release.config.ts': widgets,
    ...files,
  });

  return {
    gadgets: path.join(root, 'packages/gadgets/release.config.ts'),
    root,
    widgets: path.join(root, 'packages/widgets/release.config.ts'),
  };
});

/**
 * A changeset bumping widgets by a major version, which takes gadgets' `^1.0.0` out of range.
 */
export const MAJOR_WIDGETS = unindent`
  ---
  '@acme/widgets': major
  ---

  Widgets break.
`;

/**
 * Runs a use case in a job of the `acme/widgets` repository, with the live Changesets service.
 */
export const inJob = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
  return effect.pipe(
    Effect.provideServiceEffect(Changesets, Changesets.make),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromEnv({
        env: {
          GITHUB_REPOSITORY: 'acme/widgets',
        },
      }),
    ),
  );
};

/**
 * Runs a use case in a job of the `acme/widgets` repository, with the live Changesets service and git and GitHub over
 * the given world (its tags, history and GitHub Releases), as the release pull request's versioning reads them.
 */
export const inJobOver = (world: FakeWorld) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return inJob(effect.pipe(Effect.provideService(Git, Git.of(fakeGit(world))), Effect.provideService(GitHub, GitHub.of(fakeGitHub(world)))));
  };
};
