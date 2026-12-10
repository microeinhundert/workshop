import { Schema } from 'effect';

import { SubmittedLayoutRowSchema } from '#src/features/drafts/model/submitted-layout-row.ts';
import { FAVORITE_FIELDS } from '#src/features/generations/model/favorite.ts';
import { LineageRelationSchema } from '#src/features/generations/model/generation-lineage.ts';
import { PromptDetailsSchema } from '#src/features/generations/model/prompt-details.ts';
import { ResultReferenceSchema } from '#src/features/results/model/result-references.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { SceneCreditSchema } from '#src/shared/model/scene-credit.ts';
import { ASSET_TYPE_AND_SIZE_FIELDS } from '#src/shared/model/stored-asset.ts';

/**
 * A link from a generation's detail page to a generation or group it relates to, and how it relates.
 */
export const LineageLinkSchema = Schema.Struct({
  relation: LineageRelationSchema,
  url: Schema.String,
});

/**
 * What the detail page of a finished generation shows: the moment it was made, its stored image's type, size and
 * dimensions, the prompt it was generated from, the layout rows its request sent beside it as bounding boxes, the
 * reference images it was submitted with, its favorite time when it is a favorite, its download, its detail-sized
 * preview and the links to where it comes from and belongs.
 */
export const ResultInfoSchema = Schema.Struct({
  ...GenerationRefSchema.fields,
  ...FAVORITE_FIELDS,
  ...ASSET_TYPE_AND_SIZE_FIELDS,
  created: Schema.DateTimeUtcFromString,
  downloadUrl: Schema.String,
  height: Schema.Int,
  layout: Schema.Array(SubmittedLayoutRowSchema),
  lineage: Schema.Array(LineageLinkSchema),
  previewUrl: Schema.String,
  prompt: PromptDetailsSchema,
  references: Schema.Array(ResultReferenceSchema),
  sceneCredit: Schema.optionalKey(SceneCreditSchema),
  width: Schema.Int,
});
