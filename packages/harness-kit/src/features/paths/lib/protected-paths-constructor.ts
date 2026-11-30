import { Array, Duration, Function, Result, Schema } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { GlobSchema } from '#src/shared/model/glob-match.ts';

/**
 * The options of `protected-paths`: `paths`, globs relative to the folder the Policy works in, and `hint`, the step
 * that clears a refusal, in place of the kit's own.
 */
const ProtectedPathsOptionsSchema = Schema.Struct({
  hint: Schema.optionalKey(Schema.NonEmptyString),
  paths: Schema.NonEmptyArray(GlobSchema),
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
 * wrappers and in `sh -c`. The editing tools are left to Claude Code's permission prompt. An extending configuration
 * may add paths but not drop one.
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
  name: PolicyConstructorNameSchema.make('protected-paths'),
  options: ProtectedPathsOptionsSchema,
  rules: () => {
    return import('#src/features/paths/lib/protected-paths-rule.ts');
  },
  timeout: Duration.seconds(2),
});
