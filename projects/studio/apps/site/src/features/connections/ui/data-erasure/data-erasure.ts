import { Command, Component } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { BUSY, failedFor, IDLE, isBusy } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';

import { ConnectionStatus } from '#src/features/connections/client/connection-queries.ts';
import { DataErasureCard } from '#src/features/connections/ui/data-erasure/data-erasure-card.ts';
import { DataErasureEvents, DataErasureMessage, DataErasureModel } from '#src/features/connections/ui/data-erasure/data-erasure-messages.ts';
import { ERASED_TAGS } from '#src/shared/client/rpc/query-tags.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { settleCall } from '#src/shared/model/call-failure.ts';

/**
 * Erases all the signed-in user's data, which the confirmed dialog asked for, and refreshes the connection status, as
 * the saved key is gone, and every query that shows stored data (`ERASED_TAGS`). It answers with the erasure's own
 * message, a failure included.
 */
export class EraseAll extends Command.Service<EraseAll>()('@microeinhundert/studio-site/features/connections/ui/data-erasure/data-erasure/EraseAll', {
  args: {},
  invalidates: () => {
    return [ConnectionStatus, ...ERASED_TAGS];
  },
  mode: 'queue',
  success: DataErasureMessage,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return () => {
        return studioRpcClient.EraseAllData().pipe(
          settleCall({
            onFailure: (message) => {
              return DataErasureMessage.FailedEraseAll({
                message,
              });
            },
            onSuccess: () => {
              return DataErasureMessage.SucceededEraseAll();
            },
          }),
        );
      };
    }),
  );
}

/**
 * The card that offers "Delete my data" and its confirmation dialog, without the command layer. The confirm runs
 * {@link EraseAll}; while it runs, nothing opens or closes the dialog. Once everything was erased it closes the dialog
 * and tells the page (`Erased`). A history entry saves it closed.
 */
export const DataErasureNoDeps = Html.component({
  events: DataErasureEvents,
  message: DataErasureMessage,
  model: DataErasureModel,
  name: 'DataErasure',
  restore: () => {
    return DataErasureModel.make({
      isAsking: false,
      progress: IDLE,
    });
  },
}).make({
  init: () => {
    return {
      isAsking: false,
      progress: IDLE,
    };
  },
  update: {
    ClickedConfirmErase: ($) => {
      if (isBusy($.model.progress)) {
        return $.model;
      }

      return $.evolve({
        progress: BUSY,
      }).run(EraseAll.make());
    },
    ClickedErase: ($) => {
      if (isBusy($.model.progress)) {
        return $.model;
      }

      return $.evolve({
        isAsking: true,
        progress: IDLE,
      });
    },
    FailedEraseAll: ($, { message }) => {
      return $.evolve({
        progress: failedFor(message),
      });
    },
    KeptData: ($) => {
      if (isBusy($.model.progress)) {
        return $.model;
      }

      return $.evolve({
        isAsking: false,
        progress: IDLE,
      });
    },
    SucceededEraseAll: ($) => {
      return $.evolve({
        isAsking: false,
        progress: IDLE,
      }).emit(DataErasureEvents.Erased());
    },
  },
  view: (h, model) => {
    return DataErasureCard(h, {
      props: model,
    });
  },
});

/**
 * The erasure, answering through the Studio RPC client the entry provides.
 */
export const DataErasure = DataErasureNoDeps.pipe(Component.provide(EraseAll.layer));
