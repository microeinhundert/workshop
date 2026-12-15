import { Command, Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Function, Option, Predicate, Schema } from 'effect';

import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import type { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { CONNECTING, ConnectionChangeSchema, ConnectionOutcomeSchema, DISCONNECTING, ERASING, isChanging, isChangingKey, isConnected, NO_CHANGE } from '#src/features/connections/model/connection-view.ts';
import { SetupGuide } from '#src/features/connections/ui/setup-guide/setup-guide.ts';
import { ConnectionPageColumn } from '#src/pages/connect/connection-page/connection-page-column.ts';
import { ConnectionPageMessage, ConnectionPageModel, ConnectionPageProps } from '#src/pages/connect/connection-page/connection-page-messages.ts';
import { initialRejection, openingNotice } from '#src/pages/connect/connection-page/connection-page-state.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { settleCall } from '#src/shared/model/call-failure.ts';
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
 * The props of the page's header.
 */
const HEADER = {
  sticky: true,
  subline: 'Connect Black Forest Labs. Keep creating in chat.',
  title: 'Connection',
};

/**
 * The change in flight once a key connection answered: none, while another activity in flight stays.
 */
const afterConnect = ConnectionChangeSchema.match({
  Connecting: Function.constant(NO_CHANGE),
  Disconnecting: Function.constant(DISCONNECTING),
  Erasing: Function.constant(ERASING),
  Idle: Function.constant(NO_CHANGE),
});

/**
 * The change in flight once a disconnect answered: none, while another activity in flight stays.
 */
const afterDisconnect = ConnectionChangeSchema.match({
  Connecting: Function.constant(CONNECTING),
  Disconnecting: Function.constant(NO_CHANGE),
  Erasing: Function.constant(ERASING),
  Idle: Function.constant(NO_CHANGE),
});

/**
 * The change in flight once the erasure ended: none; a key change stays, since the page ignores an erasure that starts
 * beside one but the erasure ends whichever way it started.
 */
const afterErase = ConnectionChangeSchema.match({
  Connecting: Function.constant(CONNECTING),
  Disconnecting: Function.constant(DISCONNECTING),
  Erasing: Function.constant(NO_CHANGE),
  Idle: Function.constant(NO_CHANGE),
});

/**
 * The connection page without its query and command layers, where the user saves, replaces or removes their BFL key.
 * With JavaScript the forms run {@link ConnectKey} and {@link Disconnect} and update the page in place; without it they
 * post to the server, which answers with this page. Its Model holds no copy of the connection status it queries.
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
      change: NO_CHANGE,
    });
  },
}).make({
  head: () => {
    return [Head.title('Connection')];
  },
  init: ($) => {
    return {
      change: NO_CHANGE,
      notice: openingNotice($.props),
      rejection: initialRejection($.props),
    };
  },
  update: {
    EndedErase: ($) => {
      return $.evolve({
        change: afterErase,
      });
    },
    FailedConnectKey: ($, { message }) => {
      return $.evolve({
        change: afterConnect,
        rejection: Option.some(message),
      });
    },
    FailedDisconnect: ($, { message }) => {
      return $.evolve({
        change: afterDisconnect,
        notice: Option.some<typeof ConnectionOutcomeSchema.Type>(
          ConnectionOutcomeSchema.cases.Failed.make({
            message,
          }),
        ),
      });
    },
    StartedErase: ($) => {
      if (isChangingKey($.model.change)) {
        return $.model;
      }

      return $.evolve({
        change: ERASING,
      });
    },
    SubmittedDisconnect: ($) => {
      if (isChanging($.model.change)) {
        return $.model;
      }

      return $.evolve({
        change: DISCONNECTING,
      }).run(Disconnect.make());
    },
    SubmittedKey: ($, { key }) => {
      if (isChanging($.model.change)) {
        return $.model;
      }

      return $.evolve({
        change: CONNECTING,
        rejection: Option.none(),
      }).run(
        ConnectKey.make({
          key,
        }),
      );
    },
    SucceededConnectKey: ($) => {
      return $.evolve({
        change: afterConnect,
        notice: Option.some<typeof ConnectionOutcomeSchema.Type>(ConnectionOutcomeSchema.cases.Connected.make({})),
      });
    },
    SucceededDisconnect: ($) => {
      return $.evolve({
        change: afterDisconnect,
        notice: Option.some<typeof ConnectionOutcomeSchema.Type>(ConnectionOutcomeSchema.cases.Removed.make({})),
      });
    },
    SucceededErase: ($) => {
      return $.evolve({
        change: afterErase,
        notice: Option.some<typeof ConnectionOutcomeSchema.Type>(ConnectionOutcomeSchema.cases.Erased.make({})),
      });
    },
  },
  view: (h, model) => {
    return PageShell(h, {
      content: [
        PageInset(h, PAGE_INSET.page).children(
          h.div.class(styles.layout).children(
            ConnectionPageColumn(h, {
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
