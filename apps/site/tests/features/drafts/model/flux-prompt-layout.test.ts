import { assert, describe, it } from '@effect/vitest';
import { Result } from 'effect';

import { encodeFluxPromptLayout } from '#src/features/drafts/model/flux-prompt-layout.ts';
import { PERSON_ROW } from '#tests/helpers/draft-inputs.ts';

describe('FLUX prompt layout', () => {
  it('writes a row with the src_bbox and tgt_bbox keys of the FLUX bounding-box format', () => {
    const encoded = encodeFluxPromptLayout([PERSON_ROW]);

    assert.deepStrictEqual(encoded, Result.succeed('[{"desc":"The reference person wearing a blue jacket","from":"ref_image_1","id":"person_1","src_bbox":[50,100,950,900],"tgt_bbox":[100,300,900,700]}]'));
  });
});
