import { Option, String } from 'effect';

import type { Target } from '#src/features/config/model/release-config.ts';

/**
 * The placeholder of a tag template that stands for the version.
 */
const VERSION_PLACEHOLDER = '{version}';

/**
 * The tag of a target's release at a version: its `tag` template with the version in it, else Changesets'
 * `<package name>@<version>`.
 */
export const releaseTag = (target: Target, version: string) => {
  return Option.match(Option.fromUndefinedOr(target.tag), {
    onNone: () => {
      return `${target.workspace}@${version}`;
    },
    onSome: String.replaceAll(VERSION_PLACEHOLDER, version),
  });
};
