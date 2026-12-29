import { Schema } from 'effect';

/**
 * How the voice of the Show that began last is: `preparing` while its announcement is made, `ready` once the Stage can
 * get it, and `silent` where there is none to get. Where the Stage gets the generic words although an artist was
 * named, it is `tooLong` for a name that takes longer to say than the Opening has room for, and `unsayable` for one the
 * voice cannot say. Before any Show it is `ready`, since nothing has gone wrong yet.
 */
export const VoiceState = Schema.Literals(['preparing', 'ready', 'silent', 'tooLong', 'unsayable']);

/**
 * How the voice of the Show that began last is.
 */
export type VoiceState = typeof VoiceState.Type;
