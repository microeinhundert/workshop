import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import type { SubmittedLayoutRow } from '#src/features/drafts/model/submitted-layout-row.ts';
import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { finishedResult } from '#tests/helpers/page-views.ts';
import { RESULT_REFERENCES } from '#tests/helpers/result-references.ts';

/**
 * The generation whose details cite its references.
 */
export const CITING_ADDRESS = generationRef('draft', 'result');

/**
 * The layout row that places the jacket of the outfit reference on the person.
 */
export const OUTFIT_ROW: SubmittedLayoutRow = {
  desc: 'The jacket from <ref_image_2> on the person',
  from: 'ref_image_2',
  id: LayoutElementIdSchema.make('jacket_1'),
  srcBbox: [100, 200, 600, 800],
  tgtBbox: [250, 100, 750, 600],
};

/**
 * Details of a generation that cites its scene, person and outfit in its prompt and places the outfit with a box.
 */
export const CITING_RESULT: typeof ResultInfoSchema.Type = {
  ...finishedResult(CITING_ADDRESS),
  height: 2000,
  layout: [OUTFIT_ROW],
  prompt: {
    source: 'submitted',
    text: 'Edit <ref_image_0> so ref_image_1 wears <ref_image_2>. Place <jacket_1> on <hair_1>.',
  },
  references: RESULT_REFERENCES,
  width: 1000,
};
