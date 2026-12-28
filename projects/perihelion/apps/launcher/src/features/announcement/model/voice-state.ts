import { Schema } from 'effect';

/**
 * How the voice of the Show that began last is: `preparing` while its announcement is made, `ready` once the Stage can
 * get it, and `silent` where there is none to get. Before any Show it is `ready`, since nothing has gone wrong yet.
 */
export const VoiceState = Schema.Literals(['preparing', 'ready', 'silent']);

/**
 * How the voice of the Show that began last is.
 */
export type VoiceState = typeof VoiceState.Type;
