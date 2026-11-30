import { UiSchema } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import { Redacted, Schema } from 'effect';

import { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { PageNoticeSchema } from '#src/shared/model/page-notice.ts';

/**
 * What the connection page is told: the key form or the disconnect form was submitted, and the key connection or the
 * disconnection they started was saved, with the state the Worker answered, or failed with its message.
 */
export const ConnectionPageMessage = UiSchema.TaggedEnum({
  FailedConnectKey: {
    message: Schema.String,
  },
  FailedDisconnect: {
    message: Schema.String,
  },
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
 * What the connection page holds beside the connection status it queries: whether a change is in flight, the latest
 * notice, a confirmation or a failure, and how many keys its form submitted, each of which clears the form.
 */
export const ConnectionPageModel = Schema.Struct({
  busy: Schema.Boolean,
  notice: Schema.Option(PageNoticeSchema),
  submittedKeys: Schema.Finite,
});

/**
 * The message of a submitted key form: its key, redacted at once, or an empty one when the form had none.
 */
export const submittedKey = ({ fields }: Html.SubmitPayload) => {
  return ConnectionPageMessage.SubmittedKey({
    key: Redacted.make(fields.key ?? ''),
  });
};
