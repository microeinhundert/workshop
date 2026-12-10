// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Effect, Schema } from 'effect';

/**
 * An environment variable that turns a hook manager's hooks off, such as husky's `HUSKY=0`, as a configuration writes
 * it (`{ name, value, onlyIfExists? }`): refused only where `onlyIfExists` (a path relative to the working copy, such
 * as `.husky`) exists, or always without it.
 */
export const HookDisableEnvSchema = Schema.Struct({
  name: Schema.NonEmptyString.annotate({
    description: "The name of the environment variable that turns a hook manager's hooks off.",
    examples: ['HUSKY'],
  }),
  onlyIfExists: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: 'A path relative to the working copy; the variable is refused only where it exists, and always when absent.',
      examples: ['.husky'],
    }),
  ),
  value: Schema.String.annotate({
    description: 'The value of the variable that turns the hooks off.',
    examples: ['0'],
  }),
});

/**
 * A hook-disable variable.
 */
export type HookDisableEnv = typeof HookDisableEnvSchema.Type;

/**
 * A route that is refused unless the configuration switches it off, described for the reference by the route.
 */
const refused = (route: string) => {
  return Schema.Boolean.annotate({
    description: `Whether ${route} is refused.`,
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed(true)));
};

/**
 * The hook-disable variable refused when a configuration names none: husky's `HUSKY=0`, where `.husky` exists.
 */
const HUSKY = HookDisableEnvSchema.make({
  name: 'HUSKY',
  onlyIfExists: '.husky',
  value: '0',
});

/**
 * The options of `hook-bypass`, as a configuration writes them. Each option's meaning and default are on the option
 * itself, its `description` annotation and decoding default, which the reference (`optionsReference`) and the docs
 * site's option tables render.
 */
export const HookBypassOptionsSchema = Schema.Struct({
  disableEnvs: Schema.Array(HookDisableEnvSchema)
    .annotate({
      description: "The variables that turn a hook manager's hooks off, each `{ name, value, onlyIfExists? }`, refused when set before the command or in the session's environment (only where `onlyIfExists` exists, when given).",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed([HUSKY]))),
  hooksPath: refused("`core.hooksPath` set on the command line, through git's config variables, or with `git config` in a line that commits"),
  noVerify: refused('`--no-verify`, and `-n` on a commit (also inside `-nm`),'),
});

/**
 * The decoded options of `hook-bypass`.
 */
export type HookBypassOptions = typeof HookBypassOptionsSchema.Type;

/**
 * Whether two hook-disable variables are the same rule.
 */
export const sameDisableEnv = Schema.toEquivalence(HookDisableEnvSchema);
