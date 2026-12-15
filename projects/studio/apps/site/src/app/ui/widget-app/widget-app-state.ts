import { Array, Function, Option, Schema } from 'effect';

import { type ThumbnailShareSchema, type WidgetAppModel, WidgetCard } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { DraftCardMetaSchema } from '#src/features/drafts/model/draft-card.ts';
import { UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';
import { withSiteLinks } from '#src/features/results/model/result-card-link.ts';
import { isGenerating } from '#src/features/results/model/result-card-summary.ts';
import { ResultCardMetaSchema } from '#src/features/results/model/result-card.ts';
import { SnapshotCardMetaSchema } from '#src/features/snapshots/model/snapshot-card.ts';
import type { ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * Decodes a tool result's `_meta` as a draft card; the host's data is untrusted, so a result without one shows no card.
 */
const decodeDraftCardMeta = Schema.decodeUnknownOption(DraftCardMetaSchema);

/**
 * Decodes a tool result's `_meta` as the result card's.
 */
const decodeResultCardMeta = Schema.decodeUnknownOption(ResultCardMetaSchema);

/**
 * Decodes a tool result's `_meta` as the snapshot card's.
 */
const decodeSnapshotCardMeta = Schema.decodeUnknownOption(SnapshotCardMetaSchema);

/**
 * The draft card of a tool result, none unless its `_meta` carries one.
 */
const draftCardOf = ({ _meta }: typeof ToolResultSchema.Type) => {
  return Option.map(decodeDraftCardMeta(_meta), ({ draftCard }) => {
    return WidgetCard.DraftCard({
      card: draftCard,
    });
  });
};

/**
 * The result card of a tool result, none unless its `_meta` carries one; the host's data is untrusted, so an image
 * keeps only the links that are https URLs on the origin the widget was served with (`origin`).
 */
const resultCardOf = (origin: string, { _meta }: typeof ToolResultSchema.Type) => {
  return Option.map(decodeResultCardMeta(_meta), (meta) => {
    const { images } = meta['studio/resultCard'];

    return WidgetCard.ResultCard({
      card: {
        images: Array.map(images, (image) => {
          return withSiteLinks(origin, image);
        }),
      },
    });
  });
};

/**
 * The snapshot card of a tool result, none unless its `_meta` carries one.
 */
const snapshotCardOf = ({ _meta }: typeof ToolResultSchema.Type) => {
  return Option.map(decodeSnapshotCardMeta(_meta), (meta) => {
    return WidgetCard.SnapshotCard({
      card: meta['studio/snapshotCard'],
    });
  });
};

/**
 * The card a tool result is shown as, none for a result that no card shows. The origin is the one the widget opens
 * links on. A result is tried against each kind of card in turn; the first that decodes it is the card. The widget
 * decodes a result here once, when it receives it, and keeps the card.
 */
export const cardOf = (origin: string, result: typeof ToolResultSchema.Type): Option.Option<typeof WidgetCard.Type> => {
  return draftCardOf(result).pipe(
    Option.orElse(() => {
      return resultCardOf(origin, result);
    }),
    Option.orElse(() => {
      return snapshotCardOf(result);
    }),
  );
};

/**
 * The draft card among the cards, none for a card of another kind.
 */
const draftOf = (card: typeof WidgetCard.Type) => {
  return Option.map(Option.liftPredicate(card, WidgetCard.guards.DraftCard), ({ card: draft }) => {
    return draft;
  });
};

/**
 * The card after a save answered with the draft it saved: that draft's card where the widget still shows the draft the
 * answer is of, and otherwise the card the widget shows, since a tool result the host sent while the save ran is newer
 * than the save's answer.
 */
export const cardAfterSave = (shown: Option.Option<typeof WidgetCard.Type>, answer: typeof ToolResultSchema.Type) => {
  const saved = draftCardOf(answer);

  const shownDraft = Option.flatMap(shown, draftOf);
  const savedDraft = Option.flatMap(saved, draftOf);

  const isOfShownDraft = Option.zipWith(shownDraft, savedDraft, (current, answered) => {
    return current.id === answered.id;
  }).pipe(Option.getOrElse(Function.constFalse));

  if (isOfShownDraft) {
    return saved;
  }

  return shown;
};

/**
 * The draft a photo or a mode the user chose is saved to: the one the widget's draft card shows, none while a save is
 * under way or the widget shows no draft card.
 */
export const saveTarget = (model: typeof WidgetAppModel.Type) => {
  if (UploadStatusSchema.guards.Saving(model.upload)) {
    return Option.none();
  }

  return Option.map(Option.flatMap(model.card, draftOf), ({ id }) => {
    return id;
  });
};

/**
 * The thumbnails the widget shows the model for a card: those of a draft card that carries some, none otherwise.
 */
export const cardThumbnailShare = (card: typeof WidgetCard.Type): Option.Option<typeof ThumbnailShareSchema.Type> => {
  return Option.flatMap(draftOf(card), (draft) => {
    if (Array.isReadonlyArrayEmpty(draft.thumbnails)) {
      return Option.none();
    }

    return Option.some({
      draftId: draft.id,
      thumbnails: draft.thumbnails,
    });
  });
};

/**
 * The thumbnails the widget shows the model for a tool result a command holds: those of its draft card when it carries
 * some, none otherwise.
 */
export const thumbnailShareOf = (result: typeof ToolResultSchema.Type): Option.Option<typeof ThumbnailShareSchema.Type> => {
  return Option.flatMap(draftCardOf(result), cardThumbnailShare);
};

/**
 * The generation the widget tracks for a card: the one image of a result card while it is still generating, none for a
 * group's card, a finished or ended image or a card of another kind.
 */
export const trackedGenerationOf = (card: typeof WidgetCard.Type): Option.Option<GenerationRef> => {
  if (!WidgetCard.guards.ResultCard(card)) {
    return Option.none();
  }

  const { images } = card.card;

  if (images.length !== 1) {
    return Option.none();
  }

  return Option.map(Array.findFirst(images, isGenerating), ({ draftId, requestId }) => {
    return {
      draftId,
      requestId,
    };
  });
};
