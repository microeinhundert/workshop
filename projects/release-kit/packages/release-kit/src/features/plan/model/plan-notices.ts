import { Option, Predicate } from 'effect';

import type { NamedVersion } from '#src/features/config/model/named-version.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';

/**
 * The notice of a new version held back while the Project's pending changesets bump its workspace.
 */
export const heldNotice = (label: string, workspace: string) => {
  return `${label} is not released while pending changesets bump ${workspace}: the release pull request versions them, and merging it releases the new version.`;
};

/**
 * The notice of a stable version held back while its Project is in a prerelease train,
 * which makes no stable release until it ends; none for a prerelease or outside a train.
 */
export const trainNotice = ({ name, prerelease }: ReleaseConfig, { version, workspace }: NamedVersion) => {
  if (Predicate.isUndefined(prerelease) || Option.isSome(preTagOf(version))) {
    return Option.none<string>();
  }

  return Option.some(`${workspace} ${version} is a stable version, but ${name} is in its \`${prerelease}\` prerelease train, which makes no stable release: it is released once the train ends.`);
};
