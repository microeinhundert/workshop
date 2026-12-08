import { Option, String } from 'effect';

import type { Target } from '#src/features/config/model/release-config.ts';

/**
 * The placeholder of a tag template that stands for the version.
 */
const VERSION_PLACEHOLDER = '{version}';

/**
 * The pattern of every release tag of a target, as `git describe --match` reads it: its `tag` template with `*` for the
 * version, else Changesets' `<package name>@*`.
 */
export const releaseTagPattern = (target: Target) => {
  return Option.match(Option.fromUndefinedOr(target.tag), {
    onNone: () => {
      return `${target.workspace}@*`;
    },
    onSome: String.replaceAll(VERSION_PLACEHOLDER, '*'),
  });
};
