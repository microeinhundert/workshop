import { Schema } from 'effect';

/**
 * The body Remote Control refuses a request with: its reason (`errorMessage`, Remote Control's own key) and, where the
 * stage's guard refused one field of a command, that field by its path from `Command`
 * (`Command.Fixtures[1].Index`), as the guard writes it (`BodyOf` in `RemoteControlGuard.cpp`). A refusal of a route, a
 * function, a property or the request as a whole carries no field.
 */
export const Refusal = Schema.Struct({
  errorMessage: Schema.String,
  field: Schema.optionalKey(Schema.String),
});

/**
 * The body Remote Control refuses a request with.
 */
export type Refusal = typeof Refusal.Type;
