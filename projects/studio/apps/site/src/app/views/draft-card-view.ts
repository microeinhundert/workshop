import { Effect, Function, Option } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import type { LinkedView } from '#src/app/views/linked-view.ts';
import { type DraftCard, draftCardOf, type DraftCardOptions, type DraftCardSource, type DraftThumbnails } from '#src/features/drafts/model/draft-card.ts';
import type { UploadSlot } from '#src/features/drafts/model/upload-slot.ts';

/**
 * What a draft operation answered together with the thumbnails of the draft it answered and the upload slot its input
 * asked the card for.
 */
interface ThumbnailedValue<Value> {
  readonly options: DraftCardOptions;
  readonly thumbnails: DraftThumbnails;
  readonly value: Value;
}

/**
 * The upload slot an operation's input asks its card for.
 */
type RequestedUpload<Input> = (input: Input) => Option.Option<UploadSlot>;

/**
 * The upload slot of an operation whose input asks for none: the card asks for the photo the draft needs next.
 */
const NO_REQUESTED_UPLOAD: RequestedUpload<unknown> = Function.constant(Option.none());

/**
 * How a tool makes its card besides what its draft holds.
 */
export interface DraftCardTool<Input> {
  /**
   * The upload slot the tool's input asks its card for.
   */
  readonly requestedUpload?: RequestedUpload<Input>;

  /**
   * Whether the card's thumbnails are for the model.
   */
  readonly sharesThumbnails?: boolean;
}

/**
 * A draft operation's view together with the card that shows the draft in the chat.
 */
export interface CardedView<View> {
  readonly card: DraftCard;
  readonly view: View;
}

/**
 * The thumbnails of the scene and the person a draft holds.
 */
const thumbnailsOf = (studio: Studio, { person, scene }: DraftCardSource) => {
  return studio.thumbnails({
    person,
    scene,
  });
};

/**
 * The view of a draft operation extended with the draft's card: after the operation ran, the thumbnails of the draft it
 * answered are prepared, and its presentation answers the card beside the view it presented before. The card's upload
 * control asks for the slot the operation's input requests (`requestedUpload`), or else for the photo the draft needs
 * next; its thumbnails are for the model only when the tool says so (`sharesThumbnails`).
 */
export const withDraftCard = <Input, Value extends DraftCardSource, View>(
  linked: LinkedView<Input, Value, View>,
  { requestedUpload = NO_REQUESTED_UPLOAD, sharesThumbnails = false }: DraftCardTool<Input> = {},
): LinkedView<Input, ThumbnailedValue<Value>, CardedView<View>> => {
  return {
    input: linked.input,
    present: ({ options, thumbnails, value }, links) => {
      return Effect.map(linked.present(value, links), (view) => {
        return {
          card: draftCardOf(value, thumbnails, options),
          view,
        };
      });
    },
    run: Effect.fnUntraced(function* (studio: Studio, input: Input) {
      const value = yield* linked.run(studio, input);

      return {
        options: {
          requested: requestedUpload(input),
          sharesThumbnails,
        },
        thumbnails: yield* thumbnailsOf(studio, value),
        value,
      };
    }),
  };
};
