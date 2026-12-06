import { assert, describe, it } from '@effect/vitest';

import { fluxBoundingBoxes } from '#src/features/drafts/model/flux-bounding-boxes.ts';
import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import { PERSON_ROW, REPLACEMENT_ROW } from '#tests/helpers/draft-inputs.ts';

describe('FLUX bounding boxes', () => {
  it('moves an element from its source box in a reference to its target box, as fractions of the frame', () => {
    const boxes = fluxBoundingBoxes([PERSON_ROW]);

    assert.deepStrictEqual(boxes, [
      {
        desc: 'The reference person wearing a blue jacket',
        from: 'ref_image_1',
        id: LayoutElementIdSchema.make('person_1'),
        sourceBox: [0.05, 0.1, 0.95, 0.9],
        targetBox: [0.1, 0.3, 0.9, 0.7],
      },
    ]);
  });

  it('creates a new element in its target box, without a source box or the face box', () => {
    const boxes = fluxBoundingBoxes([REPLACEMENT_ROW]);

    assert.deepStrictEqual(boxes, [
      {
        desc: 'The person from <ref_image_1> standing in the replaced person’s place',
        from: 'target',
        id: LayoutElementIdSchema.make('person_1'),
        targetBox: [0.1, 0.3, 0.9, 0.7],
      },
    ]);
  });

  it('removes an element from its source box with no target box', () => {
    const boxes = fluxBoundingBoxes([
      {
        desc: 'A floor lamp',
        from: 'ref_image_0',
        id: LayoutElementIdSchema.make('lamp_1'),
        srcBbox: [0, 0, 100, 400],
        tgtBbox: null,
      },
    ]);

    assert.deepStrictEqual(boxes, [
      {
        desc: 'A floor lamp',
        from: 'ref_image_0',
        id: LayoutElementIdSchema.make('lamp_1'),
        sourceBox: [0, 0, 0.1, 0.4],
        targetBox: null,
      },
    ]);
  });

  it('keeps the reference an element is taken from when the row gives no source box', () => {
    const boxes = fluxBoundingBoxes([
      {
        desc: 'A floor lamp',
        from: 'ref_image_2',
        id: LayoutElementIdSchema.make('lamp_1'),
        srcBbox: null,
        tgtBbox: [0, 0, 100, 400],
      },
    ]);

    assert.deepStrictEqual(boxes, [
      {
        desc: 'A floor lamp',
        from: 'ref_image_2',
        id: LayoutElementIdSchema.make('lamp_1'),
        targetBox: [0, 0, 0.1, 0.4],
      },
    ]);
  });
});
