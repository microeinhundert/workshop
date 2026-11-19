import { Record, Schema } from 'effect';

/**
 * What the connection page shows: whether a key is saved, and the latest notice with whether it reports a failure.
 */
export const ConnectionNoticeSchema = Schema.Struct({ connected: Schema.Boolean, failed: Schema.Boolean, message: Schema.String });

/**
 * What the connection page shows while it may be verifying a key.
 */
export interface ConnectionView extends ConnectionNotice {
  readonly busy: boolean;
}

/**
 * What the connection page shows: whether a key is saved, and the latest notice with whether it reports a failure.
 */
export type ConnectionNotice = typeof ConnectionNoticeSchema.Type;

/**
 * The notice shown when a submitted key is not a valid BFL API key.
 */
export const INVALID_KEY_NOTICE = 'Enter a valid BFL API key.';

/**
 * The confirmation shown once a key was connected.
 */
export const CONNECTED_NOTICE = 'You’re connected. Return to your ChatGPT conversation to continue.';

/**
 * The confirmation shown once the saved key was removed.
 */
export const REMOVED_NOTICE = 'Saved key removed. You can reconnect at any time.';

/**
 * Confirmations the connection page shows after a change without JavaScript, by the name its `notice` query
 * parameter uses.
 */
const CONNECTION_NOTICES: Record.ReadonlyRecord<string, string> = { connected: CONNECTED_NOTICE, removed: REMOVED_NOTICE };

/**
 * The confirmation a `notice` query parameter names, if it is a known one.
 */
export const connectionNotice = (name: string) => {
  return Record.get(CONNECTION_NOTICES, name);
};

/**
 * Label of the key form's submit button, which reflects a running verification and whether a key is already saved.
 */
export const submitLabel = (view: ConnectionView) => {
  if (view.busy) {
    return 'Verifying…';
  }

  if (view.connected) {
    return 'Update connection';
  }

  return 'Connect BFL';
};

/**
 * The connection state's label.
 */
export const connectionLabel = (view: ConnectionNotice) => {
  if (view.connected) {
    return 'Connected';
  }

  return 'Not connected';
};

/**
 * The visual state of the connection pill.
 */
export const connectionTone = (view: ConnectionNotice) => {
  if (view.connected) {
    return 'ready';
  }

  return 'idle';
};

/**
 * The visual state of the latest notice.
 */
export const noticeTone = (view: ConnectionNotice) => {
  if (view.failed) {
    return 'error';
  }

  return 'success';
};

/**
 * The page while a connection change is being verified: the forms are disabled and the notice stays.
 */
export const changeStarted = (view: ConnectionView): ConnectionView => {
  return { ...view, busy: true };
};

/**
 * The page after a connection change failed: the saved state stays and the notice explains the failure.
 */
export const changeFailed = (view: ConnectionView, reason: string): ConnectionView => {
  return { ...view, busy: false, failed: true, message: reason };
};

/**
 * The page after a connection change succeeded: whether a key is now saved, with the change's confirmation.
 */
export const changeSucceeded = (connected: boolean, confirmation: string): ConnectionView => {
  return { busy: false, connected, failed: false, message: confirmation };
};

/**
 * The page after the form submitted a key that is not even well-formed; nothing was sent.
 */
export const keyRejected = (view: ConnectionView): ConnectionView => {
  return { ...view, failed: true, message: INVALID_KEY_NOTICE };
};
