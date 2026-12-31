import { Schema } from 'effect';

/**
 * A command that carries nothing. A struct without fields takes any field there is, so the check refuses them.
 */
export const EmptyCommand = Schema.Struct({}).check(Schema.isMaxProperties(0));
