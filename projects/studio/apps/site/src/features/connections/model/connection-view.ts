import { LookupTable } from '@microeinhundert/effect-kit';
import { Function, Option, Schema, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { ERASED_NOTICE } from '#src/features/connections/model/erasure-copy.ts';
import { type CallFailure, causeFailureMessage } from '#src/shared/model/call-failure.ts';
import { type PageNotice, PageNoticeSchema } from '#src/shared/model/page-notice.ts';

/**
 * What the connection page shows: whether a key is saved, and the latest notice with whether it reports a failure.
 */
export const ConnectionNoticeSchema = /* @__PURE__ */ PageNoticeSchema.mapFields(
  /* @__PURE__ */ Struct.assign({
    connected: Schema.Boolean,
  }),
);

/**
 * What the connection page shows while a change may be in flight: `busy` while any change runs, which locks the forms,
 * and `verifying` while a key connection runs, which labels the key form's button.
 */
const ConnectionViewSchema = /* @__PURE__ */ ConnectionNoticeSchema.mapFields(
  /* @__PURE__ */ Struct.assign({
    busy: Schema.Boolean,
    verifying: Schema.Boolean,
  }),
);

/**
 * What the connection page shows while a change may be in flight.
 */
export type ConnectionView = typeof ConnectionViewSchema.Type;

/**
 * What the connection page shows: whether a key is saved, and the latest notice with whether it reports a failure.
 */
export type ConnectionNotice = typeof ConnectionNoticeSchema.Type;

/**
 * What the connection page has in flight, one activity at a time: none, a key being connected, the saved key being
 * removed or all the user's data being erased. The page starts one only while it is idle, so a key change and the
 * erasure exclude each other, and only the answer of the activity in flight ends it.
 */
export const ConnectionChangeSchema = Schema.TaggedUnion({
  Connecting: {},
  Disconnecting: {},
  Erasing: {},
  Idle: {},
});

/**
 * What the connection page has in flight.
 */
export type ConnectionChange = typeof ConnectionChangeSchema.Type;

/**
 * No change in flight.
 */
export const NO_CHANGE: ConnectionChange = ConnectionChangeSchema.cases.Idle.make({});

/**
 * A key is being connected.
 */
export const CONNECTING: ConnectionChange = ConnectionChangeSchema.cases.Connecting.make({});

/**
 * The saved key is being removed.
 */
export const DISCONNECTING: ConnectionChange = ConnectionChangeSchema.cases.Disconnecting.make({});

/**
 * All the user's data is being erased.
 */
export const ERASING: ConnectionChange = ConnectionChangeSchema.cases.Erasing.make({});

/**
 * Whether anything is in flight on the page: a key change or the erasure.
 */
export const isChanging = (change: ConnectionChange) => {
  return !ConnectionChangeSchema.guards.Idle(change);
};

/**
 * Whether the saved key is being changed, which the erasure waits for.
 */
export const isChangingKey = (change: ConnectionChange) => {
  return ConnectionChangeSchema.guards.Connecting(change) || ConnectionChangeSchema.guards.Disconnecting(change);
};

/**
 * What last happened on the connection page, which its notice tells: a key was connected, the saved key was removed,
 * everything was erased, or a change failed with its message.
 */
export const ConnectionOutcomeSchema = Schema.TaggedUnion({
  Connected: {},
  Erased: {},
  Failed: {
    message: Schema.String,
  },
  Removed: {},
});

/**
 * What last happened on the connection page.
 */
export type ConnectionOutcome = typeof ConnectionOutcomeSchema.Type;

/**
 * The notice shown when a submitted key is not a valid BFL API key.
 */
export const INVALID_KEY_NOTICE = 'Enter a valid BFL API key.';

/**
 * The notice shown when the key form is submitted blank.
 */
export const MISSING_KEY_NOTICE = 'Paste your BFL API key first';

/**
 * The confirmation shown once a key was connected.
 */
export const CONNECTED_NOTICE = 'You’re connected. Return to your ChatGPT conversation to continue.';

/**
 * The confirmation shown once the saved key was removed.
 */
export const REMOVED_NOTICE = 'Saved key removed. You can reconnect at any time.';

/**
 * The outcomes the connection page confirms after a change without JavaScript, by the name its `notice` query
 * parameter uses.
 */
const NAMED_OUTCOMES = LookupTable.make({
  connected: ConnectionOutcomeSchema.cases.Connected.make({}),
  removed: ConnectionOutcomeSchema.cases.Removed.make({}),
});

/**
 * The outcome a `notice` query parameter names, if it is a known one.
 */
export const connectionOutcome = (name: string) => {
  return NAMED_OUTCOMES.lookup(name);
};

/**
 * The notice that tells an outcome: its confirmation, or the message of the change that failed.
 */
export const outcomeNotice = ConnectionOutcomeSchema.match({
  Connected: (): PageNotice => {
    return {
      failed: false,
      message: CONNECTED_NOTICE,
    };
  },
  Erased: (): PageNotice => {
    return {
      failed: false,
      message: ERASED_NOTICE,
    };
  },
  Failed: ({ message }): PageNotice => {
    return {
      failed: true,
      message,
    };
  },
  Removed: (): PageNotice => {
    return {
      failed: false,
      message: REMOVED_NOTICE,
    };
  },
});

/**
 * Label of the key form's submit button, which reflects a running verification and whether a key is already saved.
 */
export const submitLabel = (view: ConnectionView) => {
  if (view.verifying) {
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
 * The visual state of the latest notice.
 */
export const noticeTone = (view: ConnectionNotice) => {
  if (view.failed) {
    return 'error';
  }

  return 'success';
};

/**
 * The result of the connection status query the connection card shows.
 */
export type ConnectionStatusResult = AsyncResult.AsyncResult<typeof ConnectionStateSchema.Type, CallFailure>;

/**
 * What the connection card is drawn from: the change in flight, the latest outcome and the result of the status query.
 */
export interface ConnectionCardState {
  readonly change: ConnectionChange;
  readonly notice: Option.Option<ConnectionOutcome>;
  readonly status: ConnectionStatusResult;
}

/**
 * No notice: the status region stays empty.
 */
const NO_NOTICE: PageNotice = {
  failed: false,
  message: '',
};

/**
 * Whether the connection status says a key is saved; not while it loads or failed before it held a value, when the
 * card shows the state a new user starts in.
 */
export const isConnected = (status: ConnectionStatusResult) => {
  return Option.exists(AsyncResult.value(status), ({ connected }) => {
    return connected;
  });
};

/**
 * Whether an outcome confirms the opposite of the saved state the status query loaded, as a `?notice=removed` address
 * reopened while a key is saved does: a confirmation never contradicts the state the card shows beside it.
 */
const contradictsStatus = (outcome: ConnectionOutcome, status: ConnectionStatusResult) => {
  return Option.exists(AsyncResult.value(status), ({ connected }) => {
    return ConnectionOutcomeSchema.match(outcome, {
      Connected: Function.constant(!connected),
      Erased: Function.constFalse,
      Failed: Function.constFalse,
      Removed: Function.constant(connected),
    });
  });
};

/**
 * The notice the card shows: the latest outcome's unless it contradicts the loaded status, else the failure of a status
 * query that never held a value, else none.
 */
const shownNotice = (state: ConnectionCardState): PageNotice => {
  if (Option.isSome(state.notice) && !contradictsStatus(state.notice.value, state.status)) {
    return outcomeNotice(state.notice.value);
  }

  if (AsyncResult.isFailure(state.status) && state.status.pipe(AsyncResult.value, Option.isNone)) {
    return {
      failed: true,
      message: causeFailureMessage(state.status.cause),
    };
  }

  return NO_NOTICE;
};

/**
 * What the connection card shows: the saved state once loaded, the notice, and the forms disabled while a change runs.
 */
export const connectionCardView = (state: ConnectionCardState): ConnectionView => {
  return {
    ...shownNotice(state),
    busy: isChanging(state.change),
    connected: isConnected(state.status),
    verifying: ConnectionChangeSchema.guards.Connecting(state.change),
  };
};
