import { Effect, Option, Schema } from 'effect';

import { sessionVariable } from '#src/shared/lib/session-variable.ts';

/**
 * The environment variable that turns the kit's debug output on when it is true, such as `1`: a hook's debug log, and
 * the debug lines of the package's build.
 */
const DEBUG_VARIABLE = 'HARNESS_KIT_DEBUG';

/**
 * The values that turn the debug output on, those `Config.Boolean` reads as true. A hand copy of effect's
 * `Schema.TrueLiterals`, which effect marks `@internal` in `src/Schema.ts`: its declaration build strips the export
 * from `dist/Schema.d.ts` on purpose, so it cannot be imported with types and no version will declare it. The copy
 * stays.
 */
const TRUE_VALUES = Schema.Literals(['1', 'on', 'true', 'y', 'yes']);

/**
 * Whether the debug output is on: `HARNESS_KIT_DEBUG` set to a true value (`1`, `true`, `yes`, `on`, `y`) in the
 * environment; off when it is unset or any other value, so nothing fails over its debug switch.
 */
export const debugEnabled = Effect.map(sessionVariable(DEBUG_VARIABLE), Option.exists(Schema.is(TRUE_VALUES)));
