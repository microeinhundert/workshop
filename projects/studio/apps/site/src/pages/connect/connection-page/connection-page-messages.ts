import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { ConnectionChangeSchema, ConnectionOutcomeSchema } from '#src/features/connections/model/connection-view.ts';

/**
 * What the connection page is told: the erasure started or ended without erasing, the key form submitted a key or the
 * disconnect form was submitted, and the key
 * connection or the disconnection they started was saved, with the state the Worker answered, or failed with its
 * message: the Worker's rejection of the key, which the key form shows, or the failure of the disconnect, which the
 * page's notice shows.
 */
export const ConnectionPageMessage = UiSchema.TaggedEnum({
  EndedErase: {},
  FailedConnectKey: {
    message: Schema.String,
  },
  FailedDisconnect: {
    message: Schema.String,
  },
  StartedErase: {},
  SubmittedDisconnect: {},
  SubmittedKey: {
    key: Schema.Redacted(Schema.String),
  },
  SucceededConnectKey: {
    state: ConnectionStateSchema,
  },
  SucceededDisconnect: {
    state: ConnectionStateSchema,
  },
  SucceededErase: {},
});

/**
 * Props of the connection page, which only seed its `init` and do not follow later changes (hence `initial`): the
 * confirmation its `notice` search parameter names after a change without JavaScript (`initialNotice`; the route's
 * search parameter keeps the name `notice`, which is part of the URL), and the failure the server answered a key form
 * posted without JavaScript with (`initialRejection`).
 */
export const ConnectionPageProps = Schema.Struct({
  initialNotice: Schema.optionalKey(Schema.String),
  initialRejection: Schema.optionalKey(Schema.String),
});

/**
 * What the connection page holds beside the connection status it queries: the change of the saved key in flight, the
 * latest outcome its notice tells, a confirmation or a failure, and the Worker's rejection of the last key the key form
 * submitted.
 */
export const ConnectionPageModel = Schema.Struct({
  change: ConnectionChangeSchema,
  notice: Schema.Option(ConnectionOutcomeSchema),
  rejection: Schema.Option(Schema.String),
});
