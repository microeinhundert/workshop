import { Array, Option, Schema } from 'effect';

import { type ThumbnailShareSchema, type WidgetAppModel, WidgetCard } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { DraftCardMetaSchema } from '#src/features/drafts/model/draft-card.ts';
import { UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';
import { withSiteLinks } from '#src/features/results/model/result-card-link.ts';
import { ResultCardMetaSchema } from '#src/features/results/model/result-card.ts';
import { SnapshotCardMetaSchema } from '#src/features/snapshots/model/snapshot-card.ts';
import type { ToolResultSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';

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
 * The card the tool result the widget holds is shown as, none while the widget holds no result or one that no card
 * shows. The origin is the one the widget opens links on. A result is tried against each kind of card in turn; the
 * first that decodes it is the card.
 */
export const cardOf = (model: typeof WidgetAppModel.Type, origin: string) => {
  return Option.flatMap(model.result, (result) => {
    return draftCardOf(result).pipe(
      Option.orElse(() => {
        return resultCardOf(origin, result);
      }),
      Option.orElse(() => {
        return snapshotCardOf(result);
      }),
    );
  });
};

/**
 * Where a photo the user chose goes: the draft the widget shows and the slot its card asks for, none while a photo is
 * still being saved or the widget shows no draft card that asks for one.
 */
export const uploadTarget = (model: typeof WidgetAppModel.Type) => {
  if (UploadStatusSchema.guards.Saving(model.upload)) {
    return Option.none();
  }

  return Option.flatMap(model.result, ({ _meta }) => {
    return Option.flatMap(decodeDraftCardMeta(_meta), ({ draftCard }) => {
      return Option.map(Option.fromNullishOr(draftCard.upload), (slot) => {
        return {
          draftId: draftCard.id,
          slot,
        };
      });
    });
  });
};

/**
 * The thumbnails the widget shows the model for a tool result: those of its draft card when the card says they are for
 * the model and carries some, none otherwise.
 */
export const thumbnailShareOf = ({ _meta }: typeof ToolResultSchema.Type): Option.Option<typeof ThumbnailShareSchema.Type> => {
  return Option.flatMap(decodeDraftCardMeta(_meta), ({ draftCard }) => {
    if (!draftCard.sharesThumbnails || Array.isReadonlyArrayEmpty(draftCard.thumbnails)) {
      return Option.none();
    }

    return Option.some({
      draftId: draftCard.id,
      thumbnails: draftCard.thumbnails,
    });
  });
};
