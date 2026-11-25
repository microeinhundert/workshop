import { assert, describe, it } from '@effect/vitest';

import type { PromptLayoutRow } from '#src/features/drafts/model/flux-prompt-layout.ts';
import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import { PROMPT_SEGMENT, type PromptCitations, promptSegments } from '#src/features/results/model/prompt-segments.ts';
import { OUTFIT_REFERENCE, PERSON_REFERENCE, RESULT_REFERENCES, SCENE_REFERENCE } from '#tests/helpers/result-references.ts';

/**
 * The layout row that places the person.
 */
const PERSON_ROW: PromptLayoutRow = {
  desc: 'The person from <ref_image_1>',
  from: 'ref_image_1',
  id: LayoutElementIdSchema.make('person_1'),
  srcBbox: [50, 100, 950, 900],
  tgtBbox: [100, 300, 900, 700],
};

/**
 * What the prompts of the suite may cite: the scene, person and outfit, and the person's layout row.
 */
const CITATIONS: PromptCitations = {
  layout: [PERSON_ROW],
  references: RESULT_REFERENCES,
};

describe('Prompt segments', () => {
  it('turns every tag a prompt cites, bracketed or bare, into its reference', () => {
    const segments = promptSegments('Edit <ref_image_0> with ref_image_1 wearing <ref_image_2>.', CITATIONS);

    assert.deepStrictEqual(segments, [
      PROMPT_SEGMENT.Text({
        text: 'Edit ',
      }),
      PROMPT_SEGMENT.Reference({
        reference: SCENE_REFERENCE,
      }),
      PROMPT_SEGMENT.Text({
        text: ' with ',
      }),
      PROMPT_SEGMENT.Reference({
        reference: PERSON_REFERENCE,
      }),
      PROMPT_SEGMENT.Text({
        text: ' wearing ',
      }),
      PROMPT_SEGMENT.Reference({
        reference: OUTFIT_REFERENCE,
      }),
      PROMPT_SEGMENT.Text({
        text: '.',
      }),
    ]);
  });

  it('turns the bracketed id of a layout row into that row with its number', () => {
    const segments = promptSegments('Place <person_1> from <ref_image_1> in its target box.', CITATIONS);

    assert.deepStrictEqual(segments, [
      PROMPT_SEGMENT.Text({
        text: 'Place ',
      }),
      PROMPT_SEGMENT.Box({
        numbered: {
          number: 1,
          row: PERSON_ROW,
          tone: 1,
        },
      }),
      PROMPT_SEGMENT.Text({
        text: ' from ',
      }),
      PROMPT_SEGMENT.Reference({
        reference: PERSON_REFERENCE,
      }),
      PROMPT_SEGMENT.Text({
        text: ' in its target box.',
      }),
    ]);
  });

  it('keeps a tag that names neither a reference nor a layout row as text', () => {
    const segments = promptSegments('Use <ref_image_7>, <hair_1> and ref_image_02.', CITATIONS);

    assert.deepStrictEqual(segments, [
      PROMPT_SEGMENT.Text({
        text: 'Use ',
      }),
      PROMPT_SEGMENT.Text({
        text: '<ref_image_7>',
      }),
      PROMPT_SEGMENT.Text({
        text: ', ',
      }),
      PROMPT_SEGMENT.Text({
        text: '<hair_1>',
      }),
      PROMPT_SEGMENT.Text({
        text: ' and ',
      }),
      PROMPT_SEGMENT.Text({
        text: 'ref_image_02',
      }),
      PROMPT_SEGMENT.Text({
        text: '.',
      }),
    ]);
  });

  it('leaves a prompt without tags as one text', () => {
    const segments = promptSegments('A quiet street at dawn.', CITATIONS);

    assert.deepStrictEqual(segments, [
      PROMPT_SEGMENT.Text({
        text: 'A quiet street at dawn.',
      }),
    ]);
  });
});
