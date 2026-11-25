import { Array, DateTime, Option, Struct } from 'effect';

import type { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { type GenerationStatusSchema, isGenerationPending, isGenerationReady } from '#src/features/generations/model/generation-status.ts';
import type { GroupItemSchema } from '#src/features/generations/model/group-views.ts';
import type { SingleCardSchema } from '#src/features/generations/model/listing-views.ts';
import { captionOf } from '#src/features/generations/model/prompt-caption.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { GENERATION_REF_KEYS } from '#src/shared/model/identifiers.ts';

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
 * What a grid tile and a viewer slide show of an image: the generation and its favorite state, its preview once it is
 * ready, its status, a caption from its prompt, the day it was made and the page of its own, when known.
 */
export interface ViewerImage {
  readonly caption: string;
  readonly day: Option.Option<string>;
  readonly favorite: typeof FavoriteStateSchema.Type;
  readonly imageUrl: Option.Option<string>;
  readonly status: typeof GenerationStatusSchema.Type;
  readonly viewUrl: Option.Option<string>;
}

/**
 * Where an image stands for the badge its tile shows: ready, still generating, or unsuccessful.
 */
export type ViewerImageState = 'failed' | 'generating' | 'ready';

/**
 * The day an image was made, as its section and its viewer title read it.
 */
export const dayOf = (created: DateTime.Utc) => {
  return DateTime.formatUtc(created, DAY_FORMAT);
};

/**
 * The image a single listing card shows.
 */
export const cardImage = (card: typeof SingleCardSchema.Type): ViewerImage => {
  return {
    caption: captionOf(card.input?.prompt),
    day: Option.some(dayOf(card.created)),
    favorite: Struct.pick(card, [...GENERATION_REF_KEYS, 'favoritedAt']),
    imageUrl: Option.filter(Option.fromUndefinedOr(card.imageUrl), () => {
      return isGenerationReady(card.status);
    }),
    status: card.status,
    viewUrl: Option.fromUndefinedOr(card.viewUrl),
  };
};

/**
 * The image a group member shows, captioned by the group's prompt.
 */
export const memberImage = (item: typeof GroupItemSchema.Type, prompt: string | undefined): ViewerImage => {
  return {
    caption: captionOf(prompt),
    day: Option.none(),
    favorite: Struct.pick(item, [...GENERATION_REF_KEYS, 'favoritedAt']),
    imageUrl: Option.filter(Option.fromUndefinedOr(item.imageUrl), () => {
      return isGenerationReady(item.status);
    }),
    status: item.status,
    viewUrl: Option.none(),
  };
};

/**
 * The image a result page shows: the finished generation its details describe.
 */
export const infoImage = (info: typeof ResultInfoSchema.Type): ViewerImage => {
  return {
    caption: captionOf(info.prompt.text),
    day: Option.none(),
    favorite: Struct.pick(info, [...GENERATION_REF_KEYS, 'favoritedAt']),
    imageUrl: Option.some(info.previewUrl),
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

  if (isGenerationPending(image.status) || image.status === 'Submitting') {
    return 'generating';
  }

  return 'failed';
};

/**
 * What tells an image apart from every other one in a grid or the viewer: its draft and its request, since request IDs
 * repeat across drafts.
 */
export const imageKey = (image: ViewerImage) => {
  return `${image.favorite.draftId}-${image.favorite.requestId}`;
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
