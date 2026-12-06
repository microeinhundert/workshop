import { Effect, Function, Option } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import type { LinkedView } from '#src/app/views/linked-view.ts';
import { type DraftCard, draftCardOf, type DraftCardSource, type DraftThumbnails } from '#src/features/drafts/model/draft-card.ts';
import type { UploadSlot } from '#src/features/drafts/model/upload-slot.ts';

/**
 * What a draft operation answered together with the thumbnails of the draft it answered and the upload slot its input
 * asked the card for.
 */
interface ThumbnailedValue<Value> {
  readonly requested: Option.Option<UploadSlot>;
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
 * A draft operation's view together with the card that shows the draft in the chat.
 */
export interface CardedView<View> {
  readonly card: DraftCard;
  readonly view: View;
}

/**
 * The view of a draft operation extended with the draft's card: after the operation ran, the thumbnails of the draft it
 * answered are prepared, and its presentation answers the card beside the view it presented before. The card's upload
 * control asks for the slot the operation's input requests (`requestedUpload`), or else for the photo the draft needs
 * next.
 */
export const withDraftCard = <Input, Value extends DraftCardSource, View>(linked: LinkedView<Input, Value, View>, requestedUpload: RequestedUpload<Input> = NO_REQUESTED_UPLOAD): LinkedView<Input, ThumbnailedValue<Value>, CardedView<View>> => {
  return {
    input: linked.input,
    present: ({ requested, thumbnails, value }, links) => {
      return Effect.map(linked.present(value, links), (view) => {
        return {
          card: draftCardOf(value, thumbnails, requested),
          view,
        };
      });
    },
    run: Effect.fnUntraced(function* (studio: Studio, input: Input) {
      const value = yield* linked.run(studio, input);

      const thumbnails = yield* studio.thumbnails({
        person: value.person,
        scene: value.scene,
      });

      return {
        requested: requestedUpload(input),
        thumbnails,
        value,
      };
    }),
  };
};
