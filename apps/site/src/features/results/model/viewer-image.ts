import { Array, DateTime, Option, Schema, Struct } from 'effect';

import { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { GenerationStatusSchema, isGenerationPending, isGenerationReady } from '#src/features/generations/model/generation-status.ts';
import type { GroupItemSchema } from '#src/features/generations/model/group-views.ts';
import type { SingleCardSchema } from '#src/features/generations/model/listing-views.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { GENERATION_REF_KEYS, type GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * How a creation day reads: the day of the month, the short month and the year.
 */
const DAY_FORMAT = {
  day: 'numeric',
  locale: 'en-US',
  month: 'short',
  year: 'numeric',
} satisfies Intl.DateTimeFormatOptions & {
  readonly locale: string;
};

/**
 * How the moment an image was made reads in its label: the day and the time of day, naming the zone it is told in, since
 * the page is rendered before the viewer's own zone is known.
 */
const MOMENT_FORMAT = {
  day: 'numeric',
  hour: 'numeric',
  locale: 'en-US',
  minute: '2-digit',
  month: 'short',
  timeZoneName: 'short',
  year: 'numeric',
} satisfies Intl.DateTimeFormatOptions & {
  readonly locale: string;
};

/**
 * The label of an image nothing else tells apart: the one a result page is about.
 */
const UNDATED_LABEL = 'Generated image';

/**
 * What a grid tile and a viewer slide show of an image: the generation and its favorite state, its preview once it is
 * ready, its status, the day it was made and the page of its own, when known, and the label that names it to screen
 * readers, which never quotes its prompt.
 */
export const ViewerImageSchema = Schema.Struct({
  day: Schema.Option(Schema.String),
  favorite: FavoriteStateSchema,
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
type ViewerImageState = 'failed' | 'generating' | 'ready';

/**
 * The day an image was made, as its section and its viewer title read it.
 */
const dayOf = (created: DateTime.Utc) => {
  return DateTime.formatUtc(created, DAY_FORMAT);
};

/**
 * The image a single listing card shows.
 */
export const cardImage = (card: typeof SingleCardSchema.Type): ViewerImage => {
  return {
    day: Option.some(dayOf(card.created)),
    favorite: Struct.pick(card, [...GENERATION_REF_KEYS, 'favoritedAt']),
    imageUrl: Option.filter(Option.fromUndefinedOr(card.imageUrl), () => {
      return isGenerationReady(card.status);
    }),
    label: `Image from ${DateTime.formatUtc(card.created, MOMENT_FORMAT)}`,
    status: card.status,
    viewUrl: Option.fromUndefinedOr(card.viewUrl),
  };
};

/**
 * The image a group member shows, labelled by its number in the group.
 */
export const memberImage = (item: typeof GroupItemSchema.Type): ViewerImage => {
  return {
    day: Option.none(),
    favorite: Struct.pick(item, [...GENERATION_REF_KEYS, 'favoritedAt']),
    imageUrl: Option.filter(Option.fromUndefinedOr(item.imageUrl), () => {
      return isGenerationReady(item.status);
    }),
    label: `Image ${item.index}`,
    status: item.status,
    viewUrl: Option.none(),
  };
};

/**
 * The image a result page shows: the finished generation its details describe.
 */
export const infoImage = (info: typeof ResultInfoSchema.Type): ViewerImage => {
  return {
    day: Option.none(),
    favorite: Struct.pick(info, [...GENERATION_REF_KEYS, 'favoritedAt']),
    imageUrl: Option.some(info.previewUrl),
    label: UNDATED_LABEL,
    status: 'Ready',
    viewUrl: Option.none(),
  };
};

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
 * The key of an image, as an address names it (`?image=` of a library URL) and a grid or the viewer keys it: its draft
 * and its request, joined by a hyphen.
 */
export const ImageKeySchema = Schema.NonEmptyString.pipe(Schema.brand('ImageKey'));

/**
 * The key of an image, branded by {@link ImageKeySchema}.
 */
export type ImageKey = typeof ImageKeySchema.Type;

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
 * Where a slide sits in the viewer, as its counter reads it.
 */
export const slidePosition = (index: number, total: number) => {
  return `${index + 1} of ${total}`;
};

/**
 * The address of the image at a position of the images a viewer shows, which the page shows while the viewer is on
 * it: the image's own page, or none for an image without one or a position without an image.
 */
export const imageAddress = (images: readonly ViewerImage[], index: number) => {
  return Option.flatMap(Array.get(images, index), Struct.get('viewUrl'));
};
