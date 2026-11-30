import { Effect, Schema } from 'effect';

/**
 * An environment variable that turns a hook manager's hooks off, such as husky's `HUSKY=0`, as a configuration writes
 * it (`{ name, value, onlyIfExists? }`): refused only where `onlyIfExists` (a path relative to the working copy, such as
 * `.husky`) exists, or always without it.
 */
export const HookDisableEnvSchema = Schema.Struct({
  name: Schema.NonEmptyString,
  onlyIfExists: Schema.optionalKey(Schema.NonEmptyString),
  value: Schema.String,
});

/**
 * A hook-disable variable.
 */
export type HookDisableEnv = typeof HookDisableEnvSchema.Type;

/**
 * A route that is refused unless the configuration switches it off.
 */
const REFUSED = Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(true)));

/**
 * The hook-disable variable refused when a configuration names none: husky's `HUSKY=0`, where `.husky` exists.
 */
const HUSKY = HookDisableEnvSchema.make({
  name: 'HUSKY',
  onlyIfExists: '.husky',
  value: '0',
});

/**
 * The options of `hook-bypass`: `noVerify` (`--no-verify`, `-n` on a commit), `hooksPath` (`core.hooksPath` set on the
 * command line or with `git config` in a line that commits), both on unless set to `false`, and `disableEnvs`, the
 * variables that turn a hook manager off (`HUSKY=0` where `.husky` exists, unless given).
 */
export const HookBypassOptionsSchema = Schema.Struct({
  disableEnvs: Schema.Array(HookDisableEnvSchema).pipe(Schema.withDecodingDefaultKey(Effect.succeed([HUSKY]))),
  hooksPath: REFUSED,
  noVerify: REFUSED,
});

/**
 * The decoded options of `hook-bypass`.
 */
export type HookBypassOptions = typeof HookBypassOptionsSchema.Type;

/**
 * Whether two hook-disable variables are the same rule.
 */
export const sameDisableEnv = Schema.toEquivalence(HookDisableEnvSchema);
