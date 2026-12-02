import { assert, describe, it } from '@effect/vitest';
import { Result, Struct } from 'effect';

import { encodeFluxPromptLayout, splitPromptLayout } from '#src/features/drafts/model/flux-prompt-layout.ts';
import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import { PERSON_ROW, REPLACEMENT_ROW } from '#tests/helpers/draft-inputs.ts';

/**
 * A caption with its layout line appended, as a stored prompt carries it.
 */
const CAPTION_WITH_LAYOUT =
  'A woman beside an otter at golden hour.\n[{"desc":"Full-length woman beside otter, one palm on fur.","from":null,"id":"person_1","src_bbox":null,"tgt_bbox":[255,650,974,987]},{"desc":"Natural brown knee-length hair.","from":null,"id":"hair_1","src_bbox":null,"tgt_bbox":[270,695,795,975]}]';

describe('FLUX prompt layout', () => {
  it('writes a row with the src_bbox and tgt_bbox keys of the FLUX bounding-box format', () => {
    const encoded = encodeFluxPromptLayout([PERSON_ROW]);

    assert.deepStrictEqual(encoded, Result.succeed('[{"desc":"The reference person wearing a blue jacket","from":"ref_image_1","id":"person_1","src_bbox":[50,100,950,900],"tgt_bbox":[100,300,900,700]}]'));
  });

  it('leaves the face box out of the layout line', () => {
    const encoded = encodeFluxPromptLayout([REPLACEMENT_ROW]);

    assert.deepStrictEqual(encoded, Result.succeed('[{"desc":"The person from <ref_image_1> standing in the replaced person’s place","from":null,"id":"person_1","src_bbox":null,"tgt_bbox":[100,300,900,700]}]'));
  });

  it('splits the layout line a prompt ends with into its rows', () => {
    const split = splitPromptLayout(CAPTION_WITH_LAYOUT);

    assert.deepStrictEqual(split, {
      layout: [
        {
          desc: 'Full-length woman beside otter, one palm on fur.',
          from: null,
          id: LayoutElementIdSchema.make('person_1'),
          srcBbox: null,
          tgtBbox: [255, 650, 974, 987],
        },
        {
          desc: 'Natural brown knee-length hair.',
          from: null,
          id: LayoutElementIdSchema.make('hair_1'),
          srcBbox: null,
          tgtBbox: [270, 695, 795, 975],
        },
      ],
      text: 'A woman beside an otter at golden hour.',
    });
  });

  it('reads back the layout line it writes', () => {
    const encoded = encodeFluxPromptLayout([PERSON_ROW]);

    const layout = Result.map(encoded, (line) => {
      return splitPromptLayout(`Place the person.\n${line}`).layout;
    });

    assert.deepStrictEqual(layout, Result.succeed([Struct.pick(PERSON_ROW, ['desc', 'from', 'id', 'srcBbox', 'tgtBbox'])]));
  });

  it('keeps a prompt without a layout line whole', () => {
    const split = splitPromptLayout('A quiet street at dawn with [soft] light.');

    assert.deepStrictEqual(split, {
      layout: [],
      text: 'A quiet street at dawn with [soft] light.',
    });
  });

  it('keeps a trailing array that is no layout as text', () => {
    const prompt = 'A caption.\n[{"note":"not a layout row"}]';

    const split = splitPromptLayout(prompt);

    assert.deepStrictEqual(split, {
      layout: [],
      text: prompt,
    });
  });
});
