import { assert, describe, it } from '@effect/vitest';

import { pictureNote } from '#src/features/results/model/result-card-summary.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * An image of a result card in the given status, with the reason it failed.
 */
const imageIn = (status: Parameters<typeof pictureNote>[0]['status'], error = '') => {
  return {
    draftId: DraftIdSchema.make('draft'),
    error,
    requestId: RequestIdSchema.make('job'),
    status,
  };
};

describe('Result card summary', () => {
  it('says why an image failed in the reason its generation stored', () => {
    assert.strictEqual(pictureNote(imageIn('Rejected', 'BFL refused the request (HTTP 402): the BFL account has too few credits; add credits at BFL.')), 'BFL refused the request (HTTP 402): the BFL account has too few credits; add credits at BFL.');
  });

  it('says what to change for a moderation refusal', () => {
    assert.strictEqual(pictureNote(imageIn('Content Moderated', 'BFL moderation flagged: violence')), 'The image service’s moderation flagged: violence. Change the prompt or the reference images, then try again.');
  });

  it('reads an image still generating as queued or rendering', () => {
    assert.deepStrictEqual([pictureNote(imageIn('Pending')), pictureNote(imageIn('Reasoning')), pictureNote(imageIn('Generating'))], ['Queued…', 'Rendering…', 'Rendering…']);
  });
});
