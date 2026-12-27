import { Array, Function, Option, pipe, String } from 'effect';

import type { Target } from '#src/features/config/model/release-config.ts';

/**
 * The placeholder of a tag template that stands for the version.
 */
const VERSION_PLACEHOLDER = '{version}';

/**
 * A target's tag template: its `tag`, else Changesets' `<package name>@{version}`.
 */
export const tagTemplate = (target: Target) => {
  return target.tag ?? `${target.workspace}@${VERSION_PLACEHOLDER}`;
};

/**
 * The tag of a target's release at a version: its tag template with the version in it.
 */
export const releaseTag = (target: Target, version: string) => {
  return String.replaceAll(tagTemplate(target), VERSION_PLACEHOLDER, version);
};

/**
 * The pattern of every release tag of a target, as `git describe --match` and `git tag --list` read it: its tag
 * template with `*` for the version.
 */
export const releaseTagPattern = (target: Target) => {
  return String.replaceAll(tagTemplate(target), VERSION_PLACEHOLDER, '*');
};

/**
 * The version a release tag of a target names, by its tag template; none for a tag the template does not make.
 */
export const tagVersion = (target: Target, tag: string): Option.Option<string> => {
  const parts = String.split(tagTemplate(target), VERSION_PLACEHOLDER);
  const prefix = Option.getOrElse(Array.get(parts, 0), Function.constant(''));
  const suffix = Option.getOrElse(Array.get(parts, 1), Function.constant(''));

  if (!pipe(tag, String.startsWith(prefix))) {
    return Option.none();
  }

  if (!pipe(tag, String.endsWith(suffix))) {
    return Option.none();
  }

  return pipe(tag, String.slice(prefix.length, tag.length - suffix.length), Option.liftPredicate(String.isNonEmpty));
};
