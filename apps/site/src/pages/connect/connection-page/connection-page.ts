import { Command, Component, Head } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { Function, Option, Predicate, type Redacted, Schema } from 'effect';

import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import type { ConnectionStateSchema } from '#src/features/connections/model/connection-state.ts';
import { CONNECTED_NOTICE, REMOVED_NOTICE } from '#src/features/connections/model/connection-view.ts';
import { ConnectionStatusCard } from '#src/features/connections/ui/connection-status-card/connection-status-card.ts';
import { SetupGuide } from '#src/features/connections/ui/setup-guide/setup-guide.ts';
import { ConnectionPageMessage, ConnectionPageModel, ConnectionPageProps } from '#src/pages/connect/connection-page/connection-page-messages.ts';
import { initialNotice, initialRejection } from '#src/pages/connect/connection-page/connection-page-state.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { settleCall } from '#src/shared/model/call-failure.ts';
import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';
import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

import styles from '#src/pages/connect/connection-page/connection-page.module.css';

/**
 * Options of {@link settledChange}: the confirmation of a saved change and the message of its failure.
 */
interface SettledChangeOptions {
  readonly confirmation: string;
  readonly failed: (message: string) => typeof ConnectionPageMessage.Type;
}

/**
 * The page's message once a connection change ended: saved, with its confirmation, or failed with its message.
 */
const settledChange = (options: SettledChangeOptions) => {
  const { confirmation } = options;

  return settleCall({
    onFailure: options.failed,
    onSuccess: (state: typeof ConnectionStateSchema.Type) => {
      return ConnectionPageMessage.SucceededSetConnection({
        confirmation,
        state,
      });
    },
  });
};

/**
 * The page's message once the removal of the saved key ended: its confirmation, or the failure the page's notice shows.
 */
const settledDisconnect = settledChange({
  confirmation: REMOVED_NOTICE,
  failed: (message) => {
    return ConnectionPageMessage.FailedSetConnection({
      message,
    });
  },
});

/**
 * The page's message once a key was sent: its confirmation, or the rejection the key form shows.
 */
const settledConnect = settledChange({
  confirmation: CONNECTED_NOTICE,
  failed: (message) => {
    return ConnectionPageMessage.FailedConnectKey({
      message,
    });
  },
});

/**
 * The page's message for the key its key form submitted.
 */
const submittedKey = (key: Redacted.Redacted) => {
  return ConnectionPageMessage.SubmittedKey({
    key,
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
export class SetConnection extends Command.Service<SetConnection>()('@studio/site/pages/connect/connection-page/connection-page/SetConnection', {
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
        return Option.match(Option.fromUndefinedOr(key), {
          onNone: () => {
            return client.Disconnect().pipe(settledDisconnect);
          },
          onSome: (chosen) => {
            return client
              .Connect({
                key: chosen,
              })
              .pipe(settledConnect);
          },
        });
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
      notice: initialNotice($.props),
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
    FailedSetConnection: ($, { message }) => {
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
