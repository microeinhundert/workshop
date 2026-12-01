import { Effect } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import type { LinkedView } from '#src/app/views/linked-view.ts';
import { type DraftCard, draftCardOf, type DraftCardSource, type DraftThumbnails } from '#src/features/drafts/model/draft-card.ts';

/**
 * What a draft operation answered together with the thumbnails of the draft it answered.
 */
interface ThumbnailedValue<Value> {
  readonly thumbnails: DraftThumbnails;
  readonly value: Value;
}

/**
 * A draft operation's view together with the card that shows the draft in the chat.
 */
export interface CardedView<View> {
  readonly card: DraftCard;
  readonly view: View;
}

/**
 * The view of a draft operation extended with the draft's card: after the operation ran, the thumbnails of the draft it
 * answered are prepared, and its presentation answers the card beside the view it presented before.
 */
export const withDraftCard = <Input, Value extends DraftCardSource, View>(linked: LinkedView<Input, Value, View>): LinkedView<Input, ThumbnailedValue<Value>, CardedView<View>> => {
  return {
    input: linked.input,
    present: ({ thumbnails, value }, links) => {
      return Effect.map(linked.present(value, links), (view) => {
        return {
          card: draftCardOf(value, thumbnails),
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
        thumbnails,
        value,
      };
    }),
  };
};
