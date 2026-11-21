import { Schema, Struct } from 'effect';

import { Composition } from '#src/features/drafts/model/composition.ts';
import { StageIdSchema } from '#src/features/drafts/model/stage-catalog.ts';

/**
 * Compact listing entry of a draft, with the questionnaire stage it asks next.
 */
const DraftSummarySchema = Schema.Struct({
  ...Struct.pick(Composition.fields, ['id', 'updated']),
  hasPerson: Schema.Boolean,
  hasScene: Schema.Boolean,
  nextStage: StageIdSchema,
});

/**
 * The draft a Studio overview is asked about, if any.
 */
export const StudioFocusSchema = Schema.Struct({
  draftId: Schema.optionalKey(Schema.String),
});

/**
 * The draft a Studio overview is asked about, if any.
 */
export type StudioFocus = typeof StudioFocusSchema.Type;

/**
 * The Studio overview: the draft asked about, if any, whether BFL is connected, the recent drafts and the private
 * pages for the gallery and the connection.
 */
export const StudioOverviewSchema = StudioFocusSchema.mapFields(
  Struct.assign({
    connected: Schema.Boolean,
    drafts: Schema.Array(DraftSummarySchema),
    galleryUrl: Schema.String,
    setupUrl: Schema.String,
  }),
);
