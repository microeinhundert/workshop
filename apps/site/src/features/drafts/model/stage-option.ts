import { Schema } from 'effect';

import { type BoundingBox, BoundingBoxSchema, isValidBox } from '#src/features/drafts/model/bounding-box.ts';

/**
 * Option IDs are lowercase snake_case words such as `gentle_smile`, so a selection message maps to one option.
 */
const OPTION_ID_PATTERN = /^[a-z][a-z0-9_]{0,63}$/u;

/**
 * Longest label of an option, which the choice UI shows as its title.
 */
const MAX_LABEL_LENGTH = 120;

/**
 * Longest description of an option, long enough to record the geometry of a pose or hair drape.
 */
const MAX_DETAILS_LENGTH = 4000;

/**
 * Accepts a box on the layout grid with a positive area, and names the rule otherwise.
 */
const checkGridBox = (box: BoundingBox) => {
  return isValidBox(box) || 'Boxes must be [top,left,bottom,right] integers on a 0–1000 grid with positive area';
};

/**
 * A region of one attached image an option points at, such as the scene person a replacement targets: the image's
 * prompt tag (`ref_image_0` for the scene) and a box on the 0–1000 grid of that image.
 */
export const StageCropSchema = Schema.Struct({
  bbox: BoundingBoxSchema.check(Schema.makeFilter(checkGridBox)),
  from: Schema.String,
});

/**
 * A region of one attached image an option points at.
 */
export type StageCrop = typeof StageCropSchema.Type;

/**
 * One option of a questionnaire stage as the choice UI offers it and a confirmed answer records it: its stable
 * snake_case ID, its short label, optionally the details it stands for and the image region it shows. The option
 * content is written for the user's images for creative stages; the catalog publishes fixed content for generation modes.
 */
export const StageOptionSchema = Schema.Struct({
  crop: Schema.optionalKey(StageCropSchema),
  details: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(MAX_DETAILS_LENGTH))),
  id: Schema.String.check(Schema.isPattern(OPTION_ID_PATTERN)),
  label: Schema.NonEmptyString.check(Schema.isMaxLength(MAX_LABEL_LENGTH)),
});

/**
 * One option of a questionnaire stage as the choice UI offers it and a confirmed answer records it.
 */
export type StageOption = typeof StageOptionSchema.Type;
