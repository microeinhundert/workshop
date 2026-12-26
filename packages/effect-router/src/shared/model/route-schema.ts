import type { Schema } from 'effect';

/**
 * A schema that reads and writes without a service of its own, as the page has none to give.
 */
export type RouteSchema = Schema.Codec<unknown, unknown>;
