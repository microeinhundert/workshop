import { Command, Component } from '@effect/ui';
import { Effect, Schema } from 'effect';

import { copy, send } from '#src/shared/api/host.ts';
import { Message } from '#src/shared/ui/studio/studio-messages.ts';

/**
 * Leave a selectable brief in the page if clipboard access is blocked.
 */
export const Copy = Command.make(
  'studio/Copy',
  {
    args: {
      success: Schema.String,
      text: Schema.String,
    },
  },
  ({ success, text }) => {
    return copy(text).pipe(
      Effect.match({
        onFailure: () => {
          return Message.DisplayedNotice({
            notice: text,
          });
        },
        onSuccess: () => {
          return Message.DisplayedNotice({
            notice: success,
          });
        },
      }),
    );
  },
);

/**
 * The user explicitly chose the follow-up from the contact sheet.
 */
export const FollowUp = Command.make(
  'studio/FollowUp',
  {
    args: {
      text: Schema.String,
    },
  },
  ({ text }) => {
    return Effect.as(send(text), Component.noop);
  },
);
