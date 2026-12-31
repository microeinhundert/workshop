import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, Ref, String } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import type { FakeWorld, World } from '#tests/helpers/fake-world.ts';
import { configModuleText } from '#tests/helpers/release-config-files.ts';

/**
 * A Project of one Pages target, `@acme/site`, tagged `site@<version>`, built into its
 * `dist` folder and deployed to one `prod` lane fed by releases, without approval.
 */
export const SITE_CONFIG: ReleaseConfigInput = {
  lanes: {
    prod: {
      approval: false,
      source: 'release',
    },
  },
  name: 'site',
  targets: [
    {
      kind: 'pages',
      outputDirectory: 'dist',
      tag: 'site@{version}',
      workspace: '@acme/site',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
};

/**
 * The changelog entry of `@acme/site` 1.3.0 and 1.4.0, the bodies their GitHub Releases get.
 */
const SITE_CHANGELOG = '# @acme/site\n\n## 1.4.0\n\n### Minor Changes\n\n- 2b3c4d5: The site gains a search.\n\n## 1.3.0\n\n### Minor Changes\n\n- 1a2b3c4: The site gains a dark theme.\n';

/**
 * A repository of workspaces under `packages/`, with `@acme/site` (manifest at the given
 * version with the scripts `build` and `pages`, and a changelog that has 1.3.0's and 1.4.0's entries)
 * and the given release configuration at its root: the path of the configuration file.
 */
export const siteRepository = Effect.fn('siteRepository')(function* (version: string, config: ReleaseConfigInput = SITE_CONFIG) {
  const path = yield* Path.Path;

  const files: FileTree = {
    'package.json': {
      name: 'acme',
      private: true,
      workspaces: ['packages/*'],
    },
    'packages/site/CHANGELOG.md': SITE_CHANGELOG,
    'packages/site/package.json': {
      name: '@acme/site',
      private: true,
      scripts: {
        build: 'vite build',
        pages: 'vite build',
      },
      version,
    },
    'release.config.ts': yield* configModuleText(config),
  };

  const root = yield* temporaryDirectory(files).pipe(Effect.orDie);

  return path.join(root, 'release.config.ts');
});

/**
 * A commit of the site repository and the version its `@acme/site` manifest has there.
 */
export interface SiteCheckout {
  readonly commit: string;
  readonly version: string;
}

/**
 * Moves the checkout of the site repository to a new commit whose `@acme/site` manifest has a new version.
 */
export const checkoutSite = Effect.fn('checkoutSite')(function* (world: FakeWorld, configFile: string, { commit, version }: SiteCheckout) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const manifest = path.join(path.dirname(configFile), 'packages/site/package.json');
  const text = yield* fileSystem.readFileString(manifest).pipe(Effect.orDie);

  yield* fileSystem.writeFileString(manifest, String.replace(text, /"version": "[^"]+"/u, `"version": "${version}"`)).pipe(Effect.orDie);

  yield* Ref.update(world.state, (state): World => {
    return {
      ...state,
      commit,
    };
  });
});

/**
 * A manual run on `main` that deploys a version of `@acme/site` to `prod`: a rollback or a promotion.
 */
export const deploySite = (version: string) => {
  return ReleaseEventSchema.cases.dispatch.make({
    branch: 'main',
    deploy: {
      lane: 'prod',
      version: {
        version,
        workspace: '@acme/site',
      },
    },
  });
};

/**
 * A manual dry run on `main`.
 */
export const SITE_DRY_RUN = ReleaseEventSchema.cases.dispatch.make({
  branch: 'main',
  dryRun: true,
});

/**
 * The page the world's site build of a version writes, as the fake Pages build writes
 * it: the version, the commit it was built from and the base path it was built under.
 */
export const builtPage = (version: string, commit: string) => {
  return `@acme/site ${version} from ${commit} under /widgets`;
};
