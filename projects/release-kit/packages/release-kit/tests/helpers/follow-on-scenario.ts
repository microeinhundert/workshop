import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, Function, Option, Path, Record, Ref, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { GitHubRelease } from '#src/shared/model/github-records.ts';
import { type FakeWorld, makeWorld, RELEASED_COMMIT, type World } from '#tests/helpers/fake-world.ts';
import { configModuleText } from '#tests/helpers/release-config-files.ts';
import { WIDGETS_CONFIG, WIDGETS_ENTRY } from '#tests/helpers/release-scenario.ts';

/**
 * The commit gadgets' last release, 2.0.0, was tagged on, before {@link RELEASED_COMMIT}.
 */
export const EARLIER_COMMIT = 'c0ffee0000000000000000000000000000000000';

/**
 * A commit that is not in the default branch's history, such as one of another branch.
 */
export const ASIDE_COMMIT = 'a51de00000000000000000000000000000000000';

/**
 * The gadgets Project, whose `@acme/gadgets` ships with `@acme/widgets` and follows it: tagged `gadgets@<version>`,
 * into `prod`.
 */
export const GADGETS_FOLLOWING_CONFIG: ReleaseConfigInput = {
  ...WIDGETS_CONFIG,
  name: 'gadgets',
  targets: [
    {
      follows: ['@acme/widgets'],
      kind: 'npm',
      tag: 'gadgets@{version}',
      workspace: '@acme/gadgets',
    },
  ],
};

/**
 * The repository's address, which an npm target's manifest must name.
 */
const REPOSITORY = {
  type: 'git',
  url: 'git+https://github.com/acme/widgets.git',
};

/**
 * The configuration files of the widgets Project and of gadgets, which follows widgets.
 */
export interface FollowingRepository {
  readonly gadgets: string;
  readonly widgets: string;
}

/**
 * The workspace files of the repository: the root manifest, widgets' manifest at the given version with 1.3.0's
 * changelog entry, and gadgets' manifest at the given version, shipping with `@acme/widgets`.
 */
const workspaceFiles = (widgetsVersion: string, gadgetsVersion: string): FileTree => {
  return {
    'package.json': {
      name: 'acme',
      private: true,
      workspaces: ['packages/*'],
    },
    'packages/gadgets/package.json': {
      dependencies: {
        '@acme/widgets': '^1.0.0',
      },
      name: '@acme/gadgets',
      repository: REPOSITORY,
      version: gadgetsVersion,
    },
    'packages/widgets/CHANGELOG.md': `# @acme/widgets\n\n## 1.3.0\n\n${WIDGETS_ENTRY}\n`,
    'packages/widgets/package.json': {
      name: '@acme/widgets',
      repository: REPOSITORY,
      version: widgetsVersion,
    },
  };
};

/**
 * A repository of two Projects, each configured in its workspace: widgets (`@acme/widgets` at the given version, with
 * 1.3.0's changelog entry) and gadgets (`@acme/gadgets` at the given version, shipping with `@acme/widgets` and
 * following it).
 */
export const followingRepository = Effect.fn('followingRepository')(function* (widgetsVersion: string, gadgetsVersion: string = '2.0.0') {
  const path = yield* Path.Path;
  const gadgetsConfig = yield* configModuleText(GADGETS_FOLLOWING_CONFIG);
  const widgetsConfig = yield* configModuleText(WIDGETS_CONFIG);

  const files: FileTree = {
    ...workspaceFiles(widgetsVersion, gadgetsVersion),
    'packages/gadgets/release.config.ts': gadgetsConfig,
    'packages/widgets/release.config.ts': widgetsConfig,
  };

  const root = yield* temporaryDirectory(files).pipe(Effect.orDie);

  const repository: FollowingRepository = {
    gadgets: path.join(root, 'packages/gadgets/release.config.ts'),
    widgets: path.join(root, 'packages/widgets/release.config.ts'),
  };

  return repository;
});

/**
 * A world on {@link RELEASED_COMMIT}, whose default branch's history is {@link EARLIER_COMMIT} then it, where gadgets'
 * last release, `gadgets@2.0.0`, is tagged on the earlier commit: the checkout has `@acme/widgets` at the given version
 * and `@acme/gadgets` 2.0.0, and the world is then as the seed makes it.
 */
export const followingWorld = (widgetsVersion: string, seed: (world: World) => World = Function.identity) => {
  return makeWorld((empty) => {
    return seed(
      Struct.assign(empty, {
        history: [EARLIER_COMMIT, RELEASED_COMMIT],
        tags: {
          'gadgets@2.0.0': EARLIER_COMMIT,
        },
        workspaces: {
          '@acme/gadgets': {
            folder: 'packages/gadgets',
            version: '2.0.0',
          },
          '@acme/widgets': {
            folder: 'packages/widgets',
            version: widgetsVersion,
          },
        },
      }),
    );
  });
};

/**
 * The flags of a GitHub Release as a seed gives them.
 */
interface SeededFlags {
  readonly draft: boolean;
  readonly prerelease: boolean;
}

/**
 * A published stable GitHub Release's flags.
 */
export const PUBLISHED: SeededFlags = {
  draft: false,
  prerelease: false,
};

/**
 * Seeds a release of `@acme/widgets` a run made earlier: its tag on the given commit and its GitHub Release with the
 * given flags.
 */
export const widgetsRelease = (tag: string, commit: string, flags: SeededFlags = PUBLISHED) => {
  return (state: World): World => {
    const release: GitHubRelease = {
      assets: [],
      body: '',
      draft: flags.draft,
      id: 100 + state.releases.length,
      name: tag,
      prerelease: flags.prerelease,
      tag,
    };

    return Struct.assign(state, {
      releases: Array.append(state.releases, release),
      tags: Record.set(state.tags, tag, commit),
    });
  };
};

/**
 * A configuration module that imports but declares no Project.
 */
export const INVALID_CONFIG = 'export default { name: 42 };\n';

/**
 * Breaks a Project's configuration file by replacing it with the given module text, {@link INVALID_CONFIG} by default.
 */
export const breakConfig = Effect.fn('breakConfig')(function* (configFile: string, text: string = INVALID_CONFIG) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.writeFileString(configFile, text).pipe(Effect.orDie);
});

/**
 * The notices a run wrote, none for a run that reported nothing.
 */
export const noticesOf = (world: FakeWorld, run: string) => {
  return Effect.map(Ref.get(world.state), (state) => {
    return Option.match(Record.get(state.reports, run), {
      onNone: Function.constant([]),
      onSome: Struct.get('notices'),
    });
  });
};

/**
 * The titles and bodies of the world's open pull requests.
 */
export const openPullRequests = (world: FakeWorld) => {
  return Effect.map(Ref.get(world.state), (state) => {
    return Array.map(state.pullRequests, Struct.pick(['body', 'title']));
  });
};
