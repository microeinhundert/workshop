import { Command, Component, Head, UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Effect, Function, Number, Option, pipe, Predicate, Redacted, Schema, String } from 'effect';

import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { CONNECTED_NOTICE, connectionNotice, INVALID_KEY_NOTICE, REMOVED_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { ConnectionStatusCard } from '#src/features/connections/ui/connection-status-card/connection-status-card.ts';
import { SetupGuide } from '#src/features/connections/ui/setup-guide/setup-guide.ts';
import { type CallFailure, callFailureMessage } from '#src/shared/model/call-failure.ts';
import { PageNoticeSchema } from '#src/shared/model/page-notice.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';
import { PageInset } from '#src/shared/ui/page-inset/page-inset.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

import styles from '#src/features/connections/pages/connection-page/connection-page.module.css';

/**
 * What the connection page is told: the key form or the disconnect form was submitted, and the connection change they
 * started was saved, with the state the Worker answered and the confirmation to show, or failed with its message.
 */
export const ConnectionPageMessage = UiSchema.TaggedEnum({
  FailedSetConnection: {
    message: Schema.String,
  },
  SubmittedDisconnect: {},
  SubmittedKey: {
    key: Schema.Redacted(Schema.String),
  },
  SucceededSetConnection: {
    confirmation: Schema.String,
    state: ConnectionStateSchema,
  },
});

/**
 * Props of the connection page: the confirmation its `notice` search parameter names after a change without
 * JavaScript, and the failure the server answered a key form posted without JavaScript with (`rejection`).
 */
export const ConnectionPageProps = Schema.Struct({
  notice: Schema.optionalKey(Schema.String),
  rejection: Schema.optionalKey(Schema.String),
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
 * The page's message once a connection change ended: saved, with its confirmation, or failed with its message.
 */
const settledChange = (confirmation: string) => {
  return Effect.match({
    onFailure: (failure: CallFailure) => {
      return ConnectionPageMessage.FailedSetConnection({
        message: callFailureMessage(failure),
      });
    },
    onSuccess: (state: typeof ConnectionStateSchema.Type) => {
      return ConnectionPageMessage.SucceededSetConnection({
        confirmation,
        state,
      });
    },
  });
};

/**
 * Saves the connection the page's forms choose for the signed-in user: the key the key form submitted, or no saved key
 * for the disconnect form. The key is redacted in its arguments, so the message log never records it. Runs queue, one
 * at a time, and the page starts one only while none is pending, so a form submitted during a run is ignored. The
 * Worker verifies a key before it saves it, so the page shows the new state only once it answers: a saved change
 * writes that state into the connection status, which is therefore not fetched again. It answers with the page's own
 * message, a failure included.
 */
export class SetConnection extends Command.Service<SetConnection>()('@studio/site/features/connections/pages/connection-page/connection-page/SetConnection', {
  args: {
    key: Schema.String.pipe(Schema.Redacted, Schema.optionalKey),
  },
  invalidates: () => {
    return [ConnectionStatus];
  },
  mode: 'queue',
  success: ConnectionPageMessage,
  writes: (message) => {
    if (!Predicate.isTagged(message, 'SucceededSetConnection')) {
      return [];
    }

    return [ConnectionStatus.set({}, message.state)];
  },
}) {
  /**
   * The command answered by the Studio RPC client: it connects the key the choice carries and disconnects otherwise.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return ({ key }) => {
        return Option.match(Option.fromUndefinedOr(key), {
          onNone: () => {
            return client.Disconnect().pipe(settledChange(REMOVED_NOTICE));
          },
          onSome: (chosen) => {
            return client
              .Connect({
                key: chosen,
              })
              .pipe(settledChange(CONNECTED_NOTICE));
          },
        });
      };
    }),
  );
}

/**
 * The notice the page opens with: the failure the server answered a posted key with, else the confirmation its
 * `notice` search parameter names, else none.
 */
const initialNotice = (props: typeof ConnectionPageProps.Type) => {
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
const submittedKey = ({ fields }: Html.SubmitPayload) => {
  return ConnectionPageMessage.SubmittedKey({
    key: Redacted.make(fields.key ?? ''),
  });
};

/**
 * The connection page without its query and command layers, where the user saves, replaces or removes their BFL key.
 * With JavaScript the forms run {@link SetConnection} and update the page in place; without it they post to the
 * server, which answers with this page. Its Model holds no copy of the connection status it queries.
 */
export const ConnectionPageNoDeps = Html.component({
  message: ConnectionPageMessage,
  model: ConnectionPageModel,
  name: 'ConnectionPage',
  props: ConnectionPageProps,
  queries: {
    status: {
      args: Function.constant({}),
      query: ConnectionStatus,
    },
  },
  restore: (model) => {
    return ConnectionPageModel.make({
      ...model,
      busy: false,
    });
  },
}).make({
  head: () => {
    return [Head.title('Connection')];
  },
  init: ($) => {
    return {
      busy: false,
      notice: initialNotice($.props),
      submittedKeys: 0,
    };
  },
  update: {
    FailedSetConnection: ($, { message }) => {
      return $.evolve({
        busy: false,
        notice: Option.some({
          failed: true,
          message,
        }),
      });
    },
    SubmittedDisconnect: ($) => {
      if ($.model.busy) {
        return $.model;
      }

      return $.evolve({
        busy: true,
      }).run(SetConnection.make());
    },
    SubmittedKey: ($, { key }) => {
      if ($.model.busy) {
        return $.model;
      }

      if (key.pipe(Redacted.value, String.isEmpty)) {
        return $.evolve({
          notice: Option.some({
            failed: true,
            message: INVALID_KEY_NOTICE,
          }),
          submittedKeys: Number.increment,
        });
      }

      return $.evolve({
        busy: true,
        submittedKeys: Number.increment,
      }).run(
        SetConnection.make({
          key,
        }),
      );
    },
    SucceededSetConnection: ($, { confirmation }) => {
      return $.evolve({
        busy: false,
        notice: Option.some({
          failed: false,
          message: confirmation,
        }),
      });
    },
  },
  view: (h, model) => {
    return PageShell(h, {
      content: [
        PageInset(h, 'page').children(
          h.div.class(styles.layout).children(
            ConnectionStatusCard(h, {
              onConnect: submittedKey,
              onDisconnect: ConnectionPageMessage.SubmittedDisconnect(),
              props: {
                ...model,
                status: h.queries.status,
              },
            }),
            SetupGuide(h),
          ),
        ),
      ],
      heading: [
        PageHeader(h, {
          facts: ['Connect Black Forest Labs. Keep creating in chat.'],
          props: {
            sticky: true,
            title: 'Connection',
          },
        }),
      ],
    });
  },
});

/**
 * The connection page, answering its query and command through the Studio RPC client the entry provides: over HTTP in
 * the browser and in process on the server.
 */
export const ConnectionPage = ConnectionPageNoDeps.pipe(Component.provide([ConnectionStatus.layer, SetConnection.layer]));
