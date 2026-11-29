import { Array, DateTime, Match, Option, Schema, Struct } from 'effect';

import { FavoriteStateSchema } from '#src/features/generations/model/favorite.ts';
import { GenerationStatusSchema, isGenerationPending, isGenerationReady } from '#src/features/generations/model/generation-status.ts';
import type { GroupItemSchema } from '#src/features/generations/model/group-views.ts';
import type { SingleCardSchema } from '#src/features/generations/model/listing-views.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { creationDay } from '#src/shared/model/creation-day.ts';
import { GENERATION_REF_KEYS, type GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * How the moment an image was made reads in its label: the day and the time of day in UTC, naming the zone it is told
 * in, since the page is rendered before the viewer's own zone is known. The formatter is built once, since building
 * one costs far more than formatting with it.
 */
const MOMENT_FORMAT = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  month: 'short',
  timeZone: 'UTC',
  timeZoneName: 'short',
  year: 'numeric',
});

/**
 * The label of an image nothing else tells apart: the one a result page is about.
 */
export const UNDATED_LABEL = 'Generated image';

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
 * The image a single listing card shows.
 */
export const cardImage = (card: typeof SingleCardSchema.Type): ViewerImage => {
  return {
    day: card.created.pipe(creationDay, Option.some),
    favorite: Struct.pick(card, [...GENERATION_REF_KEYS, 'favoritedAt']),
    imageUrl: Option.filter(Option.fromUndefinedOr(card.imageUrl), () => {
      return isGenerationReady(card.status);
    }),
    label: `Image from ${DateTime.formatIntl(card.created, MOMENT_FORMAT)}`,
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
 * What the overlay of an image still generating says.
 */
export const GENERATING_TEXT = 'Generating';

/**
 * What the overlay of an image that did not finish says.
 */
export const FAILED_TEXT = "Didn't finish";

/**
 * What the overlay of an image says, none for a ready image, which has no overlay.
 */
export const imageStateText = (image: ViewerImage) => {
  return Match.value(imageState(image)).pipe(
    Match.when('ready', () => {
      return Option.none();
    }),
    Match.when('generating', () => {
      return Option.some(GENERATING_TEXT);
    }),
    Match.when('failed', () => {
      return Option.some(FAILED_TEXT);
    }),
    Match.exhaustive,
  );
};

/**
 * The name a tile is read by: that it opens the image, and what its overlay says, so the name holds every word the
 * tile shows (WCAG 2.5.3, Label in Name).
 */
export const imageTileName = (image: ViewerImage) => {
  return Option.match(imageStateText(image), {
    onNone: () => {
      return `Open ${image.label}`;
    },
    onSome: (text) => {
      return `Open ${image.label}, ${text}`;
    },
  });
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
