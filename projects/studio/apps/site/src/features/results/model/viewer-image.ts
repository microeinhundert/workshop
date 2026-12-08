import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, type DateTime, Option, Schema, Struct } from 'effect';

import { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { GenerationStatusSchema, isGenerationPending, isGenerationReady } from '#src/features/generations/model/generation-status.ts';
import type { GroupItemSchema } from '#src/features/generations/model/group-views.ts';
import type { SingleCardSchema } from '#src/features/generations/model/listing-views.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { localDay, localMoment } from '#src/shared/model/creation-day.ts';
import { GENERATION_REF_KEYS, type GenerationRef } from '#src/shared/model/identifiers.ts';
import { type ImageKey, ImageKeySchema } from '#src/shared/model/image-key.ts';

/**
 * What a grid tile and a viewer slide show of an image: the generation and its favorite state, its preview once it is
 * ready, its status, the reason it failed when it did, the day it was made, the page of its own and the page of the
 * group it belongs to, when known, and the label that names it to screen readers, which never quotes its prompt.
 */
export const ViewerImageSchema = Schema.Struct({
  day: Schema.Option(Schema.String),
  error: Schema.Option(Schema.String),
  favorite: FavoriteStateSchema,
  group: Schema.Option(Schema.String),
  imageUrl: Schema.Option(Schema.String),
  label: Schema.String,
  status: GenerationStatusSchema,
  viewUrl: Schema.Option(Schema.String),
});

/**
 * What a grid tile and a viewer slide show of an image, as {@link ViewerImageSchema} reads it.
 */
export type ViewerImage = typeof ViewerImageSchema.Type;

/**
 * Where an image stands for the badge its tile shows: ready, still generating, or unsuccessful.
 */
export type ViewerImageState = 'failed' | 'generating' | 'ready';

/**
 * The label of an image nothing else tells apart: the one a result page is about.
 */
export const UNDATED_LABEL = 'Generated image';

/**
 * The label an image made at a moment is named by.
 */
const momentLabel = (moment: string) => {
  return `Image from ${moment}`;
};

/**
 * The image a single listing card shows, its day and moment told in the viewer's zone, or in UTC while that is not
 * known.
 */
export const cardImageIn = (zone: Option.Option<DateTime.TimeZone>) => {
  return (card: typeof SingleCardSchema.Type): ViewerImage => {
    return {
      day: Option.some(localDay(card.created, zone)),
      error: card.error,
      favorite: Struct.pick(card, [...GENERATION_REF_KEYS, 'favoritedAt']),
      group: Option.none(),
      imageUrl: Option.filter(Option.fromUndefinedOr(card.imageUrl), () => {
        return isGenerationReady(card.status);
      }),
      label: momentLabel(localMoment(card.created, zone)),
      status: card.status,
      viewUrl: Option.fromUndefinedOr(card.viewUrl),
    };
  };
};

/**
 * The image a single listing card shows, its day and moment told in UTC, as the server renders them.
 */
export const cardImage = cardImageIn(Option.none());

/**
 * The image a group member shows, labelled by its number in the group.
 */
export const memberImage = (item: typeof GroupItemSchema.Type): ViewerImage => {
  return {
    day: Option.none(),
    error: item.error,
    favorite: Struct.pick(item, [...GENERATION_REF_KEYS, 'favoritedAt']),
    group: Option.none(),
    imageUrl: Option.filter(Option.fromUndefinedOr(item.imageUrl), () => {
      return isGenerationReady(item.status);
    }),
    label: `Image ${item.index}`,
    status: item.status,
    viewUrl: Option.none(),
  };
};

/**
 * The page of the group a generation belongs to, when its lineage names one.
 */
const groupUrl = (info: typeof ResultInfoSchema.Type) => {
  return Option.map(
    Array.findFirst(info.lineage, ({ relation }) => {
      return relation === 'group';
    }),
    Struct.get('url'),
  );
};

/**
 * The image a result page shows: the finished generation its details describe, titled by the day it was made in the viewer's zone,
 * or in UTC while that is not known, with the page of its group when it has one.
 */
export const infoImageIn = (zone: Option.Option<DateTime.TimeZone>) => {
  return (info: typeof ResultInfoSchema.Type): ViewerImage => {
    return {
      day: Option.some(localDay(info.created, zone)),
      error: Option.none(),
      favorite: Struct.pick(info, [...GENERATION_REF_KEYS, 'favoritedAt']),
      group: groupUrl(info),
      imageUrl: Option.some(info.previewUrl),
      label: UNDATED_LABEL,
      status: 'Ready',
      viewUrl: Option.none(),
    };
  };
};

/**
 * The title of a result's page: the moment its image was made, in the viewer's zone, or in UTC while that is not known.
 */
export const resultTitle = (info: typeof ResultInfoSchema.Type, zone: Option.Option<DateTime.TimeZone>) => {
  return momentLabel(localMoment(info.created, zone));
};

/**
 * The image a result page shows, its day and moment told in UTC, as the server renders them.
 */
export const infoImage = infoImageIn(Option.none());

/**
 * Where an image stands for its tile's badge.
 */
export const imageState = (image: ViewerImage): ViewerImageState => {
  if (isGenerationReady(image.status)) {
    return 'ready';
  }

  if (isGenerationPending(image.status)) {
    return 'generating';
  }

  return 'failed';
};

/**
 * What the overlay of an image still generating says.
 */
export const GENERATING_TEXT = 'Generating';

/**
 * What the overlay of an image that did not finish says.
 */
export const FAILED_TEXT = "Didn't finish";

/**
 * What the overlay of an image says in each state, none for a ready image, which has no overlay.
 */
const STATE_TEXTS = LookupTable.make<ViewerImageState, Option.Option<string>>({
  failed: Option.some(FAILED_TEXT),
  generating: Option.some(GENERATING_TEXT),
  ready: Option.none(),
});

/**
 * What the overlay of an image says, none for a ready image, which has no overlay.
 */
export const imageStateText = (image: ViewerImage) => {
  return STATE_TEXTS.get(imageState(image));
};

/**
 * What a tile is named by besides its image's label: for an image made at a moment, its place among the tiles, since
 * images made in the same minute share their label.
 */
const tileLabel = (image: ViewerImage, position: number) => {
  if (Option.isNone(image.day)) {
    return image.label;
  }

  return `${image.label}, image ${position}`;
};

/**
 * The name a tile is read by: that it opens the image, which one it is, and what its overlay says, so the name holds
 * every word the tile shows (WCAG 2.5.3, Label in Name) and differs from every other tile's of its page.
 */
export const imageTileName = (image: ViewerImage, position: number) => {
  return Option.match(imageStateText(image), {
    onNone: () => {
      return `Open ${tileLabel(image, position)}`;
    },
    onSome: (text) => {
      return `Open ${tileLabel(image, position)}, ${text}`;
    },
  });
};

/**
 * What tells the image of a generation apart from every other one: its draft and its request, since request IDs repeat
 * across drafts.
 */
export const generationKey = (generation: GenerationRef): ImageKey => {
  return ImageKeySchema.make(`${generation.draftId}-${generation.requestId}`);
};

/**
 * What tells an image apart from every other one in a grid or the viewer: its draft and its request, since request IDs
 * repeat across drafts.
 */
export const imageKey = (image: ViewerImage): ImageKey => {
  return generationKey(image.favorite);
};

/**
 * The generation an image shows, as the commands on it address it.
 */
export const imageGeneration = (image: ViewerImage): GenerationRef => {
  return Struct.pick(image.favorite, GENERATION_REF_KEYS);
};

/**
 * The element id of an image's slide in the viewer, which its neighbours' arrows link to.
 */
export const slideId = (image: ViewerImage) => {
  return `slide-${imageKey(image)}`;
};

/**
 * Where a slide sits in the viewer, as its counter reads it; none for the only slide, which has no place to count.
 */
export const slidePosition = (index: number, total: number) => {
  if (total === 1) {
    return Option.none();
  }

  return Option.some(`${index + 1} of ${total}`);
};

/**
 * The address of the image at a position of the images a viewer shows, which the page shows while the viewer is on
 * it: the image's own page, or none for an image without one or a position without an image.
 */
export const imageAddress = (images: readonly ViewerImage[], index: number) => {
  return Option.flatMap(Array.get(images, index), Struct.get('viewUrl'));
};
