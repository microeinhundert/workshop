import type { WireArguments } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Tuple } from 'effect';

import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import type { LayoutRow } from '#src/features/drafts/model/layout-rows.ts';
import { referenceImagesOf } from '#src/features/drafts/model/reference-images.ts';

/**
 * Layout row that is also a JSON object, so tests can send it as tool arguments as is.
 */
interface LayoutWireRow extends LayoutRow, WireArguments {}

/**
 * Caption that matches the default scene and person references.
 */
export const CAPTION = 'Edit image 1 by replacing the person with the person from image 2.';

/**
 * The uploaded file of the draft card pointing at the fixture image for one role.
 */
export const imageFile = (role = 'scene') => {
  return {
    downloadUrl: `https://files.oaiusercontent.com/${role}.png?signature=test-private`,
    fileId: `file-${role}`,
  };
};

/**
 * Valid replacement layout for the default scene and person references: the person row, then a synthesized hair row.
 */
export const layout = (): readonly [person: LayoutWireRow, hair: LayoutWireRow] => {
  return [
    {
      desc: 'The reference person wearing a blue jacket',
      from: 'ref_image_1',
      id: LayoutElementIdSchema.make('person_1'),
      srcBbox: [50, 100, 950, 900],
      tgtBbox: [100, 300, 900, 700],
    },
    {
      desc: 'Hair hanging to the knees behind the shoulders',
      from: null,
      id: LayoutElementIdSchema.make('hair_1'),
      srcBbox: null,
      tgtBbox: [150, 330, 850, 680],
    },
  ];
};

/**
 * First row of the valid default layout: the reference person placed in the scene.
 */
export const [PERSON_ROW] = layout();

/**
 * The measured face of the scene person the default replacement row replaces.
 */
export const REPLACEMENT_FACE_BOX = Tuple.make(150, 420, 330, 580);

/**
 * Synthesized replacement row with the measured face of the scene person it replaces.
 */
export const REPLACEMENT_ROW: LayoutWireRow = {
  desc: 'The person from <ref_image_1> standing in the replaced person’s place',
  faceBbox: REPLACEMENT_FACE_BOX,
  from: null,
  id: LayoutElementIdSchema.make('person_1'),
  srcBbox: null,
  tgtBbox: [100, 300, 900, 700],
};

/**
 * The images of a draft with a scene and person but no optional references.
 */
export const PRIMARY_IMAGES = referenceImagesOf({
  references: [],
});
