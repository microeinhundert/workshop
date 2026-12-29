import { workspacesAt } from '@microeinhundert/workspaces';
import { Array, Effect, Option } from 'effect';

import { DocumentedPackageMissing } from '#src/app/vite/covered-release-failures.ts';
import type { DocsProfile } from '#src/shared/model/contribution.ts';
import type { CoveredRelease } from '#src/shared/model/covered-release.ts';

/**
 * The version a workspace of the repository at `root` has in its manifest, by the workspace's package name; fails where
 * no workspace has that name or its manifest has no version.
 */
const manifestVersion = Effect.fn('manifestVersion')(function* (root: string, name: string) {
  const workspaces = yield* workspacesAt(root);

  const version = Option.flatMap(
    Array.findFirst(workspaces, (workspace) => {
      return workspace.name === name;
    }),
    (workspace) => {
      return Option.fromUndefinedOr(workspace.manifest.version);
    },
  );

  return yield* Effect.fromOption(version, () => {
    return DocumentedPackageMissing.make({
      message: `The docs profile names the package ${name}, which no workspace of ${root} is with a version in its manifest: correct \`package\` in the profile.`,
    });
  });
});

/**
 * The release of the named package in the repository at `root`: the version its manifest has there. Fails where no
 * workspace has that name or its manifest has no version.
 */
export const releaseNamed = Effect.fn('releaseNamed')(function* (root: string, name: string) {
  const version = yield* manifestVersion(root, name);

  const release: CoveredRelease = {
    package: name,
    version,
  };

  return release;
});

/**
 * The release the docs of a project describe, read from the checkout they are built from: the package its profile
 * names, at the version that package's manifest has in the repository at `root`. None for a project whose profile names
 * no package. Every part of a build that shows the version (the pages, the metadata the landing page reads) reads it
 * here, so they cannot disagree.
 */
export const coveredRelease = Effect.fn('coveredRelease')(function* (root: string, profile: DocsProfile) {
  const name = Option.fromUndefinedOr(profile.package);

  if (Option.isNone(name)) {
    return Option.none<CoveredRelease>();
  }

  const release = yield* releaseNamed(root, name.value);

  return Option.some(release);
});
