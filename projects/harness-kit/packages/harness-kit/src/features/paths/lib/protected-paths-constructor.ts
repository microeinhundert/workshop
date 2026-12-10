// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Duration, Function, Result, Schema } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { GlobSchema } from '#src/shared/model/glob-match.ts';

/**
 * The options of `protected-paths`, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
const ProtectedPathsOptionsSchema = Schema.Struct({
  hint: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The step that clears a refusal, in place of the kit's own.",
      examples: ['Ask the user to change this file by hand.'],
    }),
  ),
  paths: Schema.NonEmptyArray(
    GlobSchema.annotate({
      examples: ['.env*'],
    }),
  ).annotate({
    description: 'Globs, relative to the folder the Policy works in, of the files no tool may change.',
  }),
});

/**
 * The decoded options of `protected-paths`.
 */
export type ProtectedPathsOptions = typeof ProtectedPathsOptionsSchema.Type;

/**
 * The ways local options loosen the extended configuration's: each protected path they leave out.
 */
const pathLoosenings = (central: ProtectedPathsOptions, local: ProtectedPathsOptions) => {
  return Array.filterMap(central.paths, (glob) => {
    if (Array.contains(local.paths, glob)) {
      return Result.failVoid;
    }

    return Result.succeed(`no longer protects ${glob} from shell writes`);
  });
};

/**
 * The constructor `protected-paths` (P7): `{ "use": "protected-paths", "id": "…", "options": { "paths":
 * [".claude/settings.json"] } }` refuses a Bash command that would write a file the globs match, relative to the folder
 * the Policy works in: through a redirection, `tee`, an in-place edit, a copy, a move or a removal, also behind
 * wrappers and in `sh -c`, and refuses a language interpreter run (`python3`, `node`, …) whose code names a protected
 * path, since the kit cannot see what such code writes. The editing tools are left to Claude Code's permission prompt.
 * An extending configuration may add paths but not drop one.
 */
export const PROTECTED_PATHS = builtInConstructor({
  decide: ({ protectedPathsRule }, options) => {
    return protectedPathsRule(options);
  },
  failMode: 'closed',
  loosenings: pathLoosenings,
  matchers: Function.constant({
    events: ['PreToolUse'],
    tools: ['Bash'],
  }),
  name: 'protected-paths',
  options: ProtectedPathsOptionsSchema,
  rules: () => {
    return import('#src/features/paths/lib/protected-paths-rule.ts');
  },
  timeout: Duration.seconds(2),
});
