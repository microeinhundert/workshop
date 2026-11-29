import { Command, Component } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { PlusIcon } from '@studio/icons/views/plus.ts';
import { BUSY, failedFor, IDLE, isBusy } from '@studio/ui/lib/mutation-progress.ts';
import { IconButton } from '@studio/ui/primitives/icon-button/icon-button.ts';
import { Effect, Function, Option } from 'effect';

import { invalidatesGenerations } from '#src/features/generations/client/generation-commands.ts';
import { ADDITION_COPY, additionCount, NEW_ADDITION, steppedEntry } from '#src/features/generations/model/group-addition.ts';
import { GroupAdditionRequestSchema } from '#src/features/generations/model/group-views.ts';
import { GroupAdditionDialog } from '#src/features/generations/ui/group-addition-dialog/group-addition-dialog.ts';
import { GroupAdditionEvents, GroupAdditionMessage, GroupAdditionModel, GroupAdditionProps } from '#src/features/generations/ui/group-addition/group-addition-messages.ts';
import { settleCall } from '#src/shared/model/call-failure.ts';
import type { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { StudioRpcClient } from '#src/shared/rpc/client/studio-rpc-client.ts';
import { freshRequestId } from '#src/shared/ui/request-intent.ts';

import styles from '#src/features/generations/ui/group-addition/group-addition.module.css';

/**
 * The addition's Model, as {@link GroupAdditionModel} holds it.
 */
type GroupAdditionState = typeof GroupAdditionModel.Type;

/**
 * Mints the request ID of an addition from the platform's Web Crypto ({@link freshRequestId}).
 */
export const MintRequestId = Command.make('@studio/site/features/generations/ui/group-addition/group-addition/MintRequestId', {}, () => {
  return Effect.map(freshRequestId, (requestId) => {
    return GroupAdditionMessage.CompletedMintRequestId({
      requestId,
    });
  });
});

/**
 * Submits a round of the images an addition asks for under its request ID, refreshing every query that shows
 * generations. It answers with the addition's own message, a failure included.
 */
export class AddToGroup extends Command.Service<AddToGroup>()('@studio/site/features/generations/ui/group-addition/group-addition/AddToGroup', {
  args: GroupAdditionRequestSchema,
  invalidates: invalidatesGenerations,
  mode: 'queue',
  success: GroupAdditionMessage,
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (addition) => {
        return client.AddToGroup(addition).pipe(
          settleCall({
            onFailure: (message) => {
              return GroupAdditionMessage.FailedAddToGroup({
                message,
              });
            },
            onSuccess: ({ submissionRemaining }) => {
              return GroupAdditionMessage.SucceededAddToGroup({
                submissionRemaining,
              });
            },
          }),
        );
      };
    }),
  );
}

/**
 * The command that submits the next round of the addition: under its request ID once it was minted, else the one that
 * mints it first; none while its entry is not a valid count.
 */
const submission = (group: typeof GenerationRefSchema.Type, model: GroupAdditionState) => {
  return Option.map(additionCount(model.draft.entry), (count) => {
    return Option.match(model.requestId, {
      onNone: () => {
        return MintRequestId.make({});
      },
      onSome: (additionRequestId) => {
        return AddToGroup.make({
          ...group,
          additionRequestId,
          count,
        });
      },
    });
  });
};

/**
 * The addition with its dialog closed and its intent settled: the next one mints a request ID of its own.
 */
const closedAddition = (model: GroupAdditionState): GroupAdditionState => {
  return {
    ...model,
    isOpen: false,
    progress: IDLE,
    requestId: Option.none(),
  };
};

/**
 * The addition with its entry changed by `change`, unless it was submitted, after which the count stays as it is.
 */
const changedEntry = (model: GroupAdditionState, change: (entry: string) => string): GroupAdditionState => {
  if (model.draft.isSubmitted) {
    return model;
  }

  return {
    ...model,
    draft: {
      ...model.draft,
      entry: change(model.draft.entry),
    },
  };
};

/**
 * "Add images" (`#add-images`), which opens the dialog.
 */
const GroupAdditionAction = (h: Html.H<typeof GroupAdditionMessage.Type>) => {
  return IconButton(h, {
    onPress: GroupAdditionMessage.ClickedAddImages(),
    props: {
      label: ADDITION_COPY.action,
      type: 'button',
    },
  })
    .id('add-images')
    .children(PlusIcon(h));
};

/**
 * "Add images" (`#add-images`) and the dialog it opens, without the command layer: mounted for as long as the group
 * page, so a submission outlives the dialog that asked for it. The confirm submits the count in rounds under one
 * request ID per intent, reused on a retry, until the group has every image; then it closes the dialog and tells the
 * page (`Added`). While a round runs, nothing opens, closes or changes the addition. A history entry saves it closed.
 */
export const GroupAdditionNoDeps = Html.component({
  events: GroupAdditionEvents,
  message: GroupAdditionMessage,
  model: GroupAdditionModel,
  name: 'GroupAddition',
  props: GroupAdditionProps,
  restore: closedAddition,
}).make({
  init: () => {
    return {
      draft: NEW_ADDITION,
      isOpen: false,
      progress: IDLE,
      requestId: Option.none(),
    };
  },
  update: {
    ClickedAddImages: ($) => {
      if (isBusy($.model.progress)) {
        return $.model;
      }

      return $.evolve({
        draft: NEW_ADDITION,
        isOpen: true,
      });
    },
    ClickedConfirmAddition: ($) => {
      return Option.match(
        Option.filter(submission($.props.group, $.model), () => {
          return !isBusy($.model.progress);
        }),
        {
          onNone: () => {
            return $.model;
          },
          onSome: (command) => {
            return $.evolve({
              draft: {
                ...$.model.draft,
                isSubmitted: true,
              },
              progress: BUSY,
            }).run(command);
          },
        },
      );
    },
    CompletedMintRequestId: ($, { requestId }) => {
      const minted = {
        ...$.model,
        requestId: Option.some(requestId),
      };

      return Option.match(submission($.props.group, minted), {
        onNone: () => {
          return $.model;
        },
        onSome: (command) => {
          return $.set(minted).run(command);
        },
      });
    },
    EnteredCount: ($, { entry }) => {
      return $.set(changedEntry($.model, Function.constant(entry)));
    },
    FailedAddToGroup: ($, { message }) => {
      return $.evolve({
        progress: failedFor(message),
      });
    },
    RequestedCloseDialog: ($) => {
      if (isBusy($.model.progress)) {
        return $.model;
      }

      return $.set(closedAddition($.model));
    },
    SteppedCount: ($, { step }) => {
      return $.set(
        changedEntry($.model, (entry) => {
          return steppedEntry(entry, step);
        }),
      );
    },
    SucceededAddToGroup: ($, { submissionRemaining }) => {
      const next = submission($.props.group, $.model);

      if (submissionRemaining && Option.isSome(next)) {
        return $.run(next.value);
      }

      return $.set(closedAddition($.model)).emit(GroupAdditionEvents.Added());
    },
  },
  view: (h, model) => {
    return h.div.class(styles.addition).children(
      GroupAdditionAction(h),
      GroupAdditionDialog(h, {
        onClose: GroupAdditionMessage.RequestedCloseDialog(),
        onConfirm: GroupAdditionMessage.ClickedConfirmAddition(),
        onEnter: (entry) => {
          return GroupAdditionMessage.EnteredCount({
            entry,
          });
        },
        onStep: (step) => {
          return GroupAdditionMessage.SteppedCount({
            step,
          });
        },
        props: {
          draft: model.draft,
          open: model.isOpen,
          progress: model.progress,
        },
      }),
    );
  },
});

/**
 * The addition, submitting through the Studio RPC client the entry provides.
 */
export const GroupAddition = GroupAdditionNoDeps.pipe(Component.provide(AddToGroup.layer));
