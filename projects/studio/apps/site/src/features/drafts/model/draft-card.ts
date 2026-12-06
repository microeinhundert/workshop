import { Array, Function, Option, Predicate, Result, Schema, Struct } from 'effect';

import type { DraftViewSchema } from '#src/features/drafts/model/draft-views.ts';
import { GENERATION_MODE_OPTIONS, GenerationModeAnswerSchema } from '#src/features/drafts/model/generation-mode.ts';
import { ResolutionSchema } from '#src/features/drafts/model/resolution.ts';
import { STAGE_CATALOG, StageDefinitionSchema, UploadStageIdSchema } from '#src/features/drafts/model/stage-catalog.ts';
import { STAGE_TITLES } from '#src/features/drafts/model/stage-title.ts';
import { type UploadSlot, UploadSlotSchema } from '#src/features/drafts/model/upload-slot.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
import { SceneCreditSchema } from '#src/shared/model/scene-credit.ts';

/**
 * A thumbnail on the card: the image an attachment role shows, its bytes travelling as base64 with its media type. The
 * widget draws them as a data URL, since a sandboxed frame cannot load the Site's image routes.
 */
const DraftCardThumbnailSchema = Schema.Struct({
  data: Schema.Uint8ArrayFromBase64,
  mime: Schema.String,
  role: UploadStageIdSchema,
});

/**
 * The image an attachment role holds, which the card shows as a thumbnail: the scene or the person.
 */
export type DraftCardRole = typeof UploadStageIdSchema.Type;

/**
 * What the draft card of the chat shows, and the whole of what travels to it in the tool result's `_meta`: the draft's
 * prompt and settings, the options chosen so far, the credit of a snapshot scene, the thumbnails
 * of its scene and person, which the widget also shows the model, the roles whose picture is the upload control of its
 * own photo (`photos`), the reference photo its upload button asks for, if any, and the generation modes it offers as
 * buttons, none unless the draft asks for its mode.
 */
export const DraftCardSchema = Schema.Struct({
  attachments: Schema.Struct({
    person: Schema.Boolean,
    references: Schema.Int,
    scene: Schema.Boolean,
  }),
  choices: Schema.Array(
    Schema.Struct({
      label: Schema.String,
      stage: Schema.String,
    }),
  ),
  id: DraftIdSchema,
  modes: Schema.Array(GenerationModeAnswerSchema),
  photos: Schema.Array(UploadStageIdSchema),
  prompt: Schema.String,
  resolution: ResolutionSchema,
  sceneCredit: Schema.optionalKey(SceneCreditSchema),
  thumbnails: Schema.Array(DraftCardThumbnailSchema),
  upload: Schema.optionalKey(UploadSlotSchema),
});

/**
 * The `_meta` of a tool result whose draft the widget shows as a card: the card, under the key the widget reads it from.
 */
export const DraftCardMetaSchema = Schema.Struct({
  draftCard: DraftCardSchema,
});

/**
 * What the draft card of the chat shows.
 */
export type DraftCard = typeof DraftCardSchema.Type;

/**
 * The fields of a draft view the card is made of.
 */
export type DraftCardSource = Pick<typeof DraftViewSchema.Type, 'answers' | 'id' | 'nextStage' | 'person' | 'prompt' | 'references' | 'resolution' | 'scene' | 'sceneCredit'>;

/**
 * The thumbnails of a draft's scene and person, each present when its image is attached and could be prepared.
 */
export interface DraftThumbnails {
  readonly person: Option.Option<ImageBytes>;
  readonly scene: Option.Option<ImageBytes>;
}

/**
 * How a card is made besides what its draft holds: the upload slot the caller asked for, if any.
 */
export interface DraftCardOptions {
  readonly requested: Option.Option<UploadSlot>;
}

/**
 * The thumbnail a role shows on the card, when the role has one.
 */
const thumbnailOf = (role: DraftCardRole, image: Option.Option<ImageBytes>) => {
  return Option.map(image, ({ data, mime }) => {
    return {
      data,
      mime,
      role,
    };
  });
};

/**
 * The options a draft has chosen, in the order the questionnaire asks them, each under the title of its stage.
 */
const chosenOptions = (answers: DraftCardSource['answers']) => {
  return Array.filterMap(STAGE_CATALOG, (stage) => {
    if (!StageDefinitionSchema.guards.Choice(stage)) {
      return Result.failVoid;
    }

    const answer = answers[stage.id];

    if (Predicate.isUndefined(answer)) {
      return Result.failVoid;
    }

    return Result.succeed({
      label: answer.label,
      stage: STAGE_TITLES.get(stage.id),
    });
  });
};

/**
 * The upload slot of a card, as the optional key it travels in: the reference photo the caller asked for, if any.
 */
const uploadOf = (requested: Option.Option<UploadSlot>) => {
  return Option.match(requested, {
    onNone: Function.constant({}),
    onSome: (upload) => {
      return {
        upload,
      };
    },
  });
};

/**
 * The roles a card shows a picture of, in the order it shows them.
 */
export const PHOTO_ROLES: readonly DraftCardRole[] = ['scene', 'person'];

/**
 * The stages at which a draft still takes its photos from the card: while it asks for one of them or for its mode.
 */
const PHOTO_STAGES: readonly DraftCardSource['nextStage'][] = ['scene', 'person', 'generationMode'];

/**
 * The roles whose picture is the upload control of its own photo: the scene and the person while the draft asks for a
 * photo or its mode and the caller asked for no other upload, none otherwise. The Studio places either in any order.
 */
const photosOf = (draft: DraftCardSource, requested: Option.Option<UploadSlot>) => {
  if (!Array.contains(PHOTO_STAGES, draft.nextStage) || Option.isSome(requested)) {
    return [];
  }

  return PHOTO_ROLES;
};

/**
 * The stage that asks for the generation mode.
 */
const MODE_STAGE: DraftCardSource['nextStage'] = 'generationMode';

/**
 * The generation modes a card offers: both while its draft asks for the mode and the caller asked for no upload, none
 * otherwise.
 */
const modesOf = (draft: DraftCardSource, requested: Option.Option<UploadSlot>) => {
  if (draft.nextStage !== MODE_STAGE || Option.isSome(requested)) {
    return [];
  }

  return GENERATION_MODE_OPTIONS;
};

/**
 * The card of a draft: what it holds, the thumbnails of its scene and person, the roles whose picture takes its own
 * photo, the reference photo its upload button asks for, when one is requested, and the generation modes it offers.
 */
export const draftCardOf = (draft: DraftCardSource, thumbnails: DraftThumbnails, { requested }: DraftCardOptions): DraftCard => {
  return {
    attachments: {
      person: Predicate.isNotUndefined(draft.person),
      references: draft.references.length,
      scene: Predicate.isNotUndefined(draft.scene),
    },
    choices: chosenOptions(draft.answers),
    id: draft.id,
    modes: modesOf(draft, requested),
    photos: photosOf(draft, requested),
    prompt: draft.prompt,
    resolution: draft.resolution,
    ...Struct.pick(draft, ['sceneCredit']),
    thumbnails: Array.getSomes([thumbnailOf('scene', thumbnails.scene), thumbnailOf('person', thumbnails.person)]),
    ...uploadOf(requested),
  };
};
