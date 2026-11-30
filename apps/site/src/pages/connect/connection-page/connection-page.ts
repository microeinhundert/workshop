import { Command, Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Function, Number, Option, Predicate, Redacted, Schema, String } from 'effect';

import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import type { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { CONNECTED_NOTICE, INVALID_KEY_NOTICE, REMOVED_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { ConnectionStatusCard } from '#src/features/connections/ui/connection-status-card/connection-status-card.ts';
import { SetupGuide } from '#src/features/connections/ui/setup-guide/setup-guide.ts';
import { ConnectionPageMessage, ConnectionPageModel, ConnectionPageProps, submittedKey } from '#src/pages/connect/connection-page/connection-page-messages.ts';
import { openingNotice } from '#src/pages/connect/connection-page/connection-page-state.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { settleCall } from '#src/shared/model/call-failure.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

import styles from '#src/pages/connect/connection-page/connection-page.module.css';

/**
 * What a change of the saved key writes once the Worker answers: the state a success answered with goes into the
 * connection status, which is therefore not fetched again.
 */
const writtenState = (succeeded: 'SucceededConnectKey' | 'SucceededDisconnect') => {
  return (message: typeof ConnectionPageMessage.Type) => {
    if (!Predicate.isTagged(message, succeeded)) {
      return [];
    }

    return [ConnectionStatus.set({}, message.state)];
  };
};

/**
 * The connection status a change of the saved key leaves stale.
 */
const invalidatedStatus = () => {
  return [ConnectionStatus];
};

/**
 * Answers a call that changes the saved key with the page's own message: the failure's message or the new state.
 */
const settleChange = (failed: (fields: { readonly message: string }) => typeof ConnectionPageMessage.Type, succeeded: (fields: { readonly state: typeof ConnectionStateSchema.Type }) => typeof ConnectionPageMessage.Type) => {
  return settleCall({
    onFailure: (message) => {
      return failed({
        message,
      });
    },
    onSuccess: (state: typeof ConnectionStateSchema.Type) => {
      return succeeded({
        state,
      });
    },
  });
};

/**
 * Saves the key the key form submitted for the signed-in user. The key is redacted in its arguments, so the message log
 * never records it. Runs queue, one at a time, and the page starts one only while none is pending, so a form submitted
 * during a run is ignored. The Worker verifies a key before it saves it, so the page shows the new state only once it
 * answers, a failure included.
 */
export class ConnectKey extends Command.Service<ConnectKey>()('@studio/site/pages/connect/connection-page/connection-page/ConnectKey', {
  args: {
    key: Schema.Redacted(Schema.String),
  },
  invalidates: invalidatedStatus,
  mode: 'queue',
  success: ConnectionPageMessage,
  writes: writtenState('SucceededConnectKey'),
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
          .pipe(settleChange(ConnectionPageMessage.FailedConnectKey, ConnectionPageMessage.SucceededConnectKey));
      };
    }),
  );
}

/**
 * Removes the saved key of the signed-in user, which the disconnect form asked for. Queued and written into the
 * connection status like {@link ConnectKey}, and answering with the page's own message, a failure included.
 */
export class Disconnect extends Command.Service<Disconnect>()('@studio/site/pages/connect/connection-page/connection-page/Disconnect', {
  args: {},
  invalidates: invalidatedStatus,
  mode: 'queue',
  success: ConnectionPageMessage,
  writes: writtenState('SucceededDisconnect'),
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return () => {
        return studioRpcClient.Disconnect().pipe(settleChange(ConnectionPageMessage.FailedDisconnect, ConnectionPageMessage.SucceededDisconnect));
      };
    }),
  );
}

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
      submittedKeys: 0,
    };
  },
  update: {
    FailedConnectKey: ($, { message }) => {
      return $.evolve({
        busy: false,
        notice: failedNotice(message),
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
export const ConnectionPage = ConnectionPageNoDeps.pipe(Component.provide([ConnectionStatus.layer, ConnectKey.layer, Disconnect.layer]));
