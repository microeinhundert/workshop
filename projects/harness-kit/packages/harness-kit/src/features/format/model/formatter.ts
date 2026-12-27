// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Function, Option, type Predicate, Schema, String } from 'effect';

/**
 * The placeholder of a formatter's command that stands for the edited file.
 */
export const FILE_PLACEHOLDER = '{file}';

/**
 * The placeholder of a missing-program hint that stands for the project's install command (`npm ci`, `pnpm install
 * --frozen-lockfile`, …), as its package manager names it.
 */
export const INSTALL_PLACEHOLDER = '{install}';

/**
 * A prefix put before a formatter's command where a file is in the folder the Policy works in, such as `bundle exec`
 * with a `Gemfile.lock`.
 */
export const CommandPrefixSchema = Schema.Struct({
  file: Schema.NonEmptyString.annotate({
    description: 'A file whose presence in the folder the Policy works in puts the prefix before the command.',
    examples: ['Gemfile.lock'],
  }),
  prefix: Schema.NonEmptyArray(
    Schema.NonEmptyString.annotate({
      examples: ['bundle'],
    }),
  ).annotate({
    description: 'The words put before the formatter command, a program and its arguments.',
  }),
});

/**
 * A formatter as the Policy tries it, presets expanded and defaults filled in.
 */
export interface Formatter {
  readonly globs: readonly string[];
  readonly missingHint: Option.Option<string>;
  readonly run: readonly [string, ...string[]];
  readonly whenFile: Option.Option<string>;
  readonly wrapIf: Option.Option<typeof CommandPrefixSchema.Type>;
}

/**
 * The command that formats the given file: the formatter's own with `{file}` replaced, behind its prefix when the
 * folder holds the prefix's file.
 */
export const formatCommand = (formatter: Formatter, file: string, prefixed: boolean): readonly [string, ...string[]] => {
  const command = Array.map(formatter.run, String.replaceAll(FILE_PLACEHOLDER, file));

  return Option.match(Option.filter(formatter.wrapIf, Function.constant(prefixed)), {
    onNone: Function.constant(command),
    onSome: ({ prefix }) => {
      return Array.appendAll(prefix, command);
    },
  });
};

/**
 * Whether a program is a path (it holds a `/`), relative to the folder the Policy works in, rather than a name found on
 * `PATH`.
 */
export const isProgramPath: Predicate.Predicate<string> = String.includes('/');
