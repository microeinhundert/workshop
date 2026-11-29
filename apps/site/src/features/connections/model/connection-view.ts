import { type MutationProgress, MutationProgressSchema } from '@studio/ui/shared/model/mutation-progress.ts';
import { Option, Schema, Struct } from 'effect';

import { isKeyOf } from '#src/shared/lib/key-of.ts';
import { PageNoticeSchema } from '#src/shared/model/page-notice.ts';

/**
 * What the connection page shows: whether a key is saved, and the latest notice with whether it reports a failure.
 */
export const ConnectionNoticeSchema = PageNoticeSchema.mapFields(
  Struct.assign({
    connected: Schema.Boolean,
  }),
);

/**
 * What the connection page shows while it may be verifying a key.
 */
const ConnectionViewSchema = ConnectionNoticeSchema.mapFields(
  Struct.assign({
    busy: Schema.Boolean,
  }),
);

/**
 * What the connection page shows while it may be verifying a key.
 */
export type ConnectionView = typeof ConnectionViewSchema.Type;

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
const CONNECTION_NOTICES = {
  connected: CONNECTED_NOTICE,
  removed: REMOVED_NOTICE,
} satisfies {
  readonly [key: string]: string;
};

/**
 * The confirmation a `notice` query parameter names, if it is a known one.
 */
export const connectionNotice = (name: string) => {
  return Option.map(Option.liftPredicate(name, isKeyOf(CONNECTION_NOTICES)), (known) => {
    return CONNECTION_NOTICES[known];
  });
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
 * The page after its latest notice and the progress of its connection change: the failure of the last change wins
 * over the notice, and the forms are disabled while a change runs.
 */
export const connectionView = (notice: ConnectionNotice, change: MutationProgress): ConnectionView => {
  return MutationProgressSchema.match(change, {
    Busy: () => {
      return {
        ...notice,
        busy: true,
      };
    },
    Failed: ({ reason }) => {
      return {
        busy: false,
        connected: notice.connected,
        failed: true,
        message: reason,
      };
    },
    Idle: () => {
      return {
        ...notice,
        busy: false,
      };
    },
  });
};
