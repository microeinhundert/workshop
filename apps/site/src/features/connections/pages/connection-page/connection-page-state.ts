import type { Html } from '@effect/ui/html';
import { Option, pipe, Predicate, Redacted } from 'effect';

import { connectionNotice } from '#src/features/connections/model/connection-view.ts';
import { ConnectionPageMessage, type ConnectionPageProps } from '#src/features/connections/pages/connection-page/connection-page-messages.ts';

/**
 * The notice the page opens with: the failure the server answered a posted key with, else the confirmation its
 * `notice` search parameter names, else none.
 */
export const initialNotice = (props: typeof ConnectionPageProps.Type) => {
  if (Predicate.isNotUndefined(props.rejection)) {
    return Option.some({
      failed: true,
      message: props.rejection,
    });
  }

  return pipe(
    Option.fromUndefinedOr(props.notice),
    Option.flatMap(connectionNotice),
    Option.map((message) => {
      return {
        failed: false,
        message,
      };
    }),
  );
};

/**
 * The message of a submitted key form: its key, redacted at once, or an empty one when the form had none.
 */
export const submittedKey = ({ fields }: Html.SubmitPayload) => {
  return ConnectionPageMessage.SubmittedKey({
    key: Redacted.make(fields.key ?? ''),
  });
};
