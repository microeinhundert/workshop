import { Command, Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Function, Option, Predicate, type Redacted, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import type { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { CONNECTED_NOTICE, REMOVED_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { ConnectionStatusCard } from '#src/features/connections/ui/connection-status-card/connection-status-card.ts';
import { SetupGuide } from '#src/features/connections/ui/setup-guide/setup-guide.ts';
import { ConnectionPageMessage, ConnectionPageModel, ConnectionPageProps } from '#src/pages/connect/connection-page/connection-page-messages.ts';
import { initialRejection, openingNotice } from '#src/pages/connect/connection-page/connection-page-state.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { type CallFailure, settleCall } from '#src/shared/model/call-failure.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

import styles from '#src/pages/connect/connection-page/connection-page.module.css';

/**
 * Saves the key the key form submitted for the signed-in user. The key is redacted in its arguments, so the message log
 * never records it. Runs queue, one at a time, and the page starts one only while none is pending, so a form submitted
 * during a run is ignored. The Worker verifies a key before it saves it, so the page shows the new state only once it
 * answers: a saved key writes that state into the connection status, which is therefore not fetched again. It answers
 * with the page's own message, a failure included.
 */
export class ConnectKey extends Command.Service<ConnectKey>()('@microeinhundert/studio-site/pages/connect/connection-page/connection-page/ConnectKey', {
  args: {
    key: Schema.Redacted(Schema.String),
  },
  invalidates: () => {
    return [ConnectionStatus];
  },
  mode: 'queue',
  success: ConnectionPageMessage,
  writes: (message) => {
    if (!Predicate.isTagged(message, 'SucceededConnectKey')) {
      return [];
    }

    return [ConnectionStatus.set({}, message.state)];
  },
}) {
  /**
   * The command answered by the Studio RPC client: it connects the key its arguments carry.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return ({ key }) => {
        return studioRpcClient
          .Connect({
            key,
          })
          .pipe(
            settleCall({
              onFailure: (message) => {
                return ConnectionPageMessage.FailedConnectKey({
                  message,
                });
              },
              onSuccess: (state: typeof ConnectionStateSchema.Type) => {
                return ConnectionPageMessage.SucceededConnectKey({
                  state,
                });
              },
            }),
          );
      };
    }),
  );
}

/**
 * Removes the saved key of the signed-in user, which the disconnect form asked for. Queued and written into the
 * connection status like {@link ConnectKey}, and answering with the page's own message, a failure included.
 */
export class Disconnect extends Command.Service<Disconnect>()('@microeinhundert/studio-site/pages/connect/connection-page/connection-page/Disconnect', {
  args: {},
  invalidates: () => {
    return [ConnectionStatus];
  },
  mode: 'queue',
  success: ConnectionPageMessage,
  writes: (message) => {
    if (!Predicate.isTagged(message, 'SucceededDisconnect')) {
      return [];
    }

    return [ConnectionStatus.set({}, message.state)];
  },
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return () => {
        return studioRpcClient.Disconnect().pipe(
          settleCall({
            onFailure: (message) => {
              return ConnectionPageMessage.FailedDisconnect({
                message,
              });
            },
            onSuccess: (state: typeof ConnectionStateSchema.Type) => {
              return ConnectionPageMessage.SucceededDisconnect({
                state,
              });
            },
          }),
        );
      };
    }),
  );
}

/**
 * The page's message for the key its key form submitted.
 */
const submittedKey = (key: Redacted.Redacted) => {
  return ConnectionPageMessage.SubmittedKey({
    key,
  });
};

/**
 * The props of the page's header.
 */
const HEADER = {
  sticky: true,
  subline: 'Connect Black Forest Labs. Keep creating in chat.',
  title: 'Connection',
};

/**
 * Whether the loaded connection status says a key is saved; not while it loads or failed before it held a value.
 */
const isConnected = (status: AsyncResult.AsyncResult<typeof ConnectionStateSchema.Type, CallFailure>) => {
  return Option.exists(AsyncResult.value(status), ({ connected }) => {
    return connected;
  });
};

/**
 * The notice of a failed change: its message.
 */
const failedNotice = (message: string) => {
  return Option.some({
    failed: true,
    message,
  });
};

/**
 * The connection page without its query and command layers, where the user saves, replaces or removes their BFL key.
 * With JavaScript the forms run {@link ConnectKey} and {@link Disconnect} and update the page in place; without it they post to the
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
      notice: openingNotice($.props),
      rejection: initialRejection($.props),
    };
  },
  update: {
    FailedConnectKey: ($, { message }) => {
      return $.evolve({
        busy: false,
        rejection: Option.some(message),
      });
    },
    FailedDisconnect: ($, { message }) => {
      return $.evolve({
        busy: false,
        notice: failedNotice(message),
      });
    },
    SubmittedDisconnect: ($) => {
      if ($.model.busy) {
        return $.model;
      }

      return $.evolve({
        busy: true,
      }).run(Disconnect.make());
    },
    SubmittedKey: ($, { key }) => {
      if ($.model.busy) {
        return $.model;
      }

      return $.evolve({
        busy: true,
        rejection: Option.none(),
      }).run(
        ConnectKey.make({
          key,
        }),
      );
    },
    SucceededConnectKey: ($) => {
      return $.evolve({
        busy: false,
        notice: Option.some({
          failed: false,
          message: CONNECTED_NOTICE,
        }),
      });
    },
    SucceededDisconnect: ($) => {
      return $.evolve({
        busy: false,
        notice: Option.some({
          failed: false,
          message: REMOVED_NOTICE,
        }),
      });
    },
  },
  view: (h, model) => {
    return PageShell(h, {
      content: [
        PageInset(h, PAGE_INSET.page).children(
          h.div.class(styles.layout).children(
            ConnectionStatusCard(h, {
              onConnect: submittedKey,
              onDisconnect: ConnectionPageMessage.SubmittedDisconnect(),
              props: {
                ...model,
                status: h.queries.status,
              },
            }),
            SetupGuide(h, {
              props: {
                connected: isConnected(h.queries.status),
              },
            }),
          ),
        ),
      ],
      heading: [
        PageHeader(h, {
          props: HEADER,
        }),
      ],
    });
  },
});

/**
 * The connection page, answering its query and command through the Studio RPC client the entry provides: over HTTP in
 * the browser and in process on the server.
 */
export const ConnectionPage = ConnectionPageNoDeps.pipe(Component.provide([ConnectionStatus.layer, ConnectKey.layer, Disconnect.layer]));
