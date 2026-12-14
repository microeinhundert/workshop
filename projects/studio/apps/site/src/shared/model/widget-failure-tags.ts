import { Schema } from 'effect';

/**
 * The tags of the failures the widget reports through its error reporters (`HostRequestFailed`,
 * `HydrationChunkUnavailable`, `PhotoNotEncoded`, `PhotoUploadFailed`, `ReloadMarkUnavailable`): a widget failure
 * report that carries one as its error type keeps it on its way out of the Worker.
 */
export const WidgetFailureTagSchema = Schema.Literals(['HostRequestFailed', 'HydrationChunkUnavailable', 'PhotoNotEncoded', 'PhotoUploadFailed', 'ReloadMarkUnavailable']);
